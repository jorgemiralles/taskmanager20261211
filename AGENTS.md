# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Copilot, etc.) working in this repository.

## Project

**taskmanager**: a task management application that lets users keep track of the work they
need to do. The project was started on 2026-12-11 and is a web app (HTML, CSS and vanilla
JavaScript) that stores tasks in PostgreSQL through a Node.js + Express API.

### Scope

In the web app, users can **create**, **view** and **delete** tasks. Updating tasks in the web
app is out of scope for now.

The **tasks API** (`server/`) offers create, read, update and delete endpoints, and its server
also serves the web app.

Each task has these fields:

| Field       | Description                                        |
|-------------|----------------------------------------------------|
| title       | Short name of the task (required)                  |
| date        | Date of the task, `YYYY-MM-DD` (must be valid)     |
| description | Free-text details (optional)                       |
| status      | `Pending`, `In Progress` or `Done` (default `Pending`) |

Key behaviours:

- **Create**: a task is saved when the title is present and the date is valid; otherwise an
  error is shown ("Title is required", "Date is invalid").
- **View**: the task list shows each task's title, date and status; opening a task shows all
  fields; an empty list shows "No tasks yet".
- **Delete**: deleting a task asks for confirmation; cancelling keeps the task.
- **Calendar**: a month view shows each task on its date, colour coded by status, with
  previous/next month and today navigation.

### Specifications

Specs under `specs/` are the source of truth. Keep code and specs in sync, and update the
specs first when requirements change.

- `specs/start/taskadmin.feature`: behaviour (Gherkin) for creating, viewing and deleting tasks.
- `specs/start/spec.md`: technical specification. Read it before writing code; it defines
  the data model, module APIs, validation rules, routes and UI details.
- `specs/calendar/calendar.feature` and `specs/calendar/spec.md`: the calendar view (builds
  on the start spec).
- `specs/api/api.feature`, `specs/api/docs.feature` and `specs/api/spec.md`: the tasks API
  (endpoints, database, tests) and its documentation page.

A new feature gets its own folder, `specs/<feature-name>/`, holding `<feature-name>.feature`
and `spec.md`; a change to an existing feature edits that feature's files in place.

### New feature workflow

Use the project skill `.claude/skills/new-feature-workflow` (`/new-feature-workflow`) for
every new feature or behaviour change: branch → review existing stories → add or update the
`.feature` file → write `spec.md` → **user reviews and approves the specs** → build → run →
add step definitions and run the E2E suite. Never write app code before the specs are
approved.

## Tech stack

- **Plain HTML, CSS and JavaScript (ES2020+).** No frameworks, libraries, build step or
  bundler in the web app. Do not add runtime dependencies to it.
- **Dev-only tooling:** `package.json` exists only for E2E tests (Playwright +
  playwright-bdd). Nothing in `index.html`, `js/` or `css/` may depend on it.
- **Persistence:** PostgreSQL, through the tasks API. The web app does not use `localStorage`.
- **Tasks API:** Express and PostgreSQL in `server/`, with its own `package.json`. The rules
  above about frameworks and runtime dependencies apply to the web app, not to `server/`.
- **Classic `<script>` tags, not ES modules.** Each script is an IIFE that exposes at most one
  global namespace. The app must be opened through the server, not from `file://`.
- **Target browsers:** current Chrome, Edge, Firefox and Safari.
- **E2E tests:** every `specs/**/*.feature` file runs directly as Playwright tests via
  playwright-bdd; step definitions live in `e2e/steps/` (see `spec.md` §9). GitHub Actions
  runs the API scenarios, and the others in Chromium, Firefox and WebKit, on every push to
  `main` and every pull request; keep them green.
- **Deployment:** none yet. GitHub Pages cannot run the server or database; hosting needs
  authentication first (`specs/api/spec.md` §7 and §8).
- **Visual design:** follows the Figma file *Task management & to-do list app (Community)*
  (`PzSyopggPrGaN785vSfzFy`); tokens and rules are in `specs/start/spec.md` §8. Lexend Deca
  is self-hosted in `css/fonts/` (keep its OFL licence file next to it). Never load fonts or
  other assets from a CDN.
