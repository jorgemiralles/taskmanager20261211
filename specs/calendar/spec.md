# Technical Specification: Task Calendar

| | |
|---|---|
| **Source requirements** | [`calendar.feature`](./calendar.feature) |
| **Builds on** | [`../start/spec.md`](../start/spec.md) (data model, storage, task service, UI conventions) |
| **Date** | 2026-12-18 |
| **Status** | Approved (2026-12-18); updated 2026-12-21 for the REST API (async `listInMonth`) |

## 1. Overview

A new **Calendar** view shows one month as a grid of days. Each task appears on the day of
its `date`, colour coded by `status`. The user can move to the previous or next month, jump
back to the current month, and open a task from the calendar. The existing list, detail and
new task pop-up behave as before.

All constraints from `start/spec.md` §1 still apply: plain HTML/CSS/JS, classic scripts, one
IIFE per file exposing at most one global, tasks loaded through `TaskService` (REST API), no
dependencies.

### In scope

- Month grid view at `#/calendar` and `#/calendar/YYYY-MM`
- Previous month / Next month / Today navigation
- Tasks shown on their day, colour coded by status, with a legend
- Opening a task from the calendar
- Header navigation between **List** and **Calendar**

### Out of scope

- Week or day views, a date picker for jumping to a month
- Creating a task from a day (a per-day "+ New task" button is planned for later), or drag and drop to change a task's date
- Showing tasks of the neighbouring months in the leading/trailing days of the grid
- Localised month/day names (English only) or a configurable first day of the week
  (weeks always start on Sunday)

## 2. File structure changes

```
js/
├── tasks.js
├── calendar.js   # NEW: window.TaskCalendar, pure month/date helpers (no DOM)
└── app.js        # calendar view rendering, routing, header nav
```

Script order at the end of `<body>`: `tasks.js`, `calendar.js`, `app.js`.

The CI "Assemble site" step already copies the whole `js/` folder, so no workflow change is
needed.

## 3. Data model

No changes. Tasks keep the shape from `start/spec.md` §3 and are stored by the server
(see `start/spec.md` §4).

A **month key** is a string `YYYY-MM` (e.g. `2026-12`), month `01`–`12`, year `1000`–`9999`.

## 4. Storage

No changes.

## 5. Task service (`js/tasks.js`)

One new function on `window.TaskService`:

| Function | Returns | Behaviour |
|---|---|---|
| `listInMonth(monthKey)` | `Promise<{ ok, tasks } \| { ok: false, errors }>` | Tasks whose `date` starts with `monthKey + '-'`, in the same order as `list()` (date, then `createdAt`). Resolves to `{ ok: true, tasks: [] }` for an invalid month key. See `start/spec.md` §5 for errors. |

## 6. Calendar helpers (`js/calendar.js`)

`window.TaskCalendar`: pure functions, no DOM and no `localStorage`. Dates are handled as
`YYYY-MM-DD` / `YYYY-MM` strings and computed with `Date.UTC`, so time zones and daylight
saving never shift a day.

| Function | Returns | Behaviour |
|---|---|---|
| `WEEKDAYS` | `{ short, long }[]` | Week day names, Sunday first (see below). |
| `isValidMonth(key)` | `boolean` | `true` for `YYYY-MM` with month `01`–`12`. |
| `currentMonth(now?)` | `string` | Month key of `now` (default `new Date()`) in **local** time. |
| `today(now?)` | `string` | `YYYY-MM-DD` of `now` in local time. |
| `addMonths(key, n)` | `string` | Month key `n` months later (negative goes back), across year boundaries. |
| `monthLabel(key)` | `string` | e.g. `December 2026` (English month names from a fixed array). |
| `buildMonth(key)` | `Week[]` | Weeks of the grid, each an array of 7 days `{ date: 'YYYY-MM-DD', day: Number, weekday: { short, long }, inMonth: boolean }`. Weeks start on **Sunday**. The first week contains the 1st, the last week contains the last day; days of the neighbouring months fill the gaps (`inMonth: false`). A month spans 4–6 weeks. |

Week day names (headers), fixed: `Sun`, `Mon`, `Tue`, `Wed`, `Thu`, `Fri`, `Sat`
(full names `Sunday`…`Saturday` for screen readers via `<abbr title>`).

## 7. User interface (`index.html`, `js/app.js`, `css/styles.css`)

### Header navigation

The header gets a `<nav aria-label="Views">` with two links, between the app title and
**+ New task**:

| Link | Href | Current when |
|---|---|---|
| **List** | `#/` | list view (`#/`, unknown routes) |
| **Calendar** | `#/calendar` | calendar view (`#/calendar…`) |

The link of the active view has `aria-current="page"` and a highlighted style. Neither link
is current on the detail view.

### Routing (additions)

| Hash | View | Notes |
|---|---|---|
| `#/calendar` | Calendar, current month | |
| `#/calendar/YYYY-MM` | Calendar, that month | An invalid month key (e.g. `2027-13`, `abc`) shows the current month and replaces the hash with `#/calendar` (no notification). |

Other routes are unchanged. `#/new` still opens the pop-up over the **list**; after creating
or deleting a task the app still returns to the list.

### View: Calendar

`<section id="view-calendar" class="view" aria-labelledby="calendar-heading" hidden>`

```
┌──────────────────────────────────────────────────────┐
│ December 2026      [Previous month] [Today] [Next month] │
│ Legend: ● Pending  ● In Progress  ● Done              │
├──────┬──────┬──────┬──────┬──────┬──────┬──────┤
│ Sun  │ Mon  │ Tue  │ Wed  │ Thu  │ Fri  │ Sat  │
├──────┼──────┼──────┼──────┼──────┼──────┼──────┤
│ 29   │ 30   │ 1    │ ...                        │
│      │ ▌Task│      │                            │
└──────┴──────┴──────┴────────────────────────────┘
(No tasks this month)   ← only when the month has no tasks
```

