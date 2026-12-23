---
name: new-feature-workflow
description: Spec-first workflow for adding or changing a feature in the taskmanager app. Use when the user asks to create a new feature or change an existing behaviour: create a git worktree, update or add a Gherkin user story in specs/, write the technical spec, get the user's review, then build, run and add E2E tests.
---

# New feature workflow

Specs under `specs/` are the source of truth (see `AGENTS.md`). Follow these steps in order.
Do not skip the review gate in step 5.

## 1. Create a worktree

Each feature gets its own git worktree, so the main checkout stays on `main` and several
features can be in progress at once without switching branches.

- Pick a kebab-case feature name, e.g. `edit-task`, `filter-by-status`. It names both the
  branch and the worktree folder.
- From the main checkout, update `main` without checking it out:
  `git fetch origin main` (skip if there is no `origin`).
- Create the worktree and its branch from `main`:
  `git worktree add -b <feature-name> .claude/worktrees/<feature-name> origin/main`
  (use `main` instead of `origin/main` when there is no remote). `.claude/worktrees/` is
  git-ignored. If the branch or folder already exists, ask the user whether to reuse it.
- Do every later step **inside the worktree** (`cd .claude/worktrees/<feature-name>`, or the
  `EnterWorktree` tool when available). Never edit files of the feature in the main checkout.
- In the worktree, never check out `main`: stay on the feature branch. To bring in new
  changes, run `git fetch origin && git merge origin/main`. Never rebase.
- Dependencies are per worktree: run `npm install --no-bin-links` and
  `npm install --no-bin-links --prefix server` there (`e2e/run.sh` does this automatically).
- All worktrees share one PostgreSQL container (`server/compose.yaml`, port 5432) and port
  8000. Run the server or E2E tests from **one worktree at a time**: the tests empty the
  `tasks` table, and Playwright reuses any server already on port 8000 locally, so a server
  started from another worktree would be tested instead of this one. Stop other servers first.

## 2. Review existing user stories

- List and read every `specs/**/*.feature` file, and the matching `spec.md` files.
- Note which feature(s) the request touches, existing scenarios, step wording already in use
  (reuse it so existing step definitions in `e2e/steps/` still match), and anything in
  `AGENTS.md` "Scope" the request changes (e.g. "Updating tasks is out of scope").

## 3. Modify an existing story or write a new one

Decide and tell the user which one you chose and why:

- **Extends an existing feature** (new scenario, changed behaviour of create/view/delete, etc.):
  edit the existing `.feature` file in place.
- **Entirely new feature**: create `specs/<feature-name>/<feature-name>.feature`.

Gherkin rules:
- One `Feature:` with a user-story header (`As a … I want … So that …`).
- Use `Background:` for shared preconditions; one behaviour per `Scenario:`; use
  `Scenario Outline` + `Examples` for data variations.
- Quote exact UI text (messages, button labels) so it can be asserted, and keep wording
  consistent with existing steps (e.g. `the following tasks exist:`).
- Cover the happy path, validation errors, empty states and cancellation.

## 4. Write the technical specification

From the user story, write `specs/<feature-name>/spec.md` (for changes to an existing
feature, update that feature's `spec.md` instead). Use `specs/start/spec.md` as the template
for structure and level of detail. Cover:

- Summary and scope (in / out)
- Data model changes (task shape, `tasks` table in `server/schema.sql`, migration of existing data)
- API changes (endpoints, `server/openapi.json`) and module changes (`TaskService`, `app.js`)
  with signatures and return values
- Validation rules and exact error / UI messages
- Routes and UI (views, fields, labels, buttons, focus, accessibility)
- Security (no `innerHTML` with task data)
- Verification: a scenario-coverage table mapping each scenario to the spec section that meets it

Respect the tech rules in `AGENTS.md`: plain HTML/CSS/JS, classic scripts, IIFEs, one global
per script, no browser dependencies, persistence only through the REST API; the server uses
only Express and `pg`.

If the feature changes project scope or structure, also update `AGENTS.md` accordingly.

## 5. Ask the user to review — STOP HERE

Present a short summary: branch name and worktree path, `.feature` file(s) added/changed (list the scenarios),
and the `spec.md` path with key decisions and open questions. Ask the user to review both
files and **wait for explicit approval** before writing any app code. Apply requested changes
and ask again until approved.

## 6. Build

- Implement exactly what the approved spec says, in `index.html`, `css/styles.css`, `js/`
  and `server/`.
- Keep `server/src/repository.js` the only file with SQL; keep `server/openapi.json` in sync
  with the routes; keep the script load order listed in `AGENTS.md`.
- If you add top-level app files or folders, add them to the static routes in
  `server/src/app.js`.
- If you find the spec is wrong or incomplete, update the spec first and tell the user.

## 7. Run

- Start the database and server: `cd server && npm run db:up && npm start` (port 8000, bound
  to `0.0.0.0`; in a sandbox ask the user to publish the port if they want to look at it).
- Walk through each scenario of the story manually (e.g. with Playwright or curl + page
  checks) and confirm the behaviour, including that existing features still work.

## 8. Create tests from the user story

- Playwright picks up all `specs/**/*.feature` files automatically (`playwright.config.js`).
- Add step definitions for any new step wording in `e2e/steps/` (a new
  `e2e/steps/<feature-name>.steps.js` for a new feature, or extend `taskadmin.steps.js`).
  Reuse existing steps where wording matches; avoid duplicate step patterns across files.
- Run the suite: `e2e/run.sh` (or `npm test`). For quick iteration:
  `e2e/run.sh --project=chromium -g "<scenario name>"`. All browsers must pass.
- Report results faithfully (show failing output if any).

## Finish

Summarise what changed, the test results and the worktree path. Commit or push only if the
user asks (imperative commit subject ≤ 72 chars, one logical change per commit), from inside
the worktree.

Once the branch is merged (or abandoned) and the user agrees, clean up from the main checkout:
`git worktree remove .claude/worktrees/<feature-name>` then `git branch -d <feature-name>`.
Never remove a worktree with uncommitted changes without asking.