- **Design (Figma):** designs may come from Figma via its REST API (`api.figma.com`). Use a
  personal access token from the `FIGMA_TOKEN` environment variable, sent as the
  `X-Figma-Token` header. Never write the token into the repo, specs, commits or logs.

## Project structure

| Path                | Contents                                                        |
|---------------------|-----------------------------------------------------------------|
| `index.html`        | Page shell: views (list, calendar, detail), new task pop-up, script tags |
| `css/styles.css`    | All styles                                                      |
| `css/fonts/`        | Self-hosted Lexend Deca `woff2` and its OFL licence            |
| `js/api.js`         | `window.TaskApi`: `request(method, path, body)`; the only file that calls `fetch` |
| `js/tasks.js`       | `window.TaskService`: `STATUSES`, `validate`, `create`, `list`, `listInMonth`, `get`, `remove` |
| `js/calendar.js`    | `window.TaskCalendar`: pure month/date helpers for the calendar (no DOM) |
| `js/app.js`         | UI: hash routing, rendering, event handling (exposes no globals) |
| `specs/`            | Gherkin feature files and technical specs                      |
| `e2e/steps/`        | playwright-bdd step definitions for the feature files           |
| `e2e/run.sh`        | Bash runner: generate tests and run Playwright (args passed through) |
| `.github/workflows/ci.yml` | CI: API and E2E tests on pushes and pull requests |
| `playwright.config.js` | Playwright config: feature paths, local server, browsers     |
| `server/src/index.js` | Server entry point: configuration, schema, listen, shutdown      |
| `server/src/app.js` | Express app: `/api/tasks` routes, web app files, error handling |
| `server/src/tasks.repository.js` | All SQL queries on tasks                            |
| `server/src/validation.js` | API validation; same rules as `js/tasks.js`, change both  |
| `server/openapi.json` | OpenAPI document of the API; update it with every endpoint change |
| `server/docs/`      | Swagger UI page served at `/api/docs`                           |
| `server/schema.sql` | Table definition, run at every server start (must be repeatable) |
| `server/docker-compose.yml` | Local PostgreSQL with development and test databases     |
| `e2e/database.js`   | Test database URL and its safety check                          |
| `package.json`      | Dev-only dependencies and scripts for E2E tests                 |

Scripts load at the end of `<body>` in this order: `api.js`, `tasks.js`, `calendar.js`, `app.js`.

## Key technical rules

- **Tasks API:** `/api/tasks` and `/api/tasks/<id>`; errors are always
  `{ errors: [{ field?, message }] }`. Use parameterised SQL only.
- **Failures:** `TaskService.create` never rejects; `list`, `get` and `remove` reject when the
  server fails, and the UI shows an error (messages in `specs/start/spec.md` §6).
- **Task shape:** `{ id, title, date, description, status, createdAt }`.
  - `id`: UUID generated by the database.
  - `title`: required, trimmed, max 100 chars.
  - `date`: required, `YYYY-MM-DD`, must be a real calendar date.
  - `description`: optional, trimmed, max 1000 chars.
  - `status`: one of `Pending`, `In Progress`, `Done`; default `Pending`.
  - `createdAt`: ISO 8601 timestamp.
- **Error messages** must match the feature file exactly: `Title is required`,
  `Date is invalid`. Other messages are listed in `spec.md` §5.
- **Routes** (hash-based): `#/` list, `#/new` list with the new task pop-up open, `#/calendar` and
  `#/calendar/YYYY-MM` calendar, `#/task/<id>` detail. Unknown
  routes show the list; an unknown task id redirects to `#/` with `Task not found`.
- **UI messages:** `Task created`, `Task deleted`, `No tasks yet`.
- **Delete** asks for confirmation with `window.confirm`; cancelling changes nothing.
- **List order:** by `date` ascending, then `createdAt`.
- **Security:** never use `innerHTML` with task data. Build elements with
  `document.createElement` and set text with `textContent`.
- **Rendering:** re-render each view from `TaskService` on display; use event delegation
  for buttons in the list. Do not keep a separate copy of tasks in `app.js`.
