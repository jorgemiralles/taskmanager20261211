# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Copilot, etc.) working in this repository.

## Project

**taskmanager**: a task management application that lets users keep track of the work they
need to do. The project was started on 2026-12-11 and is a static web app
(HTML, CSS and vanilla JavaScript) that stores tasks in the browser's `localStorage`.

### Scope

Users can **create**, **view** and **delete** tasks. Updating tasks is out of scope for now.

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
- `specs/calendar/calendar.feature` and `specs/calendar/spec.md`: the calendar view (builds
  on the start spec).
- `specs/start/spec.md`: technical specification. Read it before writing code; it defines
  the data model, module APIs, validation rules, routes and UI details.

## Tech stack

- **Plain HTML, CSS and JavaScript (ES2020+).** No frameworks, libraries, build step or
  bundler in the app. Do not add runtime dependencies.
- **Dev-only tooling:** `package.json` exists only for E2E tests (Playwright +
  playwright-bdd). Nothing in `index.html`, `js/` or `css/` may depend on it.
- **Persistence:** browser `localStorage` only. No backend.
- **Classic `<script>` tags, not ES modules**, so the app works when `index.html` is opened
  from `file://`. Each script is an IIFE that exposes at most one global namespace.
- **Target browsers:** current Chrome, Edge, Firefox and Safari.
- **E2E tests:** every `specs/**/*.feature` file runs directly as Playwright tests via
  playwright-bdd; step definitions live in `e2e/steps/` (see `spec.md` §9). GitHub Actions
  runs them in Chromium, Firefox and WebKit on every push to `main` and every pull request;
  keep them green.
- **Deployment:** GitHub Pages (source: GitHub Actions). The `CI` workflow deploys `main`
  only after all E2E jobs pass, publishing just `index.html`, `css/` and `js/`. New app
  files or folders must be added to the workflow's "Assemble site" step.

## Project structure

| Path                | Contents                                                        |
|---------------------|-----------------------------------------------------------------|
| `index.html`        | Page shell: views (list, calendar, detail), new task pop-up, script tags |
| `css/styles.css`    | All styles                                                      |
| `js/storage.js`     | `window.TaskStorage`: `load()` / `save(tasks)`; the only file that touches `localStorage` |
| `js/tasks.js`       | `window.TaskService`: `STATUSES`, `validate`, `create`, `list`, `listInMonth`, `get`, `remove` |
| `js/calendar.js`    | `window.TaskCalendar`: pure month/date helpers for the calendar (no DOM) |
| `js/app.js`         | UI: hash routing, rendering, event handling (exposes no globals) |
| `specs/`            | Gherkin feature files and technical specs                      |
| `e2e/steps/`        | playwright-bdd step definitions for the feature files           |
| `e2e/run.sh`        | Bash runner: generate tests and run Playwright (args passed through) |
| `.github/workflows/ci.yml` | CI: E2E tests on pushes and pull requests; deploys `main` to GitHub Pages if they pass |
| `playwright.config.js` | Playwright config: feature paths, local server, browsers     |
| `package.json`      | Dev-only dependencies and scripts for E2E tests                 |

Scripts load at the end of `<body>` in this order: `storage.js`, `tasks.js`, `calendar.js`, `app.js`.

## Key technical rules

- **Storage key:** `taskadmin.tasks`, holding a JSON array of tasks. `load()` returns `[]`
  for a missing or corrupt value; `save()` returns `false` on failure and the UI shows an error.
- **Task shape:** `{ id, title, date, description, status, createdAt }`.
  - `id`: `Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)`
    (not `crypto.randomUUID()`, which may be missing on `file://`).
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
  notifications, focus moves to the view heading on navigation.

## Commands

No build step. Install dev tooling once for tests: `npm install` and
`npx playwright install --with-deps chromium firefox webkit`.

| Task  | Command |
|-------|---------|
| Run   | Open `index.html` in a browser, or serve the folder: `python3 -m http.server 8000` |
| Reset data | DevTools → Application → Local Storage → delete `taskadmin.tasks` |
| Test  | `npm test` (generates tests from `.feature` files, then runs them in all browsers) |
| Test (bash) | `e2e/run.sh [playwright args]`, e.g. `e2e/run.sh --project=chromium -g "Delete a task"`; installs dev deps if missing |
| Test (interactive) | `npm run test:ui` |
| Test (interactive, headless machine/sandbox) | `npm run test:ui:serve`, then open `http://localhost:9323` (publish port 9323 from a sandbox) |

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
