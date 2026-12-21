# Technical Specification: Task REST API

| | |
|---|---|
| **Source requirements** | [`api.feature`](./api.feature) |
| **Builds on** | [`../start/spec.md`](../start/spec.md) (task fields and validation rules) |
| **Date** | 2026-12-21 |
| **Status** | Approved (2026-12-21) |

## 1. Overview

An HTTP API for tasks with one endpoint per CRUD operation (create, read one, list, update,
delete), described by an **OpenAPI 3.1** document. It is built with **Node.js** and
**Express**, stores tasks in **PostgreSQL**, and runs in the **same web server** that also
serves the web app (`index.html`, `css/`, `js/`). The web app stores all its tasks through
this API instead of `localStorage` (see [`../start/spec.md`](../start/spec.md) §4–§6).

### In scope

- `server/`: an Express app with the `/api` routes, static file serving, PostgreSQL access,
  and the OpenAPI document served at `/api/openapi.json`.
- A local PostgreSQL via Docker Compose for development and tests.
- Switching the web app from `localStorage` to the API (`js/tasks.js` becomes an API client,
  `js/storage.js` is removed); the UI changes are specified in `start/spec.md`.
- E2E tests for `api.feature`, and CI running the whole suite against the Node server with a
  PostgreSQL service container.
- Removing the GitHub Pages deploy job, since Pages cannot run the server.

### Out of scope

- Editing tasks in the UI (only the API can update).
- Importing tasks that earlier versions saved in a browser's `localStorage`.
- Authentication, authorisation, CORS, rate limiting, pagination, filtering, `PATCH`.
- Deploying the server anywhere (choosing a host is a separate decision).
- An interactive documentation page (Swagger UI and similar would need a new dependency or a
  CDN); the OpenAPI JSON document can be opened in any OpenAPI viewer.

### Constraints

- Runtime dependencies are limited to **`express`** (v5) and **`pg`**. No ORM, no
  validation or OpenAPI middleware library; validation is hand-written (§5) and the OpenAPI
  document is a static file kept in sync by hand and checked by the E2E tests.
- **Node.js 24** (the version CI already uses). CommonJS modules (`require`), no build step.
- The browser code (`index.html`, `js/`, `css/`) still has no dependencies and uses classic
  scripts; it talks to the server only over HTTP.

## 2. File structure

```
server/
├── package.json       # runtime deps: express, pg; scripts: start, db:up, db:down
├── package-lock.json
├── compose.yaml       # local PostgreSQL 17 for development and tests
├── openapi.json       # OpenAPI 3.1 document, served at /api/openapi.json
├── schema.sql         # CREATE TABLE IF NOT EXISTS tasks …, applied on start-up
└── src/
    ├── index.js       # entry point: read config, connect, apply schema, listen
    ├── app.js         # createApp({ repository }): Express app, routes, static files, errors
    ├── validation.js  # validateTask(body) → { value, errors }
    └── repository.js  # createRepository(pool): list, get, create, update, remove (SQL)
```

`server/` has its own `package.json`, so the app's runtime dependencies stay apart from the
root `package.json`, which stays dev-only (E2E tooling).

## 3. Configuration

Read from environment variables in `server/src/index.js`:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8000` | HTTP port (the port the docs and E2E tests already use) |
| `HOST` | `0.0.0.0` | Bind address (all interfaces, so it is reachable from a sandbox) |
| `DATABASE_URL` | `postgres://taskmanager:taskmanager@localhost:5432/taskmanager` | PostgreSQL connection string (matches `compose.yaml`) |

On start-up the server connects, runs `schema.sql` and then listens. If the database cannot
be reached it logs the error and exits with code 1. On `SIGINT`/`SIGTERM` it stops accepting
connections and closes the pool.

Commands (from `server/`):

| Task | Command |
|---|---|
| Start the database | `npm run db:up` (`docker compose up -d --wait`) |
| Stop the database | `npm run db:down` (`docker compose down`) |
| Run the server | `npm start` (`node src/index.js`) → `http://localhost:8000` |

## 4. Data model

### Table

```sql
CREATE TABLE IF NOT EXISTS tasks (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  title       varchar(100)  NOT NULL CHECK (title <> ''),
  date        date          NOT NULL,
  description varchar(1000) NOT NULL DEFAULT '',
  status      text          NOT NULL DEFAULT 'Pending'
                            CHECK (status IN ('Pending', 'In Progress', 'Done')),
  created_at  timestamptz   NOT NULL DEFAULT now(),
  updated_at  timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tasks_date_created_at_idx ON tasks (date, created_at);
```

The `CHECK`s repeat the API validation as a safety net; the API validates first, so users
only ever see the messages in §5.

### Task resource (JSON)

Same fields as the web app's task (`start/spec.md` §3) plus `updatedAt`:

| Field | Type | Notes |
|---|---|---|
| `id` | string (uuid) | Generated by PostgreSQL (`gen_random_uuid()`), read-only |
| `title` | string | 1–100 chars, trimmed |
| `date` | string (`YYYY-MM-DD`) | A real calendar date |
| `description` | string | 0–1000 chars, trimmed; `""` when not given |
| `status` | string | `Pending`, `In Progress` or `Done`; `Pending` when not given |
| `createdAt` | string (ISO 8601) | Set on create, read-only |
| `updatedAt` | string (ISO 8601) | Set on create and on every update, read-only |

