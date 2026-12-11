# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Copilot, etc.) working in this repository.

## Project

**taskmanager**: a task management application that lets users keep track of the work they
need to do. The project was started on 2026-12-11 and is a static web app
(HTML, CSS and vanilla JavaScript) that stores tasks in the browser's `localStorage`. No source
code has been written yet.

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

### Specifications

Specs under `specs/` are the source of truth. Keep code and specs in sync, and update the
specs first when requirements change.

- `specs/start/taskadmin.feature`: behaviour (Gherkin) for creating, viewing and deleting tasks.
- `specs/start/spec.md`: technical specification. Read it before writing code; it defines
  the data model, module APIs, validation rules, routes and UI details.

## Status

- [x] Write initial Gherkin spec (`specs/start/taskadmin.feature`)
- [x] Choose tech stack and write technical spec (`specs/start/spec.md`)
- [ ] Implement the app

## Tech stack

- **Plain HTML, CSS and JavaScript (ES2020+).** No frameworks, libraries, build step,
  bundler or package manager. Do not add dependencies.
- **Persistence:** browser `localStorage` only. No backend.
- **Classic `<script>` tags, not ES modules**, so the app works when `index.html` is opened
  from `file://`. Each script is an IIFE that exposes at most one global namespace.
- **Target browsers:** current Chrome, Edge, Firefox and Safari.
- **No automated tests.** Verify manually against the scenarios in
  `specs/start/taskadmin.feature` (checklist in `spec.md` §9).

## Project structure

| Path                | Contents                                                        |
|---------------------|-----------------------------------------------------------------|
| `index.html`        | Page shell with all views (list, new, detail) and script tags   |
| `css/styles.css`    | All styles                                                      |
| `js/storage.js`     | `window.TaskStorage`: `load()` / `save(tasks)`; the only file that touches `localStorage` |
| `js/tasks.js`       | `window.TaskService`: `STATUSES`, `validate`, `create`, `list`, `get`, `remove` |
| `js/app.js`         | UI: hash routing, rendering, event handling (exposes no globals) |
| `specs/`            | Gherkin feature files and technical specs                      |

Scripts load at the end of `<body>` in this order: `storage.js`, `tasks.js`, `app.js`.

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
- **Routes** (hash-based): `#/` list, `#/new` create form, `#/task/<id>` detail. Unknown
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

No install or build step.

| Task  | Command |
|-------|---------|
| Run   | Open `index.html` in a browser, or serve the folder: `python3 -m http.server 8000` |
| Reset data | DevTools → Application → Local Storage → delete `taskadmin.tasks` |
| Test  | None (manual verification only) |

## Conventions

- Keep changes small and focused; one logical change per commit.
- Do not add tests, test frameworks or tooling unless asked.
- Do not commit secrets (`.env`, credentials, tokens, local settings files).
- Prefer clear, descriptive names over comments that explain unclear code.

## Git workflow

- Default branch: `main`.
- Create a feature branch for changes (`git checkout -b <short-description>`); avoid committing
  directly to `main` unless asked.
- Write commit messages in the imperative mood with a concise subject line (≤ 72 chars),
  followed by a blank line and an explanatory body when needed.
- Commit or push only when asked.
