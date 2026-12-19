// Step definitions for specs/start/taskadmin.feature (also shared by other features).
const { expect } = require('@playwright/test');
const { createBdd, test: base } = require('playwright-bdd');
const { Pool } = require('pg');
const { DATABASE_URL } = require('../database');

// `scenario` holds state shared between the steps of one scenario.
const test = base.extend({
  databasePool: [async ({}, use) => {
    const pool = new Pool({ connectionString: DATABASE_URL });
    await use(pool);
    await pool.end();
  }, { scope: 'worker' }],
  // Every scenario starts with an empty tasks table.
  database: [async ({ databasePool }, use) => {
    await databasePool.query('TRUNCATE tasks');
    await use(databasePool);
  }, { auto: true }],
  scenario: async ({}, use) => {
    await use({ seededTasks: [], taskToDelete: null, otherPage: null, apiTasks: [], response: null });
  },
});

const { Given, When, Then } = createBdd(test);

// --- Helpers ---

async function createTask(request, task) {
  const response = await request.post('/api/tasks', { data: task });
  expect(response.status(), await response.text()).toBe(201);
  return response.json();
}

// Seeds through the API, one by one to keep their order, so seeded data is validated.
async function seedTasks(page, scenario, tasks) {
  for (const task of tasks) await createTask(page.request, task);
  scenario.seededTasks.push(...tasks);
  await page.reload();
}

async function storedTasks(request) {
  const response = await request.get('/api/tasks');
  expect(response.status()).toBe(200);
  return response.json();
}

function taskRows(page) {
  return page.locator('#task-rows tr');
}

function taskRow(page, title) {
  return taskRows(page).filter({ has: page.getByRole('link', { name: title, exact: true }) });
}

function newTaskDialog(page) {
  return page.getByRole('dialog', { name: 'New task' });
}

async function openNewTaskDialog(page) {
  await page.getByRole('link', { name: '+ New task' }).click();
  await expect(newTaskDialog(page)).toBeVisible();
}

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

async function setDate(page, value) {
  const dateInput = newTaskDialog(page).getByLabel('Date');
  if (value === '' || isRealDate(value)) {
    await dateInput.fill(value);
    return;
  }
  // A native date input blanks values that are not real dates, so switch it to a text
  // input to submit the raw value, as the manual check in spec.md §9 does.
  await dateInput.evaluate((input, raw) => {
    input.type = 'text';
    input.value = raw;
  }, value);
}

// --- Background / preconditions ---

Given('I am on the task list page', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByRole('heading', { name: 'Tasks', level: 1 })).toBeVisible();
});

Given('the following tasks exist:', async ({ page, scenario }, table) => {
  await seedTasks(page, scenario, table.hashes());
});

Given('a task exists with the following details:', async ({ page, scenario }, table) => {
  await seedTasks(page, scenario, [table.rowsHash()]);
});

Given('a task titled {string} exists', async ({ page, scenario }, title) => {
  await seedTasks(page, scenario, [{ title, date: '2026-12-10', description: '', status: 'Pending' }]);
});

Given('no tasks exist', async ({ page, database }) => {
  await database.query('TRUNCATE tasks');
  await page.reload();
});

Given('the server cannot be reached', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
});

// --- Actions ---

When('I create a task with the following details:', async ({ page }, table) => {
  const task = table.rowsHash();
  await openNewTaskDialog(page);

  const dialog = newTaskDialog(page);
  await dialog.getByLabel('Title').fill(task.title || '');
  await setDate(page, task.date || '');
  await dialog.getByLabel('Description').fill(task.description || '');
  if (task.status) await dialog.getByLabel('Status').selectOption(task.status);

  await page.getByRole('button', { name: 'Create task' }).click();
});

// Header links switch views on the hashchange event, which fires after the click returns.
// Wait for the new view so the next step cannot find an element in the view being left.
const VIEW_SHOWN_BY_LINK = {
  List: '#view-list',
  Calendar: '#view-calendar',
};

When('I click {string}', async ({ page }, name) => {
  const control = page.getByRole('link', { name, exact: true }).or(page.getByRole('button', { name, exact: true }));
  await control.click();
  if (name === '+ New task') await expect(newTaskDialog(page)).toBeVisible();
  if (VIEW_SHOWN_BY_LINK[name]) await expect(page.locator(VIEW_SHOWN_BY_LINK[name])).toBeVisible();
});

When('I enter the title {string}', async ({ page }, title) => {
  await newTaskDialog(page).getByLabel('Title').fill(title);
});

When('I press Escape', async ({ page }) => {
  await page.keyboard.press('Escape');
});

When('I view the task list', async ({ page }) => {
  await page.goto('/#/');
  // Going to the address already shown does not load the tasks again; reloading does.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Tasks', level: 1 })).toBeVisible();
});

When('I open the task {string}', async ({ page }, title) => {
  await page.getByRole('link', { name: title, exact: true }).click();
});

