'use strict';

// Same rules and messages as js/tasks.js in the web app; keep both in step.
const STATUSES = ['Pending', 'In Progress', 'Done'];
const TITLE_MAX = 100;
const DESCRIPTION_MAX = 1000;

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d;
}

// PostgreSQL text cannot hold NUL characters.
function isText(value) {
  return typeof value === 'string' && !value.includes('\0');
}

// Returns { task, errors }. `task` holds the cleaned fields and is only usable when
// `errors` is empty. Without a `defaultStatus`, a missing status is an error.
function validateTask(body, { defaultStatus } = {}) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { task: null, errors: [{ message: 'Request body must be a JSON object' }] };
  }

  const errors = [];
  const task = {
    title: body.title ?? '',
    date: body.date ?? '',
    description: body.description ?? '',
    status: body.status ?? defaultStatus,
  };

  if (!isText(task.title)) {
    errors.push({ field: 'title', message: 'Title is invalid' });
  } else {
    task.title = task.title.trim();
    if (!task.title) {
      errors.push({ field: 'title', message: 'Title is required' });
    } else if (task.title.length > TITLE_MAX) {
      errors.push({ field: 'title', message: 'Title must be 100 characters or fewer' });
    }
  }

  if (!isText(task.date)) {
    errors.push({ field: 'date', message: 'Date is invalid' });
  } else {
    task.date = task.date.trim();
    if (!task.date) {
      errors.push({ field: 'date', message: 'Date is required' });
    } else if (!isValidDate(task.date)) {
      errors.push({ field: 'date', message: 'Date is invalid' });
    }
  }

  if (!isText(task.description)) {
    errors.push({ field: 'description', message: 'Description is invalid' });
  } else {
    task.description = task.description.trim();
    if (task.description.length > DESCRIPTION_MAX) {
      errors.push({ field: 'description', message: 'Description must be 1000 characters or fewer' });
    }
  }

  if (!STATUSES.includes(task.status)) {
    errors.push({ field: 'status', message: 'Status is invalid' });
  }

  return { task, errors };
}

module.exports = { validateTask };
