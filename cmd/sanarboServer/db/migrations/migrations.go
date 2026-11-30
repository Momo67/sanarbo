// Package migrations holds the database migrations of sanarbo (https://github.com/golang-migrate/migrate).
// The server applies them at startup, and the tests that use the database apply them before running,
// so they also work on a fresh database.
package migrations

import (
	"embed"
	"errors"
	"fmt"
	"strings"

	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/pgx/v5"
	"github.com/golang-migrate/migrate/v4/source/iofs"
)

//go:embed *.sql
var sqlFiles embed.FS

// Up applies the pending migrations to the database at dsn, a postgres:// url.
// It does nothing when the database is already up to date. Concurrent calls are safe:
// golang-migrate holds a postgres advisory lock while migrating.
func Up(dsn string) error {
	source, err := iofs.New(sqlFiles, ".")
	if err != nil {
		return fmt.Errorf("cannot read the migrations: %w", err)
	}
	m, err := migrate.NewWithSourceInstance("iofs", source, strings.Replace(dsn, "postgres", "pgx5", 1))
	if err != nil {
		return fmt.Errorf("cannot prepare the migrations: %w", err)
	}
	defer m.Close()
	if err := m.Up(); err != nil && !errors.Is(err, migrate.ErrNoChange) {
		return fmt.Errorf("cannot apply the migrations: %w", err)
	}
	return nil
}
