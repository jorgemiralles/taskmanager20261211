#!/usr/bin/env bash
# Run the E2E tests: generate Playwright tests from specs/**/*.feature, then run them.
# Any arguments are passed to `playwright test`, for example:
#   e2e/run.sh                         # all scenarios, all browsers
#   e2e/run.sh --project=chromium      # one browser
#   e2e/run.sh --project=api           # only the REST API scenarios
#   e2e/run.sh -g "Delete a task"      # one scenario
#   e2e/run.sh --headed                # watch the browser (needs a display)
#   e2e/run.sh --ui --ui-host=0.0.0.0 --ui-port=9323   # UI mode over HTTP
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [ ! -d node_modules/playwright-bdd ] || [ ! -d node_modules/@playwright/test ] || [ ! -d node_modules/pg ]; then
  echo "Installing dev dependencies..."
  # --no-bin-links: symlinks are not allowed on some mounted folders (e.g. sandboxes).
  npm install --no-bin-links
fi

if [ ! -d server/node_modules/express ] || [ ! -d server/node_modules/pg ]; then
  echo "Installing server dependencies..."
  npm install --no-bin-links --prefix server
fi

# The tests need PostgreSQL. Without DATABASE_URL, start the local one from server/compose.yaml.
if [ -z "${DATABASE_URL:-}" ]; then
  echo "Starting PostgreSQL (server/compose.yaml)..."
  docker compose -f server/compose.yaml up -d --wait
fi

node node_modules/playwright-bdd/dist/cli/index.js
exec node node_modules/@playwright/test/cli.js test "$@"
