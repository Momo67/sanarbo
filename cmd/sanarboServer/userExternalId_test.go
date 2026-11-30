package main

import (
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"runtime"
	"strings"
	"testing"

	"github.com/labstack/echo/v4"
	"github.com/lao-tseu-is-alive/go-cloud-k8s-common-libs/pkg/config"
	"github.com/lao-tseu-is-alive/go-cloud-k8s-common-libs/pkg/database"
	"github.com/lao-tseu-is-alive/go-cloud-k8s-common-libs/pkg/golog"
	"github.com/lao-tseu-is-alive/go-cloud-k8s-common-libs/pkg/tools"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/lao-tseu-is-alive/sanarbo/pkg/version"
)

// fakeExternalIdStore knows users by id with their external_id
type fakeExternalIdStore struct {
	users map[int32]struct {
		username   string
		externalId int32
	}
	err   error
	calls int
}

func (f *fakeExternalIdStore) UserWithExternalId(externalId, exceptUserId int32) (string, error) {
	f.calls++
	if f.err != nil {
		return "", f.err
	}
	for id, u := range f.users {
		if id != exceptUserId && u.externalId == externalId {
			return u.username, nil
		}
	}
	return "", nil
}

func newFakeExternalIdStore() *fakeExternalIdStore {
	return &fakeExternalIdStore{users: map[int32]struct {
		username   string
		externalId int32
	}{
		7: {username: "jdoe", externalId: 1007},
		8: {username: "asmith", externalId: 1008},
	}}
}

// doUserRequest sends the request through a group set up like the restricted group of the server,
// with handlers standing for the users service: they echo the body they receive.
func doUserRequest(t *testing.T, store externalIdStore, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	l, err := golog.NewLogger("simple", golog.ErrorLevel, "test_external_id")
	require.NoError(t, err)
	e := echo.New()
	r := e.Group(defaultSecuredApi)
	r.Use(checkUniqueUserExternalId(store, l, defaultSecuredApi))
	echoBody := func(c echo.Context) error {
		raw, err := io.ReadAll(c.Request().Body)
		if err != nil {
			return err
		}
		return c.String(http.StatusOK, string(raw))
	}
	r.POST("/users", echoBody)
	r.PUT("/users/:userId", echoBody)
	r.PUT("/users/:userId/changepassword", echoBody)
	r.PUT("/trees/:objectId", echoBody)

	req := httptest.NewRequest(method, defaultSecuredApi+path, strings.NewReader(body))
	req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
	rec := httptest.NewRecorder()
	e.ServeHTTP(rec, req)
	return rec
}

func TestCheckUniqueUserExternalId(t *testing.T) {
	tests := []struct {
		name        string
		method      string
		path        string
		body        string
		wantStatus  int
		wantMessage string
		wantChecked bool
	}{
		{name: "create with a free external_id", method: http.MethodPost, path: "/users",
			body: `{"username":"bnew","external_id":1009}`, wantStatus: http.StatusOK, wantChecked: true},
		{name: "create with the external_id of another user", method: http.MethodPost, path: "/users",
			body: `{"username":"bnew","external_id":1007}`, wantStatus: http.StatusConflict,
			wantMessage: "external_id 1007 is already used by user jdoe", wantChecked: true},
		{name: "update keeping its own external_id", method: http.MethodPut, path: "/users/7",
			body: `{"id":7,"username":"jdoe","external_id":1007}`, wantStatus: http.StatusOK, wantChecked: true},
		{name: "update with the external_id of another user", method: http.MethodPut, path: "/users/7",
			body: `{"id":7,"username":"jdoe","external_id":1008}`, wantStatus: http.StatusConflict,
			wantMessage: "external_id 1008 is already used by user asmith", wantChecked: true},
		{name: "several users without Goeland id are allowed", method: http.MethodPost, path: "/users",
			body: `{"username":"bnew","external_id":0}`, wantStatus: http.StatusOK},
		{name: "no external_id in the body", method: http.MethodPost, path: "/users",
			body: `{"username":"bnew"}`, wantStatus: http.StatusOK},
		{name: "invalid body is left to the users service", method: http.MethodPost, path: "/users",
			body: `{not json`, wantStatus: http.StatusOK},
		{name: "change password is not checked", method: http.MethodPut, path: "/users/7/changepassword",
			body: `{"external_id":1008}`, wantStatus: http.StatusOK},
		{name: "other routes are not checked", method: http.MethodPut, path: "/trees/7",
			body: `{"external_id":1008}`, wantStatus: http.StatusOK},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			store := newFakeExternalIdStore()

			rec := doUserRequest(t, store, tt.method, tt.path, tt.body)

			assert.Equal(t, tt.wantStatus, rec.Code, rec.Body.String())
			if tt.wantMessage != "" {
				assert.Contains(t, rec.Body.String(), tt.wantMessage)
			} else {
				assert.Equal(t, tt.body, rec.Body.String(), "the handler must receive the whole body")
			}
			assert.Equal(t, tt.wantChecked, store.calls > 0, "store calls")
		})
	}
}

func TestCheckUniqueUserExternalIdStoreError(t *testing.T) {
	store := newFakeExternalIdStore()
	store.err = errors.New("db down")
	body := `{"username":"bnew","external_id":1007}`

	rec := doUserRequest(t, store, http.MethodPost, "/users", body)

	assert.Equal(t, http.StatusOK, rec.Code, "a failed check is left to the unique index")
	assert.Equal(t, body, rec.Body.String())
}

// TestPgExternalIdStore checks the query against the real go_user table, read only.
func TestPgExternalIdStore(t *testing.T) {
	if _, ok := os.LookupEnv("DB_PASSWORD"); !ok {
		t.Skip("DB_PASSWORD is not set, no database to test against")
	}
	l, err := golog.NewLogger("simple", golog.ErrorLevel, "test_external_id")
	require.NoError(t, err)
	dsn := config.GetPgDbDsnUrlFromEnvOrPanic(defaultDBIp, defaultDBPort, tools.ToSnakeCase(version.APP), version.AppSnake, defaultDBSslMode)
	db, err := database.GetInstance("pgx", dsn, runtime.NumCPU(), l)
	require.NoError(t, err)
	defer db.Close()
	store := pgExternalIdStore{db: db}

	t.Run("unused external_id", func(t *testing.T) {
		username, err := store.UserWithExternalId(-12345, 0)
		assert.NoError(t, err)
		assert.Empty(t, username)
	})

	t.Run("external_id of an existing user", func(t *testing.T) {
		var id, externalId int
		id, err = db.GetQueryInt("SELECT COALESCE(min(id), 0) FROM go_user WHERE external_id > 0;")
		require.NoError(t, err)
		if id == 0 {
			t.Skip("no user with an external_id in go_user")
		}
		externalId, err = db.GetQueryInt("SELECT external_id FROM go_user WHERE id = $1;", id)
		require.NoError(t, err)
		username, err := db.GetQueryString("SELECT username FROM go_user WHERE id = $1;", id)
		require.NoError(t, err)

		found, err := store.UserWithExternalId(int32(externalId), 0)
		assert.NoError(t, err)
		assert.Equal(t, username, found, "another user has this external_id")

		found, err = store.UserWithExternalId(int32(externalId), int32(id))
		assert.NoError(t, err)
		assert.Empty(t, found, "the user itself is not another user")
	})
}