- The `pg` type parser for `date` (OID 1082) returns the raw `YYYY-MM-DD` string, so dates
  are never shifted by the server's time zone.
- Timestamps are returned with `toISOString()` (UTC, e.g. `2026-12-21T10:30:00.000Z`).
- Column names are snake_case in SQL and camelCase in JSON; the repository maps them.

No migration: tasks in a browser's `localStorage` from earlier versions are not imported.

## 5. Validation (`server/src/validation.js`)

`validateTask(body)` takes the parsed request body and returns
`{ value: { title, date, description, status }, errors: [{ field, message }] }`.
The rules and messages are the ones in `start/spec.md` §5, checked in the same order and all
returned together:

| Rule | `field` | `message` |
|---|---|---|
| `title` missing, not a string, or empty after trim | `title` | `Title is required` |
| `title.trim()` longer than 100 chars | `title` | `Title must be 100 characters or fewer` |
| `date` missing or empty | `date` | `Date is required` |
| `date` not a valid `YYYY-MM-DD` calendar date (same `isValidDate` as `js/tasks.js`) | `date` | `Date is invalid` |
| `description` given and not a string | `description` | `Description must be a string` |
| `description.trim()` longer than 1000 chars | `description` | `Description must be 1000 characters or fewer` |
| `status` given and not one of the three values | `status` | `Status is invalid` |

- Missing `description` → `""`; missing `status` → `Pending`.
- Unknown properties (including `id`, `createdAt`, `updatedAt`) are ignored.
- Strings are not coerced: `title: 42` is `Title is required`.

## 6. HTTP API (`server/src/app.js`)

All API responses are JSON (`application/json; charset=utf-8`). Request bodies must be JSON
(`express.json()`, limit `100kb`).

### Endpoints

| Operation (`operationId`) | Method and path | Success | Errors |
|---|---|---|---|
| `listTasks` | `GET /api/tasks` | `200` array of tasks, ordered by `date`, then `createdAt` | – |
| `createTask` | `POST /api/tasks` | `201` the task, `Location: /api/tasks/<id>` | `400` |
| `getTask` | `GET /api/tasks/{id}` | `200` the task | `404` |
| `updateTask` | `PUT /api/tasks/{id}` | `200` the updated task | `400`, `404` |
| `deleteTask` | `DELETE /api/tasks/{id}` | `204` no body | `404` |

- **Update is a full replacement** of `title`, `date`, `description` and `status`, with the
  same validation and defaults as create (so an omitted `status` becomes `Pending`).
  `updatedAt` is set to `now()`; `id` and `createdAt` never change.
- For `PUT`, validation runs before the existence check: an invalid body for an unknown id
  returns `400`.
- An `{id}` that is not a UUID returns `404 Task not found` without querying the database
  (avoids a PostgreSQL cast error).

### Error responses

Every error uses one shape:

```json
{ "errors": [ { "field": "title", "message": "Title is required" } ] }
```

`field` is present only for field validation errors.

| Situation | Status | `message` |
|---|---|---|
| Field validation failed (§5) | `400` | the messages from §5, one entry per error |
| Body is not valid JSON, or not a JSON object (e.g. an array) | `400` | `Request body must be a JSON object` |
| Body larger than 100 kB | `413` | `Request body is too large` |
| Task id unknown or not a UUID | `404` | `Task not found` |
| Any other path under `/api` | `404` | `Not found` |
| Unexpected error (e.g. database down) | `500` | `Internal server error` (details logged to the console, never sent) |

### OpenAPI document (`server/openapi.json`)

- `openapi: "3.1.0"`, `info.title: "Task Manager API"`, `info.version: "1.0.0"`,
  `servers: [{ "url": "/api" }]`, so paths are written as `/tasks` and `/tasks/{id}`.
- `security: []`: no authentication, stated explicitly (§8).
- `components.schemas`: `Task` (response, all fields, `id`/`createdAt`/`updatedAt`
  `readOnly`), `TaskInput` (request body: `title` and `date` required, `description` and
  `status` optional with defaults, `status` an `enum`, max lengths, `date` with
  `format: date`), `Error` (the error shape above).
- Every operation has its `operationId`, a summary, the `id` path parameter
  (`format: uuid`) where relevant, its request body, and every status code from the table
  above with a schema and an example.
- Served as-is at `GET /api/openapi.json`.

### Static web app

The same Express app serves the web app with `express.static`, **only** for these paths, so
`server/`, `specs/`, `.git` and other repository files are never exposed:

| URL | File |
|---|---|
| `/` and `/index.html` | `index.html` |
| `/css/…` | `css/` |
| `/js/…` | `js/` |

Any other non-API path returns `404` (plain text). Hash routes (`#/calendar`, …) need no
server support because the hash is never sent to the server.

### Middleware order

