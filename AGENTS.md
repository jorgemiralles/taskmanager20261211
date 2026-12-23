# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Copilot, etc.) working in this repository.

## Project

**taskmanager**: a task management application that lets users keep track of the work they
need to do. The project was started on 2026-12-11 and is a static web app
(HTML, CSS and vanilla JavaScript) served by a Node.js/Express server (`server/`). The same
server exposes a task REST API (OpenAPI 3.1) backed by PostgreSQL, and the web app stores
all tasks through that API (no `localStorage`).

### Scope

In the web app, users can **create**, **view** and **delete** tasks; updating tasks in the
UI is out of scope for now. The REST API supports all four CRUD operations, including update.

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
- **REST API**: `GET/POST /api/tasks`, `GET/PUT/DELETE /api/tasks/{id}`, documented at
  `/api/openapi.json`, with the same validation messages as the web app.

### Specifications

Specs under `specs/` are the source of truth. Keep code and specs in sync, and update the
specs first when requirements change.

- `specs/start/taskadmin.feature`: behaviour (Gherkin) for creating, viewing and deleting tasks.
- `specs/start/spec.md`: technical specification. Read it before writing code; it defines
  the data model, module APIs, validation rules, routes and UI details.
- `specs/calendar/calendar.feature` and `specs/calendar/spec.md`: the calendar view (builds
  on the start spec).
- `specs/api/api.feature` and `specs/api/spec.md`: the REST API server (Node.js, Express,
  PostgreSQL) that also serves the web app.

A new feature gets its own folder, `specs/<feature-name>/`, holding `<feature-name>.feature`
and `spec.md`; a change to an existing feature edits that feature's files in place.

### New feature workflow

Use the project skill `.claude/skills/new-feature-workflow` (`/new-feature-workflow`) for
every new feature or behaviour change: worktree → review existing stories → add or update the
`.feature` file → write `spec.md` → **user reviews and approves the specs** → build → run →
add step definitions and run the E2E suite. Never write app code before the specs are
approved.

## Tech stack

- **Plain HTML, CSS and JavaScript (ES2020+).** No frameworks, libraries, build step or
  bundler in the app. Do not add runtime dependencies.
- **Dev-only tooling:** the root `package.json` exists only for E2E tests (Playwright,
  playwright-bdd, `pg` for resetting the test database). Nothing in `index.html`, `js/` or
  `css/` may depend on it.
- **Persistence:** PostgreSQL through the REST API. The browser code calls the API with
  `fetch` (relative URLs, `api/tasks`) and stores nothing locally. The app must be served by
  the Node server; `file://` and static-only hosting are not supported.
- **Server (`server/`):** Node.js 24, Express 5 and `pg`, CommonJS, no build step, with its own
  `package.json`. Those are its only runtime dependencies: no ORM or validation/OpenAPI
  middleware. It serves `/api` plus only `index.html`, `css/` and `js/` as static files.
  PostgreSQL 17 runs locally from `server/compose.yaml`. Keep `server/openapi.json` in sync
  with the routes.
- **Classic `<script>` tags, not ES modules.** Each script is an IIFE that exposes at most
  one global namespace.
- **Target browsers:** current Chrome, Edge, Firefox and Safari.
- **E2E tests:** every `specs/**/*.feature` file runs directly as Playwright tests via
  playwright-bdd; step definitions live in `e2e/steps/` (see `spec.md` §9). GitHub Actions
  runs them in Chromium, Firefox and WebKit on every push to `main` and every pull request;
  keep them green.
- **Deployment:** none for now. The GitHub Pages deploy was removed because Pages cannot run
  the server; choosing a host is still open. The server serves only `index.html`, `css/` and
  `js/` as static files, so new top-level app files or folders must be added to the static
  routes in `server/src/app.js`.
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
| `js/tasks.js`       | `window.TaskService`: REST API client; `STATUSES` and async `create`, `list`, `listInMonth`, `get`, `remove` |
| `js/calendar.js`    | `window.TaskCalendar`: pure month/date helpers for the calendar (no DOM) |
| `js/app.js`         | UI: hash routing, rendering, event handling (exposes no globals) |
| `specs/`            | Gherkin feature files and technical specs                      |
| `server/`           | Express server: `src/` (app, routes, validation, repository), `openapi.json`, `schema.sql`, `compose.yaml` |
| `e2e/steps/`        | playwright-bdd step definitions for the feature files           |
| `e2e/run.sh`        | Bash runner: generate tests and run Playwright (args passed through) |
| `.github/workflows/ci.yml` | CI: E2E tests (browsers + API, each with a PostgreSQL service) on pushes and pull requests |
| `playwright.config.js` | Playwright config: feature paths, local server, browsers     |
| `package.json`      | Dev-only dependencies and scripts for E2E tests (server deps live in `server/package.json`) |

