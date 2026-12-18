(function () {
  'use strict';

  var NOTIFY_MS = 3000;
  var STORAGE_ERROR = 'Could not save changes. Storage may be full or disabled.';

  var views = {
    list: document.getElementById('view-list'),
    detail: document.getElementById('view-detail')
  };

  var els = {
    notification: document.getElementById('notification'),
    emptyMessage: document.getElementById('empty-message'),
    table: document.getElementById('task-table'),
    rows: document.getElementById('task-rows'),
    newTaskDialog: document.getElementById('new-task-dialog'),
    newTaskCancel: document.getElementById('new-task-cancel'),
    titleField: document.getElementById('field-title'),
    form: document.getElementById('task-form'),
    formErrors: document.getElementById('form-errors'),
    formErrorList: document.getElementById('form-error-list'),
    statusSelect: document.getElementById('field-status'),
    detailHeading: document.getElementById('detail-heading'),
    detailDate: document.getElementById('detail-date'),
    detailStatus: document.getElementById('detail-status'),
    detailDescription: document.getElementById('detail-description'),
    detailDelete: document.getElementById('detail-delete')
  };

  var notifyTimer = null;
  var isFirstRender = true;

  // ---------- Helpers ----------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function statusClass(status) {
    return 'status status--' + String(status).toLowerCase().replace(/\s+/g, '-');
  }

  function notify(message, type) {
    clearTimeout(notifyTimer);
    els.notification.textContent = message;
    els.notification.className = 'notification notification--' + (type || 'success');
    notifyTimer = setTimeout(function () {
      els.notification.textContent = '';
      els.notification.className = 'notification';
    }, NOTIFY_MS);
  }

  function navigate(hash) {
    if (location.hash === hash) {
      route();
    } else {
      location.hash = hash;
    }
  }

  function showView(name) {
    Object.keys(views).forEach(function (key) {
      views[key].hidden = key !== name;
    });
    if (!isFirstRender) {
      var heading = views[name].querySelector('h1');
      if (heading) heading.focus();
    }
    isFirstRender = false;
  }

  // ---------- Routing ----------

  function route() {
    var hash = location.hash || '#/';
    var detailMatch = hash.match(/^#\/task\/(.+)$/);

    if (hash !== '#/new' && els.newTaskDialog.open) {
      els.newTaskDialog.close();
    }

    if (hash === '#/new') {
      renderList();
      openNewTaskDialog();
    } else if (detailMatch) {
      renderDetail(decodeURIComponent(detailMatch[1]));
    } else {
      renderList();
    }
  }

  // ---------- List view ----------

  function renderList() {
    var tasks = window.TaskService.list();
    els.rows.textContent = '';

    if (tasks.length === 0) {
      els.table.hidden = true;
      els.emptyMessage.hidden = false;
    } else {
      els.table.hidden = false;
      els.emptyMessage.hidden = true;
      tasks.forEach(function (task) {
        els.rows.appendChild(buildRow(task));
      });
    }
    showView('list');
  }

  function buildRow(task) {
    var tr = el('tr');

    var titleCell = el('td');
    titleCell.setAttribute('data-label', 'Title');
    var link = el('a', null, task.title);
    link.href = '#/task/' + encodeURIComponent(task.id);
    titleCell.appendChild(link);

    var dateCell = el('td', null, task.date);
    dateCell.setAttribute('data-label', 'Date');

    var statusCell = el('td');
    statusCell.setAttribute('data-label', 'Status');
    statusCell.appendChild(el('span', statusClass(task.status), task.status));

    var actionCell = el('td', 'task-table__actions');
    var del = el('button', 'button button--danger button--small', 'Delete');
    del.type = 'button';
    del.setAttribute('data-action', 'delete');
    del.setAttribute('data-id', task.id);
    del.setAttribute('aria-label', 'Delete task ' + task.title);
    actionCell.appendChild(del);

    tr.appendChild(titleCell);
    tr.appendChild(dateCell);
    tr.appendChild(statusCell);
    tr.appendChild(actionCell);
    return tr;
  }

  // ---------- New task pop-up ----------

  function openNewTaskDialog() {
    if (els.newTaskDialog.open) return;
    resetForm();
    els.newTaskDialog.showModal();
    els.titleField.focus();
  }

  // Cancel, Escape and successful creation all end here; leave #/new so the URL matches.
  function onNewTaskDialogClose() {
    if (location.hash === '#/new') navigate('#/');
  }

  function clearFormErrors() {
    els.formErrors.hidden = true;
    els.formErrorList.textContent = '';
    Array.prototype.forEach.call(els.form.elements, function (field) {
      field.removeAttribute('aria-invalid');
    });
  }

  function showFormErrors(messages, fields) {
    els.formErrorList.textContent = '';
    messages.forEach(function (message) {
      els.formErrorList.appendChild(el('li', null, message));
    });
    (fields || []).forEach(function (name) {
      var field = els.form.elements[name];
      if (field) field.setAttribute('aria-invalid', 'true');
    });
    els.formErrors.hidden = false;
  }

  function resetForm() {
    els.form.reset();
    els.statusSelect.value = window.TaskService.STATUSES[0];
    clearFormErrors();
  }

  function onSubmit(event) {
    event.preventDefault();
    clearFormErrors();

    var f = els.form.elements;
    var result = window.TaskService.create({
      title: f.title.value,
      date: f.date.value,
      description: f.description.value,
      status: f.status.value
    });

    if (!result.ok) {
      showFormErrors(result.errors, result.fields);
      return;
    }

    resetForm();
    navigate('#/');
    els.newTaskDialog.close();
    notify('Task created', 'success');
  }

  // ---------- Detail view ----------

  function renderDetail(id) {
    var task = window.TaskService.get(id);
    if (!task) {
      navigate('#/');
      notify('Task not found', 'error');
      return;
    }

    els.detailHeading.textContent = task.title;
    els.detailDate.textContent = task.date;
    els.detailStatus.textContent = task.status;
    els.detailStatus.className = statusClass(task.status);

    if (task.description) {
      els.detailDescription.textContent = task.description;
      els.detailDescription.classList.remove('muted');
    } else {
      els.detailDescription.textContent = 'No description';
      els.detailDescription.classList.add('muted');
    }

    els.detailDelete.setAttribute('data-id', task.id);
    els.detailDelete.setAttribute('aria-label', 'Delete task ' + task.title);
    showView('detail');
  }

  // ---------- Delete ----------

  function deleteTask(id) {
    var task = window.TaskService.get(id);
    if (!task) {
      navigate('#/');
      notify('Task not found', 'error');
      return;
    }

    var confirmed = window.confirm('Delete task "' + task.title + '"? This cannot be undone.');
    if (!confirmed) return;

    if (!window.TaskService.remove(id)) {
      notify(STORAGE_ERROR, 'error');
      return;
    }

    navigate('#/');
    notify('Task deleted', 'success');
  }

  // ---------- Init ----------

  function init() {
    window.TaskService.STATUSES.forEach(function (status) {
      var option = el('option', null, status);
      option.value = status;
      els.statusSelect.appendChild(option);
    });
    resetForm();

    els.form.addEventListener('submit', onSubmit);
    els.newTaskDialog.addEventListener('close', onNewTaskDialogClose);
    els.newTaskCancel.addEventListener('click', function () {
      els.newTaskDialog.close();
    });

    els.rows.addEventListener('click', function (event) {
      var button = event.target.closest('[data-action="delete"]');
      if (button) deleteTask(button.getAttribute('data-id'));
    });

    els.detailDelete.addEventListener('click', function () {
      deleteTask(els.detailDelete.getAttribute('data-id'));
    });

    window.addEventListener('hashchange', route);
    route();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
