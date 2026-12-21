const STATUSES = ['Pending', 'In Progress', 'Done'];
const TITLE_MAX = 100;
const DESCRIPTION_MAX = 1000;

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Returns { value: { title, date, description, status }, errors: [{ field, message }] }.
function validateTask(body) {
  const errors = [];
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  let description = '';
  const status = body.status === undefined ? 'Pending' : body.status;

  if (!title) {
    errors.push({ field: 'title', message: 'Title is required' });
  } else if (title.length > TITLE_MAX) {
    errors.push({ field: 'title', message: 'Title must be 100 characters or fewer' });
  }

  if (!date) {
    errors.push({ field: 'date', message: 'Date is required' });
  } else if (!isValidDate(date)) {
    errors.push({ field: 'date', message: 'Date is invalid' });
  }

  if (body.description !== undefined && typeof body.description !== 'string') {
    errors.push({ field: 'description', message: 'Description must be a string' });
  } else if (typeof body.description === 'string') {
    description = body.description.trim();
    if (description.length > DESCRIPTION_MAX) {
      errors.push({ field: 'description', message: 'Description must be 1000 characters or fewer' });
    }
  }

  if (!STATUSES.includes(status)) {
    errors.push({ field: 'status', message: 'Status is invalid' });
  }

  return { value: { title, date, description, status }, errors };
}

module.exports = { STATUSES, isValidDate, validateTask };
