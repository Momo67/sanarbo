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

## Releasing

1. Bump `VERSION` in `pkg/version/version.go` (and `VERSION` in `sanarboFront/src/config.js`, then rebuild `dist/`),
   commit and push to `main`, not to a feature branch.
2. `make release`: builds, tests, then creates and pushes the annotated tag `vX.Y.Z`.
3. The tag starts `docker-publish.yml` (PR #33, #34, #36): tests, then the binary (`make build-binary`) and the image
   on ghcr.io with the same REVISION and BuildStamp, then the GitHub release titled `X.Y.Z` with notes generated
   from the merged pull requests and the binary `sanarboServer (linux amd64)`.
   If the release already exists (made by hand), the binary is only uploaded to it.

The production runs this binary in a systemd service; the image is published too.
Check the version of a binary with `go version -m sanarboServer` or `/info` on the server.

### Download and install a release binary

With `curl`, no GitHub account needed (the repository is public); the simplest on a server:

```sh
curl -fL -O https://github.com/Momo67/sanarbo/releases/latest/download/sanarboServer
curl -fL -O https://github.com/Momo67/sanarbo/releases/latest/download/sanarboServer.sha256
sha256sum -c sanarboServer.sha256   # must print: sanarboServer: OK
chmod +x sanarboServer
```

For a given version, replace `latest/download` by `download/v2.4.4`.
Releases before v2.4.5 have no `.sha256` file.

With `gh` (it must be logged in, even for a public repository); without a tag it takes the latest release:

```sh
gh release download --repo Momo67/sanarbo --pattern 'sanarboServer*'   # or: gh release download v2.4.4 ...
sha256sum -c sanarboServer.sha256
chmod +x sanarboServer
```

Install it in place of the running one:

```sh
sudo systemctl stop sanarbo
sudo install -m 755 sanarboServer /usr/local/bin/sanarboServer
sudo systemctl start sanarbo
```

### Install gh

The Debian package (`sudo apt install gh`) is old: with 2.46, `gh pr edit` fails on the Projects (classic) deprecation.
Use the GitHub apt repository instead; it replaces the Debian package and `apt upgrade` keeps it up to date:

```sh
(type -p wget >/dev/null || (sudo apt update && sudo apt install wget -y)) \
  && sudo mkdir -p -m 755 /etc/apt/keyrings \
  && out=$(mktemp) && wget -nv -O"$out" https://cli.github.com/packages/githubcli-archive-keyring.gpg \
  && cat "$out" | sudo tee /etc/apt/keyrings/githubcli-archive-keyring.gpg > /dev/null \
  && sudo chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg \
  && sudo mkdir -p -m 755 /etc/apt/sources.list.d \
  && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
     | sudo tee /etc/apt/sources.list.d/github-cli.list > /dev/null \
  && sudo apt update \
  && sudo apt install gh -y
gh auth login -h github.com
gh --version
```

## Next release

Merged since v2.4.4, to check once the next tag is released and deployed:

- **Tree search** (PR #40): with the "public trees" filter, searching a private tree by id with the magnifier zooms on
  it and shows it, instead of "Aucun arbre trouvé" (same as the zoom button of the validation list, PR #25).
- **Checksum** (PR #39): the release holds `sanarboServer.sha256`, and `sha256sum -c sanarboServer.sha256`
  prints `sanarboServer: OK` next to the downloaded binary.
- **REVISION** (PR #36): the binary and the image show exactly the tag (`go version -m sanarboServer` or `/info`).
  The v2.4.3 and v2.4.4 release binaries and images show a wrong REVISION (`ec2edb6-dirty`, `v2.4.3-4-g09276de`);
  their code is right.

Once checked, empty this section for the following release.

## Open questions

- Is `treesValidatedToUpdate` (XML export to Goeland) still used by an external job?
- Tree creation via the API (`POST /trees`): the `sanarbo` role has no `USAGE` on `seq_tree_mobile_id`.
  If it is wanted, a DBA has to run as `postgres`:
  `GRANT USAGE ON SEQUENCE seq_tree_mobile_id TO sanarbo;`
  The frontend never calls `POST /trees`.

## Follow-ups

- **bcrypt cost in production**: since PR #18, hashes move from cost 4 to cost 12 at each user's next login.
  The admin from `.env` always stays at cost 4: user-group resets it at every startup.
  `go_user` records no last login, so unused accounts cannot be told apart.

  | Date       | Database   | Active users | Cost 4 | Cost 12 |
  |------------|------------|-------------:|-------:|--------:|
  | 2026-11-30 | local      |           40 |     37 |       3 |
  | 2026-12-08 | production |           55 |     39 |      16 |

  Next step: count again around 2027-01-08, then review with the business teams the accounts still at cost 4
  (disable unused ones, or force a password change). Read-only queries:

  ```sql
  SELECT substring(password_hash FROM 5 FOR 2) AS bcrypt_cost, is_active, count(*) AS users
  FROM go_user
  GROUP BY 1, 2
  ORDER BY 2 DESC, 1;

  SELECT username FROM go_user WHERE is_active AND password_hash LIKE '$2a$04$%' ORDER BY username;
  ```

- **GitHub Actions on Node 20**: the CI warns that `actions/checkout@v4`, `setup-go@v5` and the docker actions
  target the deprecated Node 20 and are forced to run on Node 24; upgrade them when new major versions are out.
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
- Frontend dev (`npm run dev`) calls `VITE_BACKEND_URL` from `.env.development` (`http://localhost:9999`).
  To use the dev server instead of the running service, set it in `.env.development.local` (not committed):
  `VITE_BACKEND_URL='http://localhost:9998'`, with `PORT=9998` in the repository `.env`.
- `dist/` is embedded in the binary: rebuild it with `npx vite build` after any frontend change.
- `go test` caches results: use `go clean -testcache` after a database change.
