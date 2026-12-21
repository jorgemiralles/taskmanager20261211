// Step definitions for specs/api/api.feature. They call the API with Playwright's `request`
// fixture (no browser); `scenario` keeps the last response and the tasks created so far.
const { expect } = require('@playwright/test');
const { createBdd } = require('playwright-bdd');
const { test, createTasks } = require('./taskadmin.steps');

const { Given, When, Then } = createBdd(test);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function send(request, scenario, method, url, options = {}) {
  const response = await request.fetch(url, { method, ...options });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  scenario.response = { status: response.status(), headers: response.headers(), text, body };
  return scenario.response;
}

function taskId(scenario, title) {
  const task = scenario.tasksByTitle[title];
  expect(task, `task "${title}" was created in this scenario`).toBeTruthy();
  scenario.currentTaskId = task.id;
  return task.id;
}

// --- Preconditions ---

Given('the following tasks exist in the API:', async ({ request, scenario }, table) => {
  await createTasks(request, scenario, table.hashes());
});

Given('a task titled {string} exists in the API', async ({ request, scenario }, title) => {
  await createTasks(request, scenario, [{ title, date: '2026-12-10' }]);
});

// --- Actions ---

When('I create a task through the API with:', async ({ request, scenario }, table) => {
  await send(request, scenario, 'POST', '/api/tasks', { data: table.rowsHash() });
});

When('I list the tasks through the API', async ({ request, scenario }) => {
  await send(request, scenario, 'GET', '/api/tasks');
});

When('I get the task {string} through the API', async ({ request, scenario }, title) => {
  await send(request, scenario, 'GET', `/api/tasks/${taskId(scenario, title)}`);
});

When('I update the task {string} through the API with:', async ({ request, scenario }, title, table) => {
  await send(request, scenario, 'PUT', `/api/tasks/${taskId(scenario, title)}`, { data: table.rowsHash() });
});

When('I delete the task {string} through the API', async ({ request, scenario }, title) => {
  await send(request, scenario, 'DELETE', `/api/tasks/${taskId(scenario, title)}`);
});

When('I send {string} to {string}', async ({ request, scenario }, method, url) => {
  await send(request, scenario, method, url);
});

When('I send {string} to {string} with:', async ({ request, scenario }, method, url, table) => {
  await send(request, scenario, method, url, { data: table.rowsHash() });
});

When('I send {string} to {string} with the body {string}', async ({ request, scenario }, method, url, body) => {
  await send(request, scenario, method, url, {
    headers: { 'Content-Type': 'application/json' },
    data: body,
  });
});

// --- Outcomes ---

Then('the response status should be {int}', async ({ scenario }, status) => {
  expect(scenario.response.status, scenario.response.text).toBe(status);
});

Then('the response should be a task with:', async ({ scenario }, table) => {
  const task = scenario.response.body;
  expect(task).toMatchObject(table.rowsHash());
  expect(task.id).toMatch(UUID);
  expect(new Date(task.createdAt).toISOString()).toBe(task.createdAt);
  expect(new Date(task.updatedAt).toISOString()).toBe(task.updatedAt);
});

Then('the response {string} header should point to the new task', async ({ scenario }, header) => {
  expect(scenario.response.headers[header.toLowerCase()]).toBe(`/api/tasks/${scenario.response.body.id}`);
});

Then('the response should contain the error {string} for the field {string}',
  async ({ scenario }, message, field) => {
    expect(scenario.response.body.errors).toContainEqual({ field, message });
  });

Then('the response should contain the error {string}', async ({ scenario }, message) => {
  expect(scenario.response.body.errors).toContainEqual({ message });
});

Then('no task titled {string} should exist', async ({ db }, title) => {
  const { rows } = await db.query('SELECT count(*)::int AS count FROM tasks WHERE title = $1', [title]);
  expect(rows[0].count).toBe(0);
});

Then('the list should contain {string} before {string}', async ({ scenario }, first, second) => {
  const titles = scenario.response.body.map((task) => task.title);
  expect(titles).toContain(first);
  expect(titles).toContain(second);
  expect(titles.indexOf(first)).toBeLessThan(titles.indexOf(second));
});

Then('getting the task again should return the title {string}', async ({ request, scenario }, title) => {
  const response = await request.get(`/api/tasks/${scenario.currentTaskId}`);
  expect(response.status()).toBe(200);
  expect((await response.json()).title).toBe(title);
});

Then('getting the task again should return status {int}', async ({ request, scenario }, status) => {
  const response = await request.get(`/api/tasks/${scenario.currentTaskId}`);
  expect(response.status()).toBe(status);
});

Then('the OpenAPI document should have version {string}', async ({ scenario }, version) => {
  expect(scenario.response.body.openapi).toBe(version);
});

Then('the OpenAPI document should describe:', async ({ scenario }, table) => {
  const { paths } = scenario.response.body;
  for (const { method, path } of table.hashes()) {
    const operation = paths[path] && paths[path][method];
    expect(operation, `${method.toUpperCase()} ${path}`).toBeTruthy();
    expect(operation.operationId, `${method.toUpperCase()} ${path} operationId`).toBeTruthy();
  }
});

Then('the response should be HTML containing {string}', async ({ scenario }, text) => {
  expect(scenario.response.headers['content-type']).toContain('text/html');
  expect(scenario.response.text).toContain(text);
});
