(function () {
  'use strict';

  var STATUSES = ['Pending', 'In Progress', 'Done'];
  var BASE_URL = 'api/tasks';
  var UNREACHABLE = 'Could not reach the server';

  function failure(errors, fields) {
    return { ok: false, errors: errors, fields: fields || [] };
  }

  // Sends one request and never rejects: resolves to { status, body } or to null when the
  // server could not be reached, answered with 5xx, or sent a body that is not JSON.
  function request(method, url, payload) {
    var options = { method: method, headers: { Accept: 'application/json' } };
    if (payload !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(payload);
    }
    return fetch(url, options)
      .then(function (response) {
        if (response.status >= 500) return null;
        if (response.status === 204) return { status: 204, body: null };
        return response.json().then(function (body) {
          return { status: response.status, body: body };
        });
      })
      .catch(function () {
        return null;
      });
  }

  function errorsOf(body) {
    var errors = body && Array.isArray(body.errors) ? body.errors : [];
    return {
      messages: errors.map(function (e) { return e.message; }),
      fields: errors.filter(function (e) { return e.field; }).map(function (e) { return e.field; })
    };
  }

  function taskUrl(id) {
    return BASE_URL + '/' + encodeURIComponent(id);
  }

  function create(input) {
    input = input || {};
    var payload = {
      title: String(input.title || ''),
      date: String(input.date || ''),
      description: String(input.description || ''),
      status: String(input.status || '')
    };
    return request('POST', BASE_URL, payload).then(function (res) {
      if (res && res.status === 201) return { ok: true, task: res.body };
      if (res && res.status === 400) {
        var errors = errorsOf(res.body);
        if (errors.messages.length) return failure(errors.messages, errors.fields);
      }
      return failure([UNREACHABLE]);
    });
  }

  function list() {
    return request('GET', BASE_URL).then(function (res) {
      if (res && res.status === 200 && Array.isArray(res.body)) return { ok: true, tasks: res.body };
      return failure([UNREACHABLE]);
    });
  }

  // monthKey is 'YYYY-MM'; resolves to an empty list without a request when it is invalid.
  function listInMonth(monthKey) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(monthKey))) {
      return Promise.resolve({ ok: true, tasks: [] });
    }
    var prefix = monthKey + '-';
    return list().then(function (result) {
      if (!result.ok) return result;
      return {
        ok: true,
        tasks: result.tasks.filter(function (task) {
          return typeof task.date === 'string' && task.date.indexOf(prefix) === 0;
        })
      };
    });
  }

  // Resolves to { ok: true, task } where task is null when it does not exist.
  function get(id) {
    return request('GET', taskUrl(id)).then(function (res) {
      if (res && res.status === 200) return { ok: true, task: res.body };
      if (res && res.status === 404) return { ok: true, task: null };
      return failure([UNREACHABLE]);
    });
  }

  function remove(id) {
    return request('DELETE', taskUrl(id)).then(function (res) {
      if (res && res.status === 204) return { ok: true };
      if (res && res.status === 404) return failure(['Task not found']);
      return failure([UNREACHABLE]);
    });
  }

  window.TaskService = {
    STATUSES: STATUSES,
    create: create,
    list: list,
    listInMonth: listInMonth,
    get: get,
    remove: remove
  };
})();
