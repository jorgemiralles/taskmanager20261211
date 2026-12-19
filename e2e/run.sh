#!/usr/bin/env bash
# Run the E2E tests: generate Playwright tests from specs/**/*.feature, then run them.
# Any arguments are passed to `playwright test`, for example:
#   e2e/run.sh                         # all scenarios, all browsers
#   e2e/run.sh --project=chromium      # one browser
#   e2e/run.sh -g "Delete a task"      # one scenario
#   e2e/run.sh --headed                # watch the browser (needs a display)
#   e2e/run.sh --ui --ui-host=0.0.0.0 --ui-port=9323   # UI mode over HTTP
# Needs PostgreSQL: docker compose -f server/docker-compose.yml up -d --wait
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [ ! -d node_modules/playwright-bdd ] || [ ! -d node_modules/@playwright/test ] || [ ! -d node_modules/pg ] ||
  [ ! -d node_modules/@seriousme/openapi-schema-validator ]; then
  echo "Installing dev dependencies..."
  # --no-bin-links: symlinks are not allowed on some mounted folders (e.g. sandboxes).
  npm install --no-bin-links
fi
if [ ! -d server/node_modules/express ] || [ ! -d server/node_modules/pg ] ||
  [ ! -d server/node_modules/swagger-ui-dist ]; then
  echo "Installing server dependencies..."
  npm install --prefix server --no-bin-links
fi

node node_modules/playwright-bdd/dist/cli/index.js
exec node node_modules/@playwright/test/cli.js test "$@"
