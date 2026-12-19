(function () {
  'use strict';

  var TIMEOUT_MS = 10000;

  // Resolves with { status, data } for any answer below 500; rejects on network failures,
  // timeouts, server errors and replies that are not JSON.
  async function request(method, path, body) {
    var options = { method: method, signal: AbortSignal.timeout(TIMEOUT_MS) };
    if (body !== undefined) {
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(body);
    }

    var response = await fetch('/api' + path, options);
    if (response.status >= 500) throw new Error('Server error ' + response.status);
    return {
      status: response.status,
      data: response.status === 204 ? null : await response.json()
    };
  }

  window.TaskApi = { request: request };
})();
