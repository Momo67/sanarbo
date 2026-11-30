package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"

	"github.com/labstack/echo/v4"
	"github.com/lao-tseu-is-alive/go-cloud-k8s-common-libs/pkg/database"
	"github.com/lao-tseu-is-alive/go-cloud-k8s-common-libs/pkg/golog"
)

// always returns one row: an empty username when no other user has this external_id
const userWithExternalId = "SELECT COALESCE(min(username), '') FROM go_user WHERE external_id = $1 AND id <> $2;"

type externalIdStore interface {
	// UserWithExternalId returns the username of a user other than exceptUserId having this external_id, or "".
	UserWithExternalId(externalId, exceptUserId int32) (string, error)
}

type pgExternalIdStore struct {
	db database.DB
}

func (s pgExternalIdStore) UserWithExternalId(externalId, exceptUserId int32) (string, error) {
	return s.db.GetQueryString(userWithExternalId, externalId, exceptUserId)
}

// checkUniqueUserExternalId refuses with 409 to create or update a user with the external_id (Goeland user id)
// of another user. The unique index go_user_unique_external_id guarantees it in the database; this check only
// gives a clear message, the users service would answer with the raw database error.
// It is a group middleware: restrictedUrl is the prefix of the group.
func checkUniqueUserExternalId(store externalIdStore, l golog.MyLogger, restrictedUrl string) echo.MiddlewareFunc {
	return func(next echo.HandlerFunc) echo.HandlerFunc {
		return func(c echo.Context) error {
			req := c.Request()
			var exceptUserId int32
			switch {
			case req.Method == http.MethodPost && c.Path() == restrictedUrl+"/users":
				exceptUserId = 0
			case req.Method == http.MethodPut && c.Path() == restrictedUrl+"/users/:userId":
				id, err := strconv.ParseInt(c.Param("userId"), 10, 32)
				if err != nil {
					return next(c)
				}
				exceptUserId = int32(id)
			default:
				return next(c)
			}

			raw, err := io.ReadAll(req.Body)
			if err != nil {
				return echo.NewHTTPError(http.StatusBadRequest, "unable to read request body")
			}
			// the users service reads the body again
			req.Body = io.NopCloser(bytes.NewReader(raw))
			var user struct {
				ExternalId *int32 `json:"external_id"`
			}
			// an invalid body is left to the users service
			if json.Unmarshal(raw, &user) != nil || user.ExternalId == nil || *user.ExternalId < 1 {
				return next(c)
			}

			username, err := store.UserWithExternalId(*user.ExternalId, exceptUserId)
			if err != nil {
				// the unique index still protects the database
				l.Warn("cannot check if external_id %d is already used: %v", *user.ExternalId, err)
				return next(c)
			}
			if username != "" {
				return c.JSON(http.StatusConflict, fmt.Sprintf("external_id %d is already used by user %s", *user.ExternalId, username))
			}
			return next(c)
		}
	}
}