- **Accessibility:** labelled fields, `role="alert"` for form errors, `role="status"` for
  notifications, focus moves to the view heading on navigation. Colour is never the only
  signal (e.g. calendar status chips also carry the status as visually hidden text).
- **New task form** is a native modal `<dialog>` (`showModal()`), opened by the `#/new`
  route over the list; closing it (Cancel, Escape, save) returns to `#/`.
- **Calendar:** weeks start on **Sunday**; month keys are `YYYY-MM`; date maths in
  `js/calendar.js` uses `Date.UTC` on strings so time zones never shift a day.

## Commands

No build step. Install once: `npm install --prefix server` for the server, and for tests
`npm install` and
`npx playwright install --with-deps chromium firefox webkit`.

| Task  | Command |
|-------|---------|
| Database | `docker compose -f server/docker-compose.yml up -d --wait` (needed to run and to test) |
| Run   | `DATABASE_URL=postgres://taskmanager:taskmanager@localhost:5432/taskmanager npm start --prefix server`, then open `http://localhost:3000` |
| Run with the production database | `npm run start:production --prefix server`; reads `server/.env.production` (git-ignored, see `server/.env.example`). Changes real data |
| Reset data | `docker compose -f server/docker-compose.yml exec db psql -U taskmanager -c 'TRUNCATE tasks'` |
| Test  | `npm test` (generates tests from `.feature` files, then runs the API tests and all browsers) |
| Test (bash) | `e2e/run.sh [playwright args]`, e.g. `e2e/run.sh --project=chromium -g "Delete a task"`; installs dev deps if missing |
| Test (interactive) | `npm run test:ui` |
| Test (interactive, headless machine/sandbox) | `npm run test:ui:serve`, then open `http://localhost:9323` (publish port 9323 from a sandbox) |

## E2E testing notes

- Tests start their own server on port 3100 with the `taskmanager_test` database (override
  with `TEST_DATABASE_URL`; the name must end in `_test`). The `tasks` table is emptied before
  every scenario, so tests run in one worker.
- `api.feature` runs only in the `api` project, without a browser: `e2e/run.sh --project=api`.
- Views render after a request, so assert with retrying matchers (`await expect(locator)…`).
- Step definitions are shared: `e2e/steps/taskadmin.steps.js` exports the extended `test`
  fixture and helpers (e.g. `seedTasks`); other step files import them and call
  `createBdd(test)`. Reuse existing step wording before adding new patterns.
- Step functions must declare one named parameter per `{string}`/`{int}` placeholder;
  playwright-bdd rejects rest parameters (`...args`).
- Routing runs on `hashchange`, which fires *after* a click returns. After clicking a link
  that changes view, wait for the new view before acting on its elements, or a locator may
  resolve to an element in the view being left (flaky timeouts, seen in Chromium on CI).
- Scope locators to their container (e.g. the new task dialog) so labels elsewhere on the
  page, like the calendar legend's "Status colours", cannot match.
- Fix "today" with `Given today is "YYYY-MM-DD"` (`page.clock.setFixedTime`, midday local)
  for anything date-dependent.
- A modal `<dialog>` does not hide the page from `getByRole`; check `:modal` instead.

## CI notes

- Nothing is deployed: GitHub Pages cannot run the server or the database.
- Download failure traces with `gh run download <run-id> -n test-results-<project>`.

## Running in a sandbox

- Start the server with `HOST=0.0.0.0` and ask the user to publish the port from the host
  (`sbx port publish <sandbox-name> 3000:3000`). There is no authentication.

## Conventions

- Keep changes small and focused; one logical change per commit.
- Add or change step definitions in `e2e/steps/` when a feature file changes; do not add
  other test frameworks or tooling unless asked.
- Do not commit secrets (`.env`, credentials, tokens, local settings files).
- Prefer clear, descriptive names over comments that explain unclear code.

## Git workflow

- Default branch: `main`.
- Create a feature branch for changes (`git checkout -b <short-description>`); avoid committing
  directly to `main` unless asked.
- Write commit messages in the imperative mood with a concise subject line (≤ 72 chars),
  followed by a blank line and an explanatory body when needed.
- Commit or push only when asked.
