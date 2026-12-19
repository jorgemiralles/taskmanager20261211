// Step definitions for specs/api/api.feature. These use Playwright's HTTP client only, so no
// browser is started.
const { expect } = require('@playwright/test');
const { createBdd } = require('playwright-bdd');
const { test, createTask, storedTasks } = require('./taskadmin.steps');

const { Given, When, Then } = createBdd(test);

const VALID_TASK = { title: 'Any task', date: '2026-12-10', description: '', status: 'Pending' };

// --- Helpers ---

async function send(request, scenario, method, path, options = {}) {
  scenario.response = await request.fetch(path, { method, ...options });
}

function existingTask(scenario, title) {
  const task = scenario.apiTasks.find((t) => t.title === title);
  expect(task, `task "${title}" should have been created by an earlier step`).toBeTruthy();
  return task;
}

// --- Preconditions ---

Given('the API is running with an empty database', async ({ request }) => {
  expect(await storedTasks(request)).toEqual([]);
});

Given('the API has the following tasks:', async ({ request, scenario }, table) => {
  for (const task of table.hashes()) scenario.apiTasks.push(await createTask(request, task));
});

Given('the API has a task titled {string}', async ({ request, scenario }, title) => {
  scenario.apiTasks.push(await createTask(request, { ...VALID_TASK, title }));
});

// --- Requests ---

When('I send a {word} request to {string}', async ({ request, scenario }, method, path) => {
  await send(request, scenario, method, path);
});

When('I send a {word} request to {string} with:', async ({ request, scenario }, method, path, table) => {
  await send(request, scenario, method, path, { data: table.rowsHash() });
});

When('I send a {word} request to {string} with the raw body {string}',
  async ({ request, scenario }, method, path, body) => {
    await send(request, scenario, method, path, {
      headers: { 'Content-Type': 'application/json' },
      data: Buffer.from(body),
    });
  });

When('I send a {word} request for the task {string}', async ({ request, scenario }, method, title) => {
  await send(request, scenario, method, `/api/tasks/${existingTask(scenario, title).id}`);
});

When('I send a {word} request for the task {string} with:',
  async ({ request, scenario }, method, title, table) => {
    await send(request, scenario, method, `/api/tasks/${existingTask(scenario, title).id}`, {
      data: table.rowsHash(),
    });
  });

When('I send a {word} request for the task id {string}', async ({ request, scenario }, method, id) => {
  await send(request, scenario, method, `/api/tasks/${id}`, method === 'PUT' ? { data: VALID_TASK } : {});
});

// --- Outcomes ---

Then('the response status should be {int}', async ({ scenario }, status) => {
  expect(scenario.response.status()).toBe(status);
});

Then('the response should be a task with:', async ({ scenario }, table) => {
  const task = await scenario.response.json();
  expect(task).toMatchObject(table.rowsHash());
  expect(Object.keys(task).sort()).toEqual(['createdAt', 'date', 'description', 'id', 'status', 'title']);
  expect(new Date(task.createdAt).toISOString()).toBe(task.createdAt);
});

Then('the response should have a "Location" header for the task', async ({ scenario }) => {
  const { id } = await scenario.response.json();
  expect(scenario.response.headers().location).toBe(`/api/tasks/${id}`);
});

Then('the task should be stored in the database', async ({ scenario, database }) => {
  const { id, title } = await scenario.response.json();
  const { rows } = await database.query('SELECT id, title FROM tasks');
  expect(rows).toEqual([{ id, title }]);
});

Then('the response should contain the error {string}', async ({ scenario }, message) => {
  const { errors } = await scenario.response.json();
  expect(errors.map((e) => e.message)).toContain(message);
});

Then('the database should contain {int} tasks', async ({ database }, count) => {
  const { rows } = await database.query('SELECT count(*)::int AS count FROM tasks');
  expect(rows[0].count).toBe(count);
});

Then('the response should list the tasks {string} in order', async ({ scenario }, titles) => {
  const tasks = await scenario.response.json();
  expect(tasks.map((t) => t.title)).toEqual(titles.split(', '));
});

Then('the response should be an empty list', async ({ scenario }) => {
  expect(await scenario.response.json()).toEqual([]);
});

Then('the task should keep its id and creation time', async ({ scenario }) => {
  const { id, createdAt } = scenario.apiTasks[0];
  expect(await scenario.response.json()).toMatchObject({ id, createdAt });
});

Then('the stored task {string} should be unchanged', async ({ request, scenario }, title) => {
  expect(await storedTasks(request)).toEqual([existingTask(scenario, title)]);
});
