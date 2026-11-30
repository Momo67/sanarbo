# Notes

Working notes for sanarbo: what to check before deploying, open questions and follow-ups.

## Before deploying to production

- **Migration 000007** (unique `go_user.external_id`, PR #27): look for duplicates first, the migration fails at startup if any exist.

  ```sql
  SELECT external_id, array_agg(username)
  FROM go_user
  WHERE external_id > 0
  GROUP BY 1
  HAVING count(*) > 1;
  ```

  If the server stops with `schema_migrations` at version 7 dirty: fix the duplicates, then
  `UPDATE schema_migrations SET version = 6, dirty = false;` and restart.
- **Groups** (PR #13): `object_admin`, `object_editor` and `object_validator` must exist and be active.
  Migration 000006 creates `object_validator`.

## Open questions

- Is `treesValidatedToUpdate` (XML export to Goeland) still used by an external job?
- Tree creation via the API (`POST /trees`): the `sanarbo` role has no `USAGE` on `seq_tree_mobile_id`.
  If it is wanted, a DBA has to run as `postgres`:
  `GRANT USAGE ON SEQUENCE seq_tree_mobile_id TO sanarbo;`
  The frontend never calls `POST /trees`.

## Follow-ups

- **bcrypt cost in production**: since PR #18, hashes move from cost 4 to cost 12 at each user's next login.
  Locally on 2026-11-30, 37 of 40 users were still at cost 4. To check production:

  ```sql
  SELECT substr(password_hash, 1, 7) AS cost, count(*)
  FROM go_user
  WHERE is_active
  GROUP BY 1;
  ```

- **go-cloud-k8s-user-group v0.3.4**: unmaintained, and it blocks go-cloud-k8s-common-libs at v0.3.24.
  Going further means vendoring `pkg/users` into sanarbo.
  Its `UserCreate` error response also dumps the whole user, including `password_hash`.
- **govulncheck**: GO-2026-6875 and GO-2026-6872 (echo Proxy and RateLimiter, not used by sanarbo); no fix yet.
- **`GET /trees/search`** (PR #7) is not used by the frontend yet.
- **List limit**: the map asks for `limit=1000000`, which the server caps at 100000.
  Raise `listMaxLimit` if the number of active trees gets close to it (38053 on 2026-11-10).

## Development

- Run tests on a fresh database, not the local one:

  ```sh
  docker run -d --name sanarbo-ci-db -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55432:5432 postgis/postgis:14-3.3
  make test PORT=9998 DB_HOST=127.0.0.1 DB_PORT=55432 DB_NAME=postgres DB_USER=postgres DB_PASSWORD=postgres DB_SSL_MODE=disable
  ```

- Frontend tests: `npx vitest run --environment jsdom` in `cmd/sanarboServer/sanarboFront`.
- `dist/` is embedded in the binary: rebuild it with `npx vite build` after any frontend change.
- `go test` caches results: use `go clean -testcache` after a database change.