- **Heading:** `<h1 id="calendar-heading" tabindex="-1">` with `monthLabel(key)`, e.g.
  `December 2026`.
- **Navigation** (links, so each month has an address and Back works):
  - **Previous month** → `#/calendar/<addMonths(key, -1)>`
  - **Today** → `#/calendar` (current month)
  - **Next month** → `#/calendar/<addMonths(key, 1)>`
- **Legend:** a list with one item per status in `TaskService.STATUSES`, each a colour swatch
  plus the status name.
- **Grid:** a `<table class="calendar">` with a `<caption class="visually-hidden">` equal to
  the month label, a header row of week day names, and one row per week from `buildMonth`.
  Each day is a `<td data-date="YYYY-MM-DD">` containing:
  - the day number (`<span class="calendar__day">`);
  - for `inMonth` days, a `<ul class="calendar__tasks">` with one `<li>` per task of that day
    from `TaskService.listInMonth(key)`, in list order.
- **Task item:** `<li class="calendar__task status--<status>">` containing a link
  `<a href="#/task/<id>">` whose text is the task title, followed by
  `<span class="visually-hidden">, <status></span>`. The status is therefore available as
  text, not only as colour. Long titles are truncated with an ellipsis; the link has
  `title="<title> (<status>)"` for a tooltip.
- **Days outside the month** (`inMonth: false`): day number shown muted, no tasks, class
  `calendar__cell--outside`.
- **Today:** the cell whose date equals `TaskCalendar.today()` gets class
  `calendar__cell--today` (highlighted day number) and `aria-current="date"`.
- **Loading failed:** the grid still shows (without tasks), with the message
  `Could not load tasks` below it instead of the empty-month message, and the error
  notification is shown.
- **Empty month:** when `listInMonth(key)` is empty, show `<p class="empty">No tasks this
  month</p>` below the grid (the grid still shows).
- Re-render from `TaskService` every time the view is shown (no cached copy).

### Status colours

Use the status pill colours from `start/spec.md` §8: Pending blue, In Progress orange, Done
purple. A task item has the status background colour, its text colour, and a 3px left
accent bar in the status accent colour. Text contrast at least 4.5:1. Today's cell has a
purple ring and its day number is white on purple.

### Focus and accessibility

- Opening the calendar from another view moves focus to the month heading (existing rule).
- Moving between months **within** the calendar (Previous/Next/Today) keeps focus on the
  clicked link, so it can be pressed repeatedly. The heading has `aria-live="polite"` so the
  new month is announced.
- Week day headers use `<th scope="col"><abbr title="Sunday">Sun</abbr></th>`.

### Small screens (below 600px)

The grid becomes an agenda: table, rows and cells display as blocks; the week day header row
and days without tasks (and outside days) are hidden; each remaining day shows its week day
and day number (from `data-date`, rendered by `app.js` as a visually distinct label, e.g.
`Fri 18`) followed by its tasks. Navigation buttons wrap.

## 8. Security

- Task titles and statuses are set with `textContent` only; no `innerHTML` with task data.
- The month key from the URL is validated by `isValidMonth` before use and is never inserted
  into the page; only `monthLabel` output is shown.

## 9. Verification

### Automated E2E tests

`calendar.feature` runs with the existing Playwright + playwright-bdd setup (all
`specs/**/*.feature` files). New steps go in `e2e/steps/calendar.steps.js`, which reuses the
`test` fixture and shared steps (`I am on the task list page`, `the following tasks exist:`,
`I click {string}`, `I open the task {string}`, `I should see the title/status/message`).

- `Given today is "<date>"` fixes the browser clock with Playwright's `page.clock`
  (`setFixedTime`) before the page renders, so "current month" and "today" are
  deterministic.
- `Given a task titled "<title>" with status "<status>" exists on "<date>"` seeds through
  `TaskService.create`, like the other seeding steps.
- `When I go to the calendar for "<YYYY-MM>"` navigates to `#/calendar/<YYYY-MM>`.

### Scenario coverage

| Scenario | How it is met |
|---|---|
| Open the calendar on the current month | §7 Header navigation → `#/calendar`; heading `monthLabel(currentMonth())`; today cell `aria-current="date"` |
| Open a month by its address | §7 Routing `#/calendar/YYYY-MM` |
| An invalid month address shows the current month | §7 Routing: invalid key → current month, hash replaced |
| Show tasks on their dates | §5 `listInMonth`, §7 Grid: tasks in the cell of their date |
| Colour code tasks by status | §7 Task item class `status--<status>` + visually hidden status text; §7 Status colours |
| Show a legend of the status colours | §7 Legend |
| Tasks from other months are not shown | §5 `listInMonth`, §7 outside days show no tasks; empty month message |
| Open a task from the calendar | §7 Task item link `#/task/<id>` → existing detail view |
| Go to the next month | §7 Navigation, §6 `addMonths(key, 1)` |
| Go to the previous month | §7 Navigation, §6 `addMonths(key, -1)` |
| Go across a year boundary | §6 `addMonths` across years |
| Return to the current month | §7 Navigation: Today → `#/calendar` |
| Switch back to the task list | §7 Header navigation: List → `#/` |

Check manually: the agenda layout below 600px, keyboard focus staying on Previous/Next when
changing months, and a month that needs 6 weeks (e.g. `2026-08`, which starts on a Saturday).
