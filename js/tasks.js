(function () {
  'use strict';

  var STATUSES = ['Pending', 'In Progress', 'Done'];
  var TITLE_MAX = 100;
  var DESCRIPTION_MAX = 1000;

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

  function taskPath(id) {
    return '/tasks/' + encodeURIComponent(id);
  }

  function unexpected(response) {
    return new Error('Unexpected response ' + response.status);
  }

  // Never rejects: failures are reported like validation errors, so the form can show them.
  async function create(input) {
    var fieldErrors = validateFields(input);
    if (!fieldErrors.length) {
      try {
        var response = await window.TaskApi.request('POST', '/tasks', normalize(input));
        if (response.status === 201) return { ok: true, task: response.data };
        if (response.status !== 400) throw unexpected(response);
        fieldErrors = response.data.errors;
      } catch (e) {
        fieldErrors = [{ message: 'Could not save the task' }];
      }
    }
    return {
      ok: false,
      errors: fieldErrors.map(function (e) { return e.message; }),
      fields: fieldErrors.map(function (e) { return e.field; }).filter(Boolean)
    };
  }

  async function list() {
    var response = await window.TaskApi.request('GET', '/tasks');
    if (response.status !== 200) throw unexpected(response);
    return response.data;
  }

  // monthKey is 'YYYY-MM'; gives [] when it is not a valid month.
  async function listInMonth(monthKey) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(monthKey))) return [];
    var prefix = monthKey + '-';
    return (await list()).filter(function (task) {
      return task.date.indexOf(prefix) === 0;
    });
  }

  async function get(id) {
    var response = await window.TaskApi.request('GET', taskPath(id));
    if (response.status === 404) return null;
    if (response.status !== 200) throw unexpected(response);
    return response.data;
  }

  async function remove(id) {
    var response = await window.TaskApi.request('DELETE', taskPath(id));
    if (response.status === 404) return false;
    if (response.status !== 204) throw unexpected(response);
    return true;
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
