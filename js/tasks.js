(function () {
  'use strict';

  var STATUSES = ['Pending', 'In Progress', 'Done'];
  var TITLE_MAX = 100;
  var DESCRIPTION_MAX = 1000;

  function generateId() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }

  function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var parts = value.split('-').map(Number);
    var y = parts[0];
    var m = parts[1];
    var d = parts[2];
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function normalize(input) {
    input = input || {};
    return {
      title: String(input.title || '').trim(),
      date: String(input.date || '').trim(),
      description: String(input.description || '').trim(),
      status: String(input.status || '')
    };
  }

  // Returns a list of { field, message } objects; empty when valid.
  function validateFields(input) {
    var v = normalize(input);
    var errors = [];

    if (!v.title) {
      errors.push({ field: 'title', message: 'Title is required' });
    } else if (v.title.length > TITLE_MAX) {
      errors.push({ field: 'title', message: 'Title must be 100 characters or fewer' });
    }

    if (!v.date) {
      errors.push({ field: 'date', message: 'Date is required' });
    } else if (!isValidDate(v.date)) {
      errors.push({ field: 'date', message: 'Date is invalid' });
    }

    if (v.description.length > DESCRIPTION_MAX) {
      errors.push({ field: 'description', message: 'Description must be 1000 characters or fewer' });
    }

    if (STATUSES.indexOf(v.status) === -1) {
      errors.push({ field: 'status', message: 'Status is invalid' });
    }

    return errors;
  }

  function validate(input) {
    return validateFields(input).map(function (e) { return e.message; });
  }

  function create(input) {
    var fieldErrors = validateFields(input);
    if (fieldErrors.length) {
      return {
        ok: false,
        errors: fieldErrors.map(function (e) { return e.message; }),
        fields: fieldErrors.map(function (e) { return e.field; })
      };
    }

    var v = normalize(input);
    var task = {
      id: generateId(),
      title: v.title,
      date: v.date,
      description: v.description,
      status: v.status,
      createdAt: new Date().toISOString()
    };

    var tasks = window.TaskStorage.load();
    tasks.push(task);
    if (!window.TaskStorage.save(tasks)) {
      return { ok: false, errors: ['Could not save the task'], fields: [] };
    }
    return { ok: true, task: task };
  }

  function compare(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
    return 0;
  }

  function list() {
    return window.TaskStorage.load().slice().sort(compare);
  }

  // monthKey is 'YYYY-MM'; returns [] when it is not a valid month.
  function listInMonth(monthKey) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(monthKey))) return [];
    var prefix = monthKey + '-';
    return list().filter(function (task) {
      return typeof task.date === 'string' && task.date.indexOf(prefix) === 0;
    });
  }

  function get(id) {
    var tasks = window.TaskStorage.load();
    for (var i = 0; i < tasks.length; i++) {
      if (tasks[i].id === id) return tasks[i];
    }
    return null;
  }

  function remove(id) {
    var tasks = window.TaskStorage.load();
    var remaining = tasks.filter(function (t) { return t.id !== id; });
    if (remaining.length === tasks.length) return false;
    return window.TaskStorage.save(remaining);
  }

  window.TaskService = {
    STATUSES: STATUSES,
    validate: validate,
    create: create,
    list: list,
    listInMonth: listInMonth,
    get: get,
    remove: remove
  };
})();
