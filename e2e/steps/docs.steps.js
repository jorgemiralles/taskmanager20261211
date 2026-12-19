// Step definitions for the API documentation: specs/api/docs.feature and the OpenAPI
// document scenario in specs/api/api.feature.
const { expect } = require('@playwright/test');
const { createBdd } = require('playwright-bdd');
const { test } = require('./taskadmin.steps');
const { createApp } = require('../../server/src/app');

const { Given, When, Then } = createBdd(test);

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options'];

// --- Helpers ---

function endpoint(page, summary) {
  return page.locator('.opblock').filter({
    has: page.locator('.opblock-summary-description').getByText(summary, { exact: true }),
  });
}

function routeEndpoints(stack, prefix = '') {
  return stack
    .filter((layer) => layer.route)
    .flatMap(({ route }) => [route.path].flat().flatMap((path) =>
      Object.keys(route.methods).map((method) => {
        const address = (prefix + path).replace(/\/$/, '').replace(/:(\w+)/g, '{$1}');
        return `${method.toUpperCase()} ${address}`;
      })));
}

// The endpoints registered in Express, without the documentation's own addresses.
function registeredEndpoints() {
  const { stack } = createApp({}).router;
  const routers = stack.filter((layer) => !layer.route && Array.isArray(layer.handle.stack));
  // Express does not expose where a router is mounted; extend this when adding another one.
  expect(routers, 'only the tasks router is expected').toHaveLength(1);

  const direct = routeEndpoints(stack).filter((e) => / \/api\/(?!docs|openapi\.json)/.test(e));
  return [...direct, ...routeEndpoints(routers[0].handle.stack, '/api/tasks')].sort();
}

// --- Page ---

Given('I am on the API documentation page', async ({ page }) => {
  await page.goto('/api/docs');
  await expect(page.locator('.opblock').first()).toBeVisible();
});

When('I try the endpoint {string}', async ({ page }, summary) => {
  const block = endpoint(page, summary);
  await block.locator('.opblock-summary-control').click();
  await block.getByRole('button', { name: 'Try it out' }).click();
  await block.getByRole('button', { name: 'Execute' }).click();
});

Then('I should see the documentation title {string}', async ({ page }, title) => {
  await expect(page.locator('.info .title')).toContainText(title);
});

Then('the documentation should list these endpoints:', async ({ page }, table) => {
  const expected = table.hashes();
  await expect(page.locator('.opblock')).toHaveCount(expected.length);
  for (const { method, path, summary } of expected) {
    const block = endpoint(page, summary);
    await expect(block.locator('.opblock-summary-method')).toHaveText(method);
    await expect(block.locator('.opblock-summary-path')).toHaveAttribute('data-path', path);
  }
});

Then('the documentation should show a response with status {int}', async ({ page }, status) => {
  await expect(page.locator('.live-responses-table tbody .response-col_status')).toContainText(String(status));
});

Then('the documentation should show a response containing {string}', async ({ page }, text) => {
  await expect(page.locator('.live-responses-table .response-col_description').last()).toContainText(text);
});

// --- Document ---

Then('the response should be a valid OpenAPI document', async ({ scenario }) => {
  const { Validator } = await import('@seriousme/openapi-schema-validator');
  const result = await new Validator().validate(await scenario.response.json());
  expect(result.errors ?? []).toEqual([]);
  expect(result.valid).toBe(true);
});

Then('the document should describe exactly the endpoints of the API', async ({ scenario }) => {
  const { paths } = await scenario.response.json();
  const documented = Object.entries(paths).flatMap(([path, operations]) =>
    Object.keys(operations)
      .filter((key) => HTTP_METHODS.includes(key))
      .map((method) => `${method.toUpperCase()} ${path}`));
  expect(documented.sort()).toEqual(registeredEndpoints());
});
