# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Copilot, etc.) working in this repository.

## Project

**taskmanager**: a task management application. The project was started on 2026-12-11 and
contains no source code yet. Update this file as the stack, structure, and conventions are decided.

## Status

- [ ] Choose tech stack (language, framework, database)
- [ ] Scaffold project structure
- [ ] Set up build, test, and lint tooling
- [ ] Fill in the sections below

## Tech stack

_TBD. Record the language, framework, runtime versions, and key dependencies here._

## Project structure

_TBD. Describe top-level directories and what belongs in each._

## Commands

_TBD. Fill in once tooling exists._

| Task    | Command |
|---------|---------|
| Install | _TBD_   |
| Build   | _TBD_   |
| Run     | _TBD_   |
| Test    | _TBD_   |
| Lint    | _TBD_   |

## Conventions

- Keep changes small and focused; one logical change per commit.
- Add or update tests alongside code changes.
- Do not commit secrets (`.env`, credentials, tokens, local settings files).
- Prefer clear, descriptive names over comments that explain unclear code.

## Git workflow

- Default branch: `main`.
- Create a feature branch for changes (`git checkout -b <short-description>`); avoid committing
  directly to `main` unless asked.
- Write commit messages in the imperative mood with a concise subject line (≤ 72 chars),
  followed by a blank line and an explanatory body when needed.
- Commit or push only when asked.
