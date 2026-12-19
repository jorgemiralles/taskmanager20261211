# Technical Specification: Tasks API

| | |
|---|---|
| **Source requirements** | [`api.feature`](./api.feature), [`docs.feature`](./docs.feature) |
| **Builds on** | [`../start/spec.md`](../start/spec.md) (task fields, validation rules, messages) |
| **Date** | 2026-12-19 |
| **Status** | Approved (2026-12-19); §9 API documentation approved 2026-12-19 |

## 1. Overview

A Node.js + Express HTTP API with one endpoint per CRUD operation on tasks, storing them in
PostgreSQL. The same server also serves the web app, which uses the API for all its data
instead of `localStorage`. Server code lives in `server/` with its own `package.json`.

### In scope

- Create, list, get, update and delete endpoints under `/api/tasks`
- Serving the web app from the same origin, and moving it from `localStorage` to the API
  (details in `start/spec.md` §4–§6)
- PostgreSQL schema, created automatically at start-up
- Docker Compose file for a local PostgreSQL
- Automated API tests, locally and in CI

### Out of scope

- An edit screen in the web app: updating is available through the API only
- Importing existing `localStorage` tasks. They stay in the browser, but the app no longer
  shows them.
- Offline use, and opening `index.html` from `file://`
- Authentication, user accounts, CORS, rate limiting
- Filtering, search and pagination; partial updates (`PATCH`)
- Hosting. GitHub Pages serves static files only, so it can run neither the API nor the
  database (see §8, Deployment).

## 2. File structure

```
server/
├── package.json        # runtime dependencies: express 5, pg 8 (own lock file)
├── docker-compose.yml  # local PostgreSQL
├── schema.sql          # idempotent table definition
├── openapi.json        # OpenAPI document (§9)
├── docs/               # API documentation page (§9)
└── src/
    ├── index.js        # entry point: config, schema, listen, graceful shutdown
    ├── app.js          # createApp(repository): routes and error handling
    ├── tasks.repository.js  # createRepository(pool): the only file containing SQL queries
    └── validation.js   # validateTask(body, { defaultStatus })
e2e/database.js              # test database URL and its safety check
e2e/steps/api.steps.js       # step definitions
```

Server code uses CommonJS and runs on Node.js 24. The root `package.json` stays dev-only.
The web app talks to the server only over HTTP and still has no libraries or build step.

## 3. Data model

```sql
CREATE TABLE IF NOT EXISTS tasks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title       varchar(100)  NOT NULL CHECK (title <> ''),
  date        date          NOT NULL,
  description varchar(1000) NOT NULL DEFAULT '',
  status      text          NOT NULL DEFAULT 'Pending'
              CHECK (status IN ('Pending', 'In Progress', 'Done')),
  created_at  timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tasks_date_created_at_idx ON tasks (date, created_at);
```

The JSON shape is `{ id, title, date, description, status, createdAt }`.

- `id` is a database-generated UUID. Clients treat ids as opaque strings.
- `date` is always a `YYYY-MM-DD` string. Queries format it as text, so the
  `pg` driver never converts it to a JavaScript `Date` and time zones never shift a day.
- `createdAt` is an ISO 8601 UTC string. It is set on create and never changes.

## 4. Endpoints

| Operation | Request | Success | Errors |
|---|---|---|---|
| Create | `POST /api/tasks` | `201`, the task, `Location: /api/tasks/<id>` | `400` |
| Read all | `GET /api/tasks` | `200`, array ordered by `date`, `createdAt`, `id` | |
| Read one | `GET /api/tasks/:id` | `200`, the task | `404` |
| Update | `PUT /api/tasks/:id` | `200`, the updated task | `400`, `404` |
| Delete | `DELETE /api/tasks/:id` | `204`, no body | `404` |

- Request and response bodies are JSON.
- `PUT` replaces all editable fields: an omitted `description` becomes empty, and `status`
  is required so that omitting it cannot silently reset a task to `Pending`.
- `id` and `createdAt` in a request body, and any unknown fields, are ignored.
- An id that is not a UUID gives `404`, the same as an unknown id.
- For `PUT`, the body is validated before the task is looked up. An empty body with an
  unknown id would therefore give `400`; the "unknown ids" scenario sends a valid body.

### Web app files

Any other `GET` serves the web app: `/` returns `index.html`, and `/css/*` and `/js/*` return
those folders. Nothing else in the repository (`server/`, `specs/`, `.git/`…) is served.

## 5. Validation and errors

Every error response has the same shape, with all validation errors reported together:

```json
{ "errors": [{ "field": "title", "message": "Title is required" }] }
```

`field` is present only for validation errors. Rules and messages are those of
`start/spec.md` §5 (title, date, description, status; text trimmed), with these additions:

| Case | Status | Message |
|---|---|---|
| `status` omitted on `POST` | `201` | defaults to `Pending` |
| `status` omitted on `PUT` | `400` | `Status is invalid` |
| Field is not a string, or contains a NUL character | `400` | `<Field> is invalid` (e.g. `Title is invalid`) |
| Body is missing or not a JSON object | `400` | `Request body must be a JSON object` |
| Malformed JSON | `400` | `Request body must be valid JSON` |
| Body over 100 kB | `413` | `Request body is too large` |
| Any other malformed request | `4xx` | `Bad request` |
| Unknown task id | `404` | `Task not found` |
| Unknown route | `404` | `Not found` |
| Database or unexpected failure | `500` | `Internal server error` |

