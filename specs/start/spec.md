# Technical Specification: Task Administration (static web)

| | |
|---|---|
| **Source requirements** | [`taskadmin.feature`](./taskadmin.feature) |
| **Date** | 2026-12-11 (updated 2026-12-18: new task form moved to a pop-up dialog) |
| **Status** | Draft |

## 1. Overview

A single-page static web application for managing tasks. Users can **create**, **view** and
**delete** tasks. Updating tasks is out of scope. Data is stored in the browser's
`localStorage`; there is no backend.

### Constraints

- **Plain HTML, CSS and JavaScript only.** No frameworks, libraries, build step or bundler
  in the app. A dev-only `package.json` exists solely for E2E test tooling.
- **Static files.** The app must work when `index.html` is opened directly from disk
  (`file://`) as well as from any static web server. For that reason, use classic `<script>`
  tags, not ES modules (`type="module"` is blocked on `file://` in most browsers).
- **Persistence in `localStorage`** only.
- **E2E tests** run the scenarios in `taskadmin.feature` directly with Playwright and
  playwright-bdd (see §9).
- **Target browsers:** current versions of Chrome, Edge, Firefox and Safari.

### Out of scope

- Editing or updating tasks
- User accounts, authentication, sync between devices
- Search, filtering, sorting controls, pagination
- Automated testing and CI

## 2. File structure

```
/
├── index.html          # Page shell, all views, script and style includes
├── css/
│   ├── styles.css      # All styles
│   └── fonts/          # Self-hosted Lexend Deca woff2 + OFL licence
├── js/
│   ├── storage.js      # localStorage access (load/save tasks)
│   ├── tasks.js        # Task model: create, validate, list, find, delete
│   └── app.js          # UI: routing, rendering, event handling
├── e2e/steps/          # playwright-bdd step definitions (dev only)
├── playwright.config.js
└── package.json        # dev-only E2E tooling, not used by the app
```

Scripts are loaded at the end of `<body>` in dependency order:

```html
<script src="js/storage.js"></script>
<script src="js/tasks.js"></script>
<script src="js/app.js"></script>
```

Each file wraps its code in an IIFE and exposes one global namespace object
(`TaskStorage`, `TaskService`) to avoid polluting `window`. `app.js` exposes nothing.

## 3. Data model

### Task

| Field         | Type     | Required | Rules |
|---------------|----------|----------|-------|
| `id`          | string   | yes      | Generated on create; unique; never shown to the user. |
| `title`       | string   | yes      | Trimmed; must not be empty. Max 100 characters. |
| `date`        | string   | yes      | `YYYY-MM-DD`; must be a real calendar date. |
| `description` | string   | no       | Trimmed; may be empty. Max 1000 characters. |
| `status`      | string   | yes      | One of `Pending`, `In Progress`, `Done`. Default `Pending`. |
| `createdAt`   | string   | yes      | ISO 8601 timestamp set on create (`new Date().toISOString()`). |

Example:

```json
{
  "id": "lq3k9x2a-7f3b",
  "title": "Write project plan",
  "date": "2026-12-15",
  "description": "Draft the plan for Q1 roadmap",
  "status": "Pending",
  "createdAt": "2026-12-11T10:30:00.000Z"
}
```

### ID generation

```js
Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)
```

`crypto.randomUUID()` is not used because it is only available in secure contexts and may be
missing on `file://` in some browsers.

### Status values

Defined once as a constant in `tasks.js`:

```js
const STATUSES = ['Pending', 'In Progress', 'Done'];
```

## 4. Storage (`js/storage.js`)

- **Key:** `taskadmin.tasks`
- **Value:** JSON array of task objects.

### API: `window.TaskStorage`

| Function | Returns | Behaviour |
|---|---|---|
| `load()` | `Task[]` | Reads and parses the key. Returns `[]` if the key is missing, the JSON is invalid, or the value is not an array. |
| `save(tasks)` | `boolean` | Serialises and writes the array. Returns `false` if writing throws (e.g. storage full or disabled), `true` otherwise. |

All `localStorage` access goes through this module. No other file touches `localStorage`.

## 5. Task service (`js/tasks.js`)

### API: `window.TaskService`

| Function | Returns | Behaviour |
|---|---|---|
| `STATUSES` | `string[]` | Allowed status values. |
| `validate(input)` | `string[]` | Returns a list of error messages; empty if valid. Does not save. |
| `create(input)` | `{ ok: true, task }` or `{ ok: false, errors }` | Validates, builds the task (id, trimmed fields, `createdAt`), appends it, saves. If saving fails, returns `{ ok: false, errors: ['Could not save the task'] }`. |
| `list()` | `Task[]` | All tasks sorted by `date` ascending, then `createdAt` ascending. |
| `get(id)` | `Task` or `null` | Finds a task by id. |
| `remove(id)` | `boolean` | Removes the task and saves. Returns `false` if not found or save fails. |

