# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

sanarbo ("health of tree" in Esperanto) manages the health care of the trees of the City of Lausanne.
It is a Go (Echo) REST server that also serves a Vue 3 / Vuetify / OpenLayers single page app embedded in the binary.

## Commands

The Makefile includes and exports `.env` (copy `.env_sample`); `DB_PASSWORD` must be set for most targets.
Variables given on the command line override `.env`.
Go comes from mise (`mise.toml`).

```sh
make run                      # oapi-codegen, then go run ./cmd/sanarboServer
make test                     # go test -race ./... -coverprofile coverage.out
make build                    # clean + test + oapi-codegen + build bin/sanarboServer with -X version ldflags
make openapi-codegen          # regenerate pkg/trees/*.gen.go from api/trees.yaml
go test ./pkg/trees -run TestServiceUpdatePermissions -v   # single test (export the DB_* variables for DB tests)
go clean -testcache           # test results are cached, even when the database changed
```

- `make build` and `make test` also start the server in `TestMainExec`: pass another port (e.g. `PORT=9998`) when an instance already listens on the `.env` port.
- `make test` uses the database from `.env`. Tests apply the migrations and some write rows.
  To test on a disposable database:

  ```sh
  docker run -d --name sanarbo-ci-db -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55432:5432 postgis/postgis:14-3.3
  make test PORT=9998 DB_HOST=127.0.0.1 DB_PORT=55432 DB_NAME=postgres DB_USER=postgres DB_PASSWORD=postgres DB_SSL_MODE=disable
  ```

  `DB_HOST` must be an IP address (common-libs does not resolve names).
  Tests that need the Goeland tables call `skipIfTablesMissing` and are skipped on such a database.
  DB tests are skipped when `DB_PASSWORD` is not set.
- `oapi-codegen` must be exactly v2.3.0 (`make` checks it); another version silently rewrites the generated files.

Frontend (`cmd/sanarboServer/sanarboFront`, Node from `.node-version`):

```sh
npm run dev                                   # vite on :5173, backend VITE_BACKEND_URL (.env.development, override in .env.development.local)
npx vite build                                # writes dist/, which is committed and embedded in the Go binary
npx vitest run --environment jsdom            # all frontend tests
npx vitest run --environment jsdom src/components/__tests__/TreeForm.spec.js
```

After a frontend change, rebuild `dist/` and commit it with the change: the server serves `sanarboFront/dist` through `//go:embed`.

## Architecture

- `cmd/sanarboServer/sanarboServer.go` wires everything:
  logger (`LOG_LEVEL`, default info; debug logs JWT tokens), database, `migrations.Up`, JWT checker, Echo server from
  `go-cloud-k8s-common-libs` (`goHttpEcho`), then routes.
  - Public: `POST /login` (with the `rehashPasswordOnLogin` middleware), `/health`, `/readiness`, `/info`, and the SPA.
  - JWT-protected group `/goapi/v1`: the user and group endpoints of `go-cloud-k8s-user-group` (`users.RegisterHandlers`) and the trees API (`trees.RegisterHandlers`).
  - Group middlewares only apply to routes registered after `r.Use`, which is why `checkUniqueUserExternalId` is added before `users.RegisterHandlers`.
- `keepEchoDefaults` restores CORS and the `{message}` error body that common-libs v0.3.24 dropped; the frontend reads `message`.
- Dependency ceiling: `go-cloud-k8s-user-group` v0.3.4 (unmaintained) does not build with common-libs >= v0.3.25.
- `cmd/sanarboServer/db/migrations`: golang-migrate SQL files embedded by `migrations.go` (`Up(dsn)`), applied at startup (a failing migration stops the server) and by `TestMain` in the test packages.
  CI applies them with the migrate CLI before `go test`.
- `pkg/trees` follows an OpenAPI-first layout:
  - `api/trees.yaml` generates `trees_types.gen.go` and `trees_server.gen.go` (templates in `templates_oapi-codegen`).
  - `service.go` implements the generated `ServerInterface`: HTTP handling, privilege checks and validation.
  - `storage.go` defines the `Storage` interface, implemented in `storage_postgres.go` with the SQL constants of `tree_sql.go`.
  - Service tests use a fake `Storage`; `storage_postgres_test.go` runs against a real database.
- Privileges come from `go_group` membership looked up by name: `object_admin`, `object_editor`, `object_validator`.
  A refused privilege returns 403, never 401: the frontend logs out on any 401.
- User ids in `tree_mobile` are Goeland ids: `creator`, `last_modification_user` and `id_validator` hold `go_user.external_id`, not `go_user.id`.
  Creating, modifying or validating a tree is refused (403) when the user's `external_id` < 1; `external_id` > 0 is unique.
- The app reads Goeland tables it does not own (`thing`, `thi_arbre*`, `thi_street*`, `geodata_gestion_com.spadom_*`; list in README.md).
  The migrations only create `tree_mobile`, the dictionary tables and the user/group tables.
- `pkg/version/version.go` holds `APP`, `VERSION`, `REPOSITORY`; `REVISION` and `BuildStamp` are set by the Makefile ldflags with the module path from `go list -m`.
- `cmd/emp_mdp_to_go_user` is a separate Go module (own `go.mod`): build and test it from its directory.
- Frontend: `src/config.js` sets `BACKEND_URL` (`VITE_BACKEND_URL` in dev, default localhost:9999; the page origin in production).
  `src/composables/FetchData.js` (`useFetch`) returns `status` and the backend error message.
  `OlMap.vue` draws the trees; `TreeForm.vue` and `TreeValidation.vue` edit and validate them.

## Conventions

- Commits and code in English; one commit per fix, on a branch, with a test.
- Never log or print the `.env` values (database password, JWT secret, admin password).
