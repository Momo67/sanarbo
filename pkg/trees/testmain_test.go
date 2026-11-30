package trees

import (
	"fmt"
	"os"
	"testing"

	"github.com/lao-tseu-is-alive/go-cloud-k8s-common-libs/pkg/config"
	"github.com/lao-tseu-is-alive/go-cloud-k8s-common-libs/pkg/tools"
	"github.com/lao-tseu-is-alive/sanarbo/cmd/sanarboServer/db/migrations"
	"github.com/lao-tseu-is-alive/sanarbo/pkg/version"
)

// TestMain applies the database migrations before the tests, so the tests using the database
// also work on a fresh one: otherwise they could run before the server started by a test creates the tables.
func TestMain(m *testing.M) {
	if _, ok := os.LookupEnv("DB_PASSWORD"); ok {
		dsn := config.GetPgDbDsnUrlFromEnvOrPanic(defaultDBIp, defaultDBPort, tools.ToSnakeCase(version.APP), version.AppSnake, defaultDBSslMode)
		if err := migrations.Up(dsn); err != nil {
			fmt.Fprintf(os.Stderr, "cannot apply the database migrations before the tests: %v\n", err)
			os.Exit(1)
		}
	}
	os.Exit(m.Run())
}