1. `GET /api/openapi.json`
2. `/api` router: `express.json()`, the five task routes, then the `/api` 404 handler
3. Static files (`/`, `/css`, `/js`)
4. API error handler (JSON parse errors → `400`, too large → `413`, others → `500`)

The `x-powered-by` header is disabled.

## 7. Repository (`server/src/repository.js`)

`createRepository(pool)` returns an object of async functions. All SQL uses parameters
(`$1`, `$2`, …), never string concatenation.

| Function | Returns | SQL |
|---|---|---|
| `list()` | `Task[]` | `SELECT … ORDER BY date, created_at, id` |
| `get(id)` | `Task` or `null` | `SELECT … WHERE id = $1` |
| `create(value)` | `Task` | `INSERT … RETURNING …` |
| `update(id, value)` | `Task` or `null` | `UPDATE … SET …, updated_at = now() WHERE id = $1 RETURNING …` |
| `remove(id)` | `boolean` | `DELETE … WHERE id = $1` (`rowCount === 1`) |

`createApp({ repository })` takes the repository as a parameter, so the app could be tested
without a database later; `index.js` wires the real `pg.Pool`.

## 8. Security

- Parameterised SQL only (§7).
- Only `index.html`, `css/` and `js/` are served statically (§6).
- Internal errors are logged but not returned to the client.
- The API stores titles and descriptions as given (trimmed); clients must render them
  safely. The web app does (`textContent` only, `start/spec.md` §7).
- No authentication: the server is meant for local use. Bind to `127.0.0.1` (`HOST`) on a
  shared network. Adding authentication is out of scope.

## 9. Verification

### Automated E2E tests

The Playwright web server changes from `python3 -m http.server 8000` to the Node server, so
**every** feature (task admin, calendar and API) runs against it; this also proves the same
server serves the web app and the API.

- `playwright.config.js`: `webServer.command` = `node server/src/index.js` with `PORT=8000`,
  so `baseURL` stays `http://localhost:8000`. A new project **`api`** runs only the generated
  `api.feature` tests (no browser needed; uses Playwright's `request` fixture). The browser
  projects (`chromium`, `firefox`, `webkit`) ignore it, so API scenarios do not run three
  times.
- **Isolation:** all scenarios share one database, so an auto fixture in
  `e2e/steps/taskadmin.steps.js` runs `TRUNCATE tasks` before every test, and tests run one
  at a time (`workers: 1`, `fullyParallel: false`). The fixture connects with `pg` using the
  same `DATABASE_URL` as the server; `pg` is added to the root `package.json`
  `devDependencies`.
- Seeding steps (`the following tasks exist:`, `… exists in the API`) use `POST /api/tasks`.
- New steps in `e2e/steps/api.steps.js`, using the shared `test` fixture via `createBdd`.
- `e2e/run.sh` installs the server dependencies if missing and, unless `DATABASE_URL` is
  set, starts the database with `docker compose -f server/compose.yaml up -d --wait`.
- Running locally: `e2e/run.sh` (all projects) or `e2e/run.sh --project=api`.

### Continuous integration

`.github/workflows/ci.yml`:

- The E2E matrix gains a fourth entry, `api`, which skips the browser install step.
- Every E2E job gets a `postgres:17` service container (user/password/db `taskmanager`,
  port 5432, health check) and runs `npm ci --prefix server` before the tests;
  `DATABASE_URL` points at the service.
- The `deploy` job (GitHub Pages) is removed, with its `pages`/`id-token` permissions: Pages
  only serves static files and the app now needs the server. The site already published there
  keeps serving the old `localStorage` version until Pages is disabled in the repository
  settings.

### Scenario coverage

| Scenario | How it is met |
|---|---|
| Create a task with all fields | §6 `createTask` → `201`, body, `Location` |
| Optional fields get their defaults | §5 defaults: `description` `""`, `status` `Pending` |
| Reject a task with invalid fields (3 examples) | §5 rules → `400` with `field` and `message`; nothing inserted |
| Reject a request body that is not valid JSON | §6 error handler → `400 Request body must be a JSON object` |
| List tasks in date order | §6 `listTasks`, §7 `ORDER BY date, created_at` |
| Get a task by id | §6 `getTask` |
| Get a task that does not exist | §6 → `404 Task not found` |
| Update a task | §6 `updateTask`, full replacement, persisted |
| Reject an update with invalid fields | §5 rules → `400`, row unchanged |
| Update a task that does not exist | §6 → `404 Task not found` |
| Delete a task | §6 `deleteTask` → `204`, later `GET` → `404` |
| Delete a task that does not exist | §6 → `404 Task not found` |
| The OpenAPI document describes every operation | §6 OpenAPI document, version `3.1.0`, five operations |
| Unknown API paths return a JSON error | §6 `/api` 404 handler → `Not found` |
| The same server serves the web app | §6 Static web app; also every UI scenario now runs on the Node server and stores its tasks through the API |

Check manually: the server exits with a clear message when PostgreSQL is down; a non-UUID id
(`GET /api/tasks/abc`) gives `404`; `GET /server/package.json` and `GET /specs/` give `404`;
the OpenAPI document validates in an OpenAPI 3.1 validator.