When('I delete the task {string}', async ({ page, scenario }, title) => {
  // window.confirm blocks the click until answered, and the next step decides the answer,
  // so the click itself happens in the confirm/cancel step.
  await expect(taskRow(page, title)).toHaveCount(1);
  scenario.taskToDelete = title;
});

When('I confirm the deletion', async ({ page, scenario }) => {
  await clickDeleteAndAnswer(page, scenario.taskToDelete, true);
});

When('I cancel the deletion', async ({ page, scenario }) => {
  await clickDeleteAndAnswer(page, scenario.taskToDelete, false);
});

async function clickDeleteAndAnswer(page, title, accept) {
  page.once('dialog', async (dialog) => {
    expect(dialog.type()).toBe('confirm');
    expect(dialog.message()).toBe(`Delete task "${title}"? This cannot be undone.`);
    await (accept ? dialog.accept() : dialog.dismiss());
  });
  await page.getByRole('button', { name: `Delete task ${title}`, exact: true }).click();
}

When('I open the app in another browser', async ({ page, browser, scenario }) => {
  // Wait until the task is saved. A new context shares no storage with the first one.
  await expect(page.getByRole('status')).toHaveText('Task created');
  const context = await browser.newContext();
  scenario.otherPage = await context.newPage();
  await scenario.otherPage.goto('/#/');
});

// --- Outcomes ---

Then('the other browser should list a task titled {string}', async ({ scenario }, title) => {
  await expect(taskRow(scenario.otherPage, title)).toHaveCount(1);
});

Then('I should see a confirmation that the task was created', async ({ page }) => {
  await expect(page.getByRole('status')).toHaveText('Task created');
});

Then('I should see a confirmation that the task was deleted', async ({ page }) => {
  await expect(page.getByRole('status')).toHaveText('Task deleted');
});

Then('the task list should contain a task titled {string}', async ({ page }, title) => {
  await expect(taskRow(page, title)).toHaveCount(1);
});

Then('the task list should not contain a task titled {string}', async ({ page }, title) => {
  await expect(taskRow(page, title)).toHaveCount(0);
});

Then('I should see the error {string}', async ({ page }, message) => {
  await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
});

Then('the task should not be created', async ({ request }) => {
  expect(await storedTasks(request)).toEqual([]);
});

Then('I should see the new task pop-up', async ({ page }) => {
  await expect(newTaskDialog(page)).toBeVisible();
  await expect(newTaskDialog(page).getByRole('heading', { name: 'New task' })).toBeVisible();
  // Opened with showModal(): backdrop, focus trap, and the page behind it is inert.
  expect(await newTaskDialog(page).evaluate((dialog) => dialog.matches(':modal'))).toBe(true);
  await expect(newTaskDialog(page).getByLabel('Title')).toBeFocused();
});

Then('the new task pop-up should still be open', async ({ page }) => {
  await expect(newTaskDialog(page)).toBeVisible();
});

Then('the new task pop-up should be closed', async ({ page }) => {
  await expect(newTaskDialog(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#\/$/);
});

Then('the pop-up should have the fields {string}, {string}, {string} and {string}',
  async ({ page }, first, second, third, fourth) => {
    for (const label of [first, second, third, fourth]) {
      await expect(newTaskDialog(page).getByLabel(label, { exact: true })).toBeVisible();
    }
  });

Then('the status should default to {string}', async ({ page }, status) => {
  await expect(newTaskDialog(page).getByLabel('Status')).toHaveValue(status);
});

Then('the task list should be visible behind the pop-up', async ({ page }) => {
  await expect(page.locator('#view-list')).toBeVisible();
  await expect(page.locator('#list-heading')).toHaveText('Tasks');
});

Then('the title field should be empty', async ({ page }) => {
  await expect(newTaskDialog(page).getByLabel('Title')).toHaveValue('');
});

Then('I should see {int} tasks', async ({ page }, count) => {
  await expect(taskRows(page)).toHaveCount(count);
});

Then('each task should show its title, date and status', async ({ page, scenario }) => {
  for (const task of scenario.seededTasks) {
    const cells = taskRow(page, task.title).locator('td');
    await expect(cells.nth(0)).toHaveText(task.title);
    await expect(cells.nth(1)).toHaveText(task.date);
    await expect(cells.nth(2)).toHaveText(task.status);
  }
});

Then('I should see the title {string}', async ({ page }, title) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
});

Then('I should see the date {string}', async ({ page }, date) => {
  await expect(page.locator('#detail-date')).toHaveText(date);
});

Then('I should see the description {string}', async ({ page }, description) => {
  await expect(page.locator('#detail-description')).toHaveText(description);
});

Then('I should see the status {string}', async ({ page }, status) => {
  await expect(page.locator('#detail-status')).toHaveText(status);
});

Then('I should see the message {string}', async ({ page }, message) => {
  await expect(page.getByText(message, { exact: true })).toBeVisible();
});

Then('I should not see the message {string}', async ({ page }, message) => {
  await expect(page.getByText(message, { exact: true })).toBeHidden();
});

module.exports = { test, seedTasks, createTask, storedTasks };