Scripts load at the end of `<body>` in this order: `tasks.js`, `calendar.js`, `app.js`.

## Key technical rules

- **Storage:** table `tasks` in PostgreSQL, accessed only by `server/src/repository.js` with
  parameterised SQL. `TaskService` functions never reject: failures resolve to
  `{ ok: false, errors }` (e.g. `Could not reach the server`) and the UI shows them.
- **Validation** happens on the server only (`server/src/validation.js`), with the messages
  below; the API returns `{ errors: [{ field, message }] }`.
- **Task shape:** `{ id, title, date, description, status, createdAt, updatedAt }`.
  - `id`: UUID generated by PostgreSQL.
  - `title`: required, trimmed, max 100 chars.
  - `date`: required, `YYYY-MM-DD`, must be a real calendar date.
  - `description`: optional, trimmed, max 1000 chars.
  - `status`: one of `Pending`, `In Progress`, `Done`; default `Pending`.
  - `createdAt`, `updatedAt`: ISO 8601 timestamps set by the server.
- **Error messages** must match the feature file exactly: `Title is required`,
  `Date is invalid`. Other messages are listed in `specs/api/spec.md` §5 and §6.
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

No build step. Install dev tooling once for tests: `npm install` and
`npx playwright install --with-deps chromium firefox webkit`.

| Task  | Command |
|-------|---------|
| Run   | `cd server && npm install && npm run db:up && npm start` → `http://localhost:8000` (app), `/api/tasks`, `/api/openapi.json` |
| Reset data | `docker compose -f server/compose.yaml exec db psql -U taskmanager -c 'TRUNCATE tasks'` |
| Test  | `npm test` (generates tests from `.feature` files, then runs them in all browsers) |
| Test (bash) | `e2e/run.sh [playwright args]`, e.g. `e2e/run.sh --project=chromium -g "Delete a task"` or `--project=api`; installs deps and starts the database if needed |
| Test (interactive) | `npm run test:ui` |
| Test (interactive, headless machine/sandbox) | `npm run test:ui:serve`, then open `http://localhost:9323` (publish port 9323 from a sandbox) |

## E2E testing notes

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
- Tests need PostgreSQL. An auto fixture empties the `tasks` table before every test, so
  tests run one at a time (`workers: 1`). Seed data with the API, not through the page.
- Simulate a server outage with `page.route('**/api/**', r => r.abort())`.

## CI notes

- Download failure traces with `gh run download <run-id> -n test-results-<browser>`.

## Running in a sandbox

- The server binds `0.0.0.0` by default; start the database with Docker (`npm run db:up` in
  `server/`) and ask the user to publish the port from the host
  (`sbx port publish <sandbox-name> 8000:8000`).

## Conventions

- Keep changes small and focused; one logical change per commit.
- Add or change step definitions in `e2e/steps/` when a feature file changes; do not add
  other test frameworks or tooling unless asked.
- Do not commit secrets (`.env`, credentials, tokens, local settings files).
- Prefer clear, descriptive names over comments that explain unclear code.

## Git workflow

- Default branch: `main`.
- Work on each feature in its own git worktree and branch, keeping the main checkout on `main`:
  `git fetch origin && git worktree add -b <short-description> .claude/worktrees/<short-description> origin/main`
  (`.claude/worktrees/` is git-ignored). Avoid committing directly to `main` unless asked.
- In a worktree, never check out `main` (it is checked out in the main folder, and git refuses
  to check out one branch in two worktrees). Work on the worktree's own branch and bring in new
  changes from `origin/main`: `git fetch origin && git merge origin/main`. Never rebase.
- Worktrees share the PostgreSQL container and port 8000: run the server or E2E tests from one
  worktree at a time (Playwright reuses a server already on port 8000 locally).
- Remove a worktree once its branch is merged: `git worktree remove .claude/worktrees/<name>`.
- Write commit messages in the imperative mood with a concise subject line (≤ 72 chars),
  followed by a blank line and an explanatory body when needed.
- Commit or push only when asked.
