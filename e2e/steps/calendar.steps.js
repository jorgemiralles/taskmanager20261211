// Step definitions for specs/calendar/calendar.feature. Shared steps (task seeding,
// "I click", task detail checks) live in taskadmin.steps.js.
const { expect } = require('@playwright/test');
const { createBdd } = require('playwright-bdd');
const { test, seedTasks } = require('./taskadmin.steps');

const { Given, When, Then } = createBdd(test);

// Background colours of the status badges (css/styles.css).
const STATUS_BACKGROUNDS = {
  Pending: 'rgb(231, 233, 236)',
  'In Progress': 'rgb(219, 232, 253)',
  Done: 'rgb(215, 240, 220)',
};

function statusClass(status) {
  return `status--${status.toLowerCase().replace(/\s+/g, '-')}`;
}

// The cell of a day in the displayed month (days of neighbouring months are excluded).
function dayCell(page, day) {
  const dd = String(day).padStart(2, '0');
  return page.locator(`#calendar-weeks td[data-date$="-${dd}"]:not(.calendar__cell--outside)`);
}

function calendarTask(page, title) {
  return page
    .locator('#calendar-weeks .calendar__task')
    .filter({ has: page.getByRole('link', { name: title, exact: true }) });
}

// --- Preconditions ---

Given('today is {string}', async ({ page }, date) => {
  // Midday local time, so the date is the same in every time zone the tests run in.
  await page.clock.setFixedTime(new Date(`${date}T12:00:00`));
});

Given('a task titled {string} with status {string} exists on {string}',
  async ({ page, scenario }, title, status, date) => {
    await seedTasks(page, scenario, [{ title, date, description: '', status }]);
  });

// --- Actions ---

When('I go to the calendar for {string}', async ({ page }, month) => {
  await page.goto(`/#/calendar/${month}`);
});

// --- Outcomes ---

Then('I should see the month {string}', async ({ page }, label) => {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(label);
  await expect(page.locator('#calendar-grid caption')).toHaveText(label);
});

Then('day {int} should be marked as today', async ({ page }, day) => {
  await expect(dayCell(page, day)).toHaveAttribute('aria-current', 'date');
  await expect(page.locator('#calendar-weeks td[aria-current="date"]')).toHaveCount(1);
});

Then('day {int} should show the task {string}', async ({ page }, day, title) => {
  await expect(dayCell(page, day).getByRole('link', { name: title, exact: true })).toBeVisible();
});

Then('day {int} should show the tasks {string} and {string}', async ({ page }, day, first, second) => {
  for (const title of [first, second]) {
    await expect(dayCell(page, day).getByRole('link', { name: title, exact: true })).toBeVisible();
  }
});

Then('the task {string} should be shown with the status {string}', async ({ page }, title, status) => {
  const item = calendarTask(page, title);
  await expect(item).toHaveClass(new RegExp(statusClass(status)));
  await expect(item).toHaveCSS('background-color', STATUS_BACKGROUNDS[status]);
  // Status is also available as text, not only as colour.
  await expect(item).toContainText(`, ${status}`);
});

Then('I should see a legend with {string}, {string} and {string}', async ({ page }, first, second, third) => {
  const items = page.getByRole('list', { name: 'Status colours' }).getByRole('listitem');
  await expect(items).toHaveText([first, second, third]);
});

Then('the calendar should not show the task {string}', async ({ page }, title) => {
  await expect(page.locator('#calendar-weeks').getByRole('link', { name: title, exact: true })).toHaveCount(0);
});