`input` is `{ title, date, description, status }` as raw strings from the form.

### Validation rules

Checked in this order; all errors are collected and returned together.

| Rule | Error message |
|---|---|
| `title.trim()` is empty | `Title is required` |
| `title.trim()` longer than 100 chars | `Title must be 100 characters or fewer` |
| `date` is empty | `Date is required` |
| `date` is not a valid `YYYY-MM-DD` calendar date | `Date is invalid` |
| `description.trim()` longer than 1000 chars | `Description must be 1000 characters or fewer` |
| `status` not in `STATUSES` | `Status is invalid` |

The messages `Title is required` and `Date is invalid` must match the feature file exactly.

Date validity check (rejects values such as `2026-13-45` or `2026-02-30`):

```js
function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
```

## 6. User interface (`index.html`, `js/app.js`)

### Layout

```
┌────────────────────────────────────────────┐
│ Header: "Task Manager"      [+ New task]   │
├────────────────────────────────────────────┤
│ Notification area (aria-live)              │
├────────────────────────────────────────────┤
│ Active view (one of: list / detail)        │
└────────────────────────────────────────────┘
  + New task pop-up (<dialog>), shown modally over the task list
```

The two views are `<section>` elements in `index.html`. Only the active one is visible;
the other has the `hidden` attribute. The create form is not a view: it lives in a
`<dialog id="new-task-dialog">` that is opened over the task list (see "New task pop-up").

### Routing

Hash-based, so it works on `file://` and needs no server configuration.

| Hash | View | Notes |
|---|---|---|
| `#/` or empty | Task list | Default view ("task list page"). |
| `#/new` | Task list + new task pop-up open | The list is rendered, then the pop-up opens over it. Closing the pop-up navigates to `#/`. |
| `#/task/<id>` | Task detail | If the id is not found, redirect to `#/` and show `Task not found`. |
| anything else | Task list | |

`app.js` listens to `hashchange` and `DOMContentLoaded`, parses `location.hash`, and calls
the render function for the view.

### View: Task list (`#/`)

- Table with columns **Title**, **Date**, **Status**, and an **Actions** column.
- Title is a link to `#/task/<id>`.
- Actions column has a **Delete** button.
- Rows come from `TaskService.list()` (sorted by date).
- When there are no tasks, hide the table and show the message **`No tasks yet`**.
- Status is shown as a badge with a class per status (`status--pending`,
  `status--in-progress`, `status--done`).

### New task pop-up (`#/new`)

The create form is shown in a native `<dialog id="new-task-dialog" aria-labelledby="new-heading">`
opened with `dialog.showModal()`. This gives a modal pop-up with a backdrop, focus trapping,
inert page content behind it, and Escape-to-close, with no library. The task list stays
rendered and visible behind the backdrop.

Opening:

- The header **+ New task** control stays a link to `#/new`, so the pop-up can be opened by
  URL and with the browser Back button.
- On route `#/new`: render the task list, reset the form (empty fields, status `Pending`, no
  errors, no `aria-invalid`), then call `showModal()` if the dialog is not already open, and
  move focus to the **Title** field.

Contents:

- Heading `<h2 id="new-heading">New task</h2>` (the list's `<h1>Tasks</h1>` stays the page
  heading).
- Error summary (`role="alert"`), then the form fields:

| Label       | Element | Attributes |
|-------------|---------|------------|
| Title       | `<input type="text">` | `name="title"`, `maxlength="100"` |
| Date        | `<input type="date">` | `name="date"` |
| Description | `<textarea>` | `name="description"`, `maxlength="1000"`, `rows="4"` |
| Status      | `<select>` | `name="status"`, options from `STATUSES`, default `Pending` |

- Buttons: **Create task** (submit) and **Cancel** (`type="button"`).

Behaviour:

1. The form has `novalidate` so the app's own validation messages are always used.
2. On submit, call `TaskService.create(formValues)`.
3. **On success:** close the pop-up, navigate to `#/`, show the notification
   **`Task created`**. The new task appears in the list.
4. **On failure:** keep the pop-up open, keep the entered values, show the errors in the
   error summary inside the pop-up (`role="alert"`), and mark invalid fields with
   `aria-invalid="true"`. No task is saved.