An omitted or `null` field counts as missing. The validation rules are reimplemented in
`server/src/validation.js` because `js/tasks.js` is a browser script that needs `window`.
The web app validates first for quick feedback, but the server's check is the one that counts;
changes to the rules must be made in both.

## 6. Configuration and running

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | none, required | PostgreSQL connection string |
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` | Listen address; `0.0.0.0` is needed to publish the port from a sandbox |

```
cd server
npm install
docker compose up -d --wait
DATABASE_URL=postgres://taskmanager:taskmanager@localhost:5432/taskmanager npm start
```

Then open `http://localhost:3000`.

- `npm run start:production` reads the production settings from `server/.env.production`, which
  is git-ignored; `server/.env.example` shows its format. Variables already set in the shell
  take precedence over the file. The connection uses TLS with certificate checks
  (`sslmode=verify-full`).
- The server exits with a clear message if `DATABASE_URL` is missing or the database cannot
  be reached.
- The Compose credentials are for local development only, and its port is bound to
  `127.0.0.1`.

## 7. Security

- All SQL uses parameterised queries; request data is never concatenated into SQL.
- `500` responses never include internal details; the error is logged on the server.
- `X-Powered-By` is disabled.
- No CORS headers are sent, so pages on other origins cannot read or change tasks.
- **There is no authentication**: anyone who can reach the server can read and change every
  task, and all users share one task list. This is why it listens on `127.0.0.1` by default. Add authentication before
  exposing it publicly.

## 8. Verification

All features run with one command, `npm test`, and now need PostgreSQL.

- Playwright starts the real server on port 3100 against the test database, and never reuses
  a running server, so tests cannot touch development data.
- `TEST_DATABASE_URL` defaults to the Compose database `taskmanager_test`. Tests empty the
  `tasks` table before each scenario, and refuse to run unless the database name ends in
  `_test`. Compose creates both `taskmanager` and `taskmanager_test`.
- All scenarios share one database, so they run in a single worker.
- `api.feature` runs once, in an `api` project that uses Playwright's HTTP client and no
  browser. The other features run in Chromium, Firefox and WebKit.
- In CI, each job (API and the three browsers) has its own PostgreSQL service container.

### Deployment

The `deploy` job is **removed** from `ci.yml`: a static copy on GitHub Pages would have no API
and could not show or save tasks. The site already published there stays as it is, still using
`localStorage`, until it is taken down in the repository settings. Choosing a host for the
server and database is separate work, and needs authentication first (§7).

### Scenario coverage

| Scenario | How it is met |
|---|---|
| Create a task through the API | §4 Create, §3 |
| Description and status are optional when creating a task | §3 defaults, §5 |
| Reject an invalid new task | §5 rules |
| Report every validation error at once | §5 error shape |
| Reject a body that is not valid JSON | §5 malformed JSON |
| List tasks in date order | §4 Read all |
| List tasks when there are none | §4 Read all: `[]` |
| Get one task | §4 Read one |
| Update a task | §4 Update, §3 `createdAt` |
| Reject an invalid update | §5 rules; nothing written |
| Delete a task through the API | §4 Delete |
| Unknown task ids are not found | §4 and §5 `Task not found` |

## 9. API documentation

| Address | Returns |
|---|---|
| `GET /api/openapi.json` | The OpenAPI 3.1 document, as JSON |
| `GET /api/docs` | A web page (Swagger UI) showing every endpoint, with **Try it out** |

### OpenAPI document (`server/openapi.json`)

- Written by hand and served as is. Title `Task Manager API`; server URL `/`, so requests go
  to the server that served the page.
- Describes the five operations of §4, with these summaries: `List all tasks`,
  `Create a task`, `Get a task`, `Update a task`, `Delete a task`.
- Each operation lists its parameters, request body, and every response status of §4 and §5
  that applies to it, including `413` and `500`, with an example for each body.
- Shared schemas: `Task`, `NewTask` (`status` optional), `TaskUpdate` (`status` required) and
  `Errors`. They carry the limits, formats and status values of §3 and §5.
- The documentation addresses themselves are not listed.

### Page (`server/docs/`)

- Uses `swagger-ui-dist`, a new runtime dependency of `server/` only. Its files are served
  from `/api/docs/assets/`, never from a CDN. Only the script and stylesheet the page needs
  are served.
- `swagger-ui-dist` depends on `@scarf/scarf`, which reports installations to a third party.
  It is turned off with `"scarfSettings": { "enabled": false }` in `server/package.json`.
- The external validator badge is off (`validatorUrl: null`), so the document is never sent
  to another site.
- The web app does not link to the page.
- **Try it out** sends real requests: creating, updating or deleting there changes the real
  tasks. The page's description says so.

### Security

The page is available to anyone who can reach the server. It gives no access beyond the API
itself, which already has no authentication (§7).

### Verification

- `docs.feature` runs in the three browsers. The scenario added to `api.feature` runs in the
  `api` project.
- "Valid OpenAPI document" is checked with `@seriousme/openapi-schema-validator`, a dev-only
  dependency of the root `package.json`.
- "Exactly the endpoints of the API" compares the document's methods and paths with the
  routes registered in the Express router, so adding an endpoint without documenting it
  fails the tests.

| Scenario | How it is met |
|---|---|
| Get the OpenAPI document | §9 OpenAPI document |
| See every endpoint | §9 Page, summaries |
| Try an endpoint from the page | §9 Page: Try it out, server URL `/` |