5. **Cancel**, the **Escape** key, or navigating away (e.g. Back button) closes the pop-up
   without saving. Closing goes through one handler on the dialog's `close` event, which
   navigates to `#/` if the hash is still `#/new`. Clicking the backdrop does **not** close
   the pop-up, to avoid losing typed input by accident.
6. Leaving `#/new` while the dialog is open (hash changes to anything else) calls
   `dialog.close()`.
7. After closing, focus returns to the list heading (`#list-heading`), per the navigation
   focus rule.

### View: Task detail (`#/task/<id>`)

- Shows all fields: **Title** (as the heading), **Date**, **Description**, **Status**.
- If the description is empty, show `No description`.
- Buttons: **Back to list** (link to `#/`) and **Delete**.

### Deleting a task

Available from the list row and from the detail view.

1. Clicking **Delete** opens a confirmation with the native `window.confirm`:
   `Delete task "<title>"? This cannot be undone.`
2. **Confirm:** call `TaskService.remove(id)`, navigate to `#/` (if not already there),
   re-render the list, show the notification **`Task deleted`**.
3. **Cancel:** do nothing; the task stays in the list.

### Notifications

- One `<div id="notification" role="status" aria-live="polite">` below the header.
- `notify(message, type)` sets the text and a class (`notification--success` or
  `notification--error`), then clears it after 3 seconds.
- Storage errors (save returned `false`) show `Could not save changes. Storage may be full
  or disabled.` as an error.

### Event handling

- Use **event delegation** on the list container for Delete buttons
  (`data-action="delete"`, `data-id="<id>"`), so handlers survive re-renders.
- Re-render a view fully from `TaskService` data each time it is shown; do not keep a
  separate in-memory copy in `app.js`.

## 7. Security

- **Never use `innerHTML` with task data.** Build elements with `document.createElement`
  and set user text with `textContent`, to prevent script injection through titles or
  descriptions.
- Task ids from the URL hash are only used to look up tasks, never inserted into the page.

## 8. Styling (`css/styles.css`)

The visual design follows the Figma file *Task management & to-do list app (Community)*
(`PzSyopggPrGaN785vSfzFy`, page "screen"). Only its visual language is used (type, colours,
shapes, spacing); its screens and features (avatars, task groups, progress rings, icons)
are not part of this app.

- **Font:** Lexend Deca (400 regular, 600 semibold), self-hosted as a variable `woff2` in
  `css/fonts/` with its SIL Open Font License, so the app needs no network and works on
  `file://`. Fallback: the system font stack. Base size 15px.
- **Type scale:** page headings 24px/600; dialog heading and app title 19px/600; body
  14–15px/400; labels, table headers and pills 11–12px/400.
- **Colours** (CSS custom properties at `:root`):

| Token | Value | Use |
|---|---|---|
| Primary | `#5f33e1` | Primary buttons, active nav chip, today, focus ring |
| Primary soft | `#ede8ff` | Secondary buttons, inactive nav chips |
| Text | `#24252c` | Body text, headings |
| Muted | `#6e6a7c` | Labels, dates, table headers |
| Background | `#f7f6fb` + soft pastel radial glows (purple, blue, yellow, green) | Page |
| Surface | `#ffffff` | Cards, fields, calendar days |
| Danger | `#c4302b` | Delete buttons, invalid fields |

- **Shapes:** cards and form fields 15px radius with shadow `0 4px 32px rgba(0,0,0,.04)`;
  buttons and nav chips 9px; pills 7px; pop-up 20px. Primary buttons have a purple shadow
  `0 6px 12px rgba(95,51,225,.3)`.
- **Status pills** (pastel background + coloured text; the calendar adds a left accent bar):

| Status | Background | Text | Accent | Text contrast |
|---|---|---|---|---|
| Pending | `#e3f2ff` | `#0062c4` | `#0087ff` | 5.2:1 |
| In Progress | `#ffe9e1` | `#a63d14` | `#ff7d53` | 5.5:1 |
| Done | `#ede8ff` | `#5f33e1` | `#5f33e1` | 5.8:1 |

  The design's pill text colours for "To-do" (`#0087ff`, 3.1:1) and "In Progress"
  (`#ff7d53`, 2.2:1) fail the 4.5:1 minimum, so darker shades of the same hues are used for
  text; the design colours are kept as accents.
- **Header:** sticky, translucent white with blur; List/Calendar as filter chips (soft purple,
  active chip solid purple).
- **Task list:** each row is a separate white rounded card (table with separated borders).
  Row Delete buttons are soft red pills (`#ffe4f2` background, `#a3231f` text); the detail
  view's Delete stays solid red.
- **Form fields** (in the pop-up): each field is a white card with a small muted label above
  a borderless input; the card gets a 2px purple border on focus and a red border when
  invalid. Pop-up buttons are full width, primary first.
- **Responsive:** below 600px, the list rows become stacked cards (labels shown before each
  value) and the calendar becomes an agenda (see `../calendar/spec.md`).
- Visible focus outline (`3px` primary) on all interactive elements.

### Accessibility

- Every form field has a `<label for>`.
- Delete buttons have an accessible name including the task title
  (`aria-label="Delete task <title>"`).
- When a view changes, move focus to that view's main heading (`tabindex="-1"`). When the
  new task pop-up opens, focus moves to its Title field instead; when it closes, focus
  returns to the list heading.
- The pop-up is a modal `<dialog>` labelled by its heading (`aria-labelledby="new-heading"`),
  so screen readers announce it as a dialog named "New task".
- Error summary uses `role="alert"`; notifications use `role="status"`.

## 9. Verification

### Automated E2E tests

`taskadmin.feature` is the test suite. playwright-bdd (`bddgen`) turns each scenario into a
Playwright test using the step definitions in `e2e/steps/`; Playwright serves the folder with
`python3 -m http.server 8000` and runs every scenario in Chromium, Firefox and WebKit.

```
npm install
npx playwright install --with-deps chromium firefox webkit
npm test            # or: npm run test:ui
```

Or from bash, without npm scripts (installs dev dependencies if missing; arguments go to
`playwright test`):

```
e2e/run.sh
e2e/run.sh --project=chromium -g "Delete a task"
```

- Each scenario runs in a fresh browser context, so `localStorage` starts empty.
- Preconditions ("the following tasks exist") are seeded through `TaskService.create` in the
  page, so seeded data passes the same validation as user input.
- The native date input blanks values that are not real dates, so the invalid-date step sets
  the value directly (switching the input to `type="text"` first), as in the manual check below.
- `window.confirm` is accepted or dismissed through Playwright's `dialog` event.

When a scenario is added or changed in a feature file, add or update its steps in `e2e/steps/`.

### Continuous integration and deployment

`.github/workflows/ci.yml` is the only pipeline. It runs on every push to `main`, every pull
request and on manual dispatch:

1. **E2E**: one job per browser (`npm ci`, install that browser,
   `npm test -- --project=<browser>`). With `CI` set, Playwright retries failed tests twice,
   rejects `test.only`, and always starts its own server. The HTML report is uploaded as an
   artifact, plus traces from `test-results/` when a job fails.
2. **Deploy** (pushes to `main` only, after every E2E job passes): copies `index.html`,
   `css/` and `js/` into a site folder and deploys it to GitHub Pages. Specs, tests and
   tooling are not published. If any E2E job fails, nothing is deployed.

GitHub Pages must be set to **Source: GitHub Actions** (not "Deploy from a branch"), otherwise
GitHub also runs its own `pages-build-deployment` workflow on every push, without tests.

### Scenario coverage

| Scenario | How it is met |
|---|---|
| Create a task with all fields | §6 New task pop-up, success path → pop-up closes, `Task created`, task appears in list |
| Create a task without a title | §5 validation → `Title is required` in the pop-up, pop-up stays open, nothing saved |
| Create a task with an invalid date | §5 `isValidDate` → `Date is invalid` in the pop-up, pop-up stays open, nothing saved. The date picker prevents most invalid input; verify by setting the value in DevTools (`document.querySelector('[name=date]').value`) or by testing in a browser without a date picker. |
| Open the new task pop-up | §6 New task pop-up, opening: modal dialog with the four fields, status `Pending`, list visible behind |
| Cancel creating a task | §6 New task pop-up, behaviour 5: Cancel closes without saving |
| Close the new task pop-up with the Escape key | §6 New task pop-up, behaviour 5: Escape closes without saving |
| The pop-up is empty when opened again | §6 New task pop-up, opening: form reset on every open |
| View the list of tasks | §6 Task list: title, date, status per row |
| View the details of a task | §6 Task detail: all four fields |
| View an empty task list | §6 Task list: `No tasks yet` |
| Delete a task | §6 Deleting: confirm → `Task deleted`, task gone |
| Cancel deleting a task | §6 Deleting: cancel → task still listed |

Not yet covered by scenarios, so check manually: tasks survive a page reload, and a title
such as `<img src=x onerror=alert(1)>` is shown as plain text.
