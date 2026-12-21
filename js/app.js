(function () {
  'use strict';

  var NOTIFY_MS = 3000;
  var LOAD_ERROR = 'Could not load tasks';

  var views = {
    list: document.getElementById('view-list'),
    calendar: document.getElementById('view-calendar'),
    detail: document.getElementById('view-detail')
  };

  var els = {
    main: document.querySelector('main'),
    notification: document.getElementById('notification'),
    navList: document.getElementById('nav-list'),
    navCalendar: document.getElementById('nav-calendar'),
    calendarHeading: document.getElementById('calendar-heading'),
    calendarCaption: document.getElementById('calendar-caption'),
    calendarPrev: document.getElementById('calendar-prev'),
    calendarNext: document.getElementById('calendar-next'),
    calendarLegend: document.getElementById('calendar-legend'),
    calendarWeekdays: document.getElementById('calendar-weekdays'),
    calendarWeeks: document.getElementById('calendar-weeks'),
    calendarEmpty: document.getElementById('calendar-empty'),
    emptyMessage: document.getElementById('empty-message'),
    table: document.getElementById('task-table'),
    rows: document.getElementById('task-rows'),
    newTaskDialog: document.getElementById('new-task-dialog'),
    newTaskCancel: document.getElementById('new-task-cancel'),
    titleField: document.getElementById('field-title'),
    form: document.getElementById('task-form'),
    submitButton: document.querySelector('#task-form [type="submit"]'),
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
  var currentView = null;
  // Incremented on every route change; a render that finishes after a newer one started is dropped.
  var renderId = 0;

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
    setCurrentNav(name);

    // Moving between months keeps focus on the clicked control; the heading is aria-live.
    var stayingInCalendar = name === 'calendar' && currentView === 'calendar';
    // Focus stays in the new task pop-up while it is open over the list.
    if (!isFirstRender && !stayingInCalendar && !els.newTaskDialog.open) {
      var heading = views[name].querySelector('h1');
      if (heading) heading.focus();
    }
    isFirstRender = false;
    currentView = name;
  }

  function setCurrentNav(viewName) {
    [[els.navList, 'list'], [els.navCalendar, 'calendar']].forEach(function (pair) {
      if (pair[1] === viewName) {
        pair[0].setAttribute('aria-current', 'page');
      } else {
        pair[0].removeAttribute('aria-current');
      }
    });
  }

  // Runs load() and resolves to its result, or to null when a newer route has started since.
  function loadForRender(load) {
    var id = ++renderId;
    els.main.setAttribute('aria-busy', 'true');
    return load().then(function (result) {
      if (id !== renderId) return null;
      els.main.removeAttribute('aria-busy');
      return result;
    });
  }

  // ---------- Routing ----------

  function route() {
    var hash = location.hash || '#/';
    var detailMatch = hash.match(/^#\/task\/(.+)$/);
    var calendarMatch = hash.match(/^#\/calendar(?:\/(.*))?$/);

    if (hash !== '#/new' && els.newTaskDialog.open) {
      els.newTaskDialog.close();
    }

    if (hash === '#/new') {
      renderList();
      openNewTaskDialog();
    } else if (calendarMatch) {
      renderCalendar(calendarMatch[1]);
    } else if (detailMatch) {
      renderDetail(decodeURIComponent(detailMatch[1]));
    } else {
      renderList();
    }
  }

  // ---------- List view ----------

  function renderList() {
    return loadForRender(window.TaskService.list).then(function (result) {
      if (result) showList(result);
    });
  }

  function showList(result) {
    var tasks = result.ok ? result.tasks : [];
    els.rows.textContent = '';

    if (!result.ok) notify(result.errors[0], 'error');

    if (tasks.length === 0) {
      els.table.hidden = true;
      els.emptyMessage.textContent = result.ok ? 'No tasks yet' : LOAD_ERROR;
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
    del.setAttribute('data-title', task.title);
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
    if (els.submitButton.disabled) return;
    clearFormErrors();

    var f = els.form.elements;
    els.submitButton.disabled = true;
    window.TaskService.create({
      title: f.title.value,
      date: f.date.value,
      description: f.description.value,
      status: f.status.value
    }).then(function (result) {
      els.submitButton.disabled = false;

      if (!result.ok) {
        showFormErrors(result.errors, result.fields);
        return;
      }

      resetForm();
      navigate('#/');
      els.newTaskDialog.close();
      notify('Task created', 'success');
    });
  }

  // ---------- Calendar view ----------

  function renderCalendar(requestedMonth) {
    var calendar = window.TaskCalendar;
    var monthKey = requestedMonth;
    if (!calendar.isValidMonth(monthKey)) {
      monthKey = calendar.currentMonth();
      if (requestedMonth !== undefined) history.replaceState(null, '', '#/calendar');
    }

    return loadForRender(function () {
      return window.TaskService.listInMonth(monthKey);
    }).then(function (result) {
      if (result) showCalendar(monthKey, result);
    });
  }

  function showCalendar(monthKey, result) {
    var calendar = window.TaskCalendar;
    var label = calendar.monthLabel(monthKey);
    els.calendarHeading.textContent = label;
    els.calendarCaption.textContent = label;
    els.calendarPrev.href = '#/calendar/' + calendar.addMonths(monthKey, -1);
    els.calendarNext.href = '#/calendar/' + calendar.addMonths(monthKey, 1);

    if (!result.ok) notify(result.errors[0], 'error');

    var tasksByDate = {};
    var tasks = result.ok ? result.tasks : [];
    tasks.forEach(function (task) {
      (tasksByDate[task.date] = tasksByDate[task.date] || []).push(task);
    });

    var todayDate = calendar.today();
    els.calendarWeeks.textContent = '';
    calendar.buildMonth(monthKey).forEach(function (week) {
      var tr = el('tr');
      week.forEach(function (day) {
        tr.appendChild(buildCalendarCell(day, day.inMonth ? tasksByDate[day.date] || [] : [], todayDate));
      });
      els.calendarWeeks.appendChild(tr);
    });

    els.calendarEmpty.textContent = result.ok ? 'No tasks this month' : LOAD_ERROR;
    els.calendarEmpty.hidden = tasks.length > 0;
    showView('calendar');
  }

  function buildCalendarCell(day, tasks, todayDate) {
    var td = el('td', 'calendar__cell');
    td.setAttribute('data-date', day.date);
    if (!day.inMonth) td.classList.add('calendar__cell--outside');
    if (tasks.length === 0) td.classList.add('calendar__cell--empty');
    if (day.date === todayDate) {
      td.classList.add('calendar__cell--today');
      td.setAttribute('aria-current', 'date');
    }

    var dayLabel = el('span', 'calendar__day');
    dayLabel.appendChild(el('span', 'calendar__weekday', day.weekday.short + ' '));
    dayLabel.appendChild(document.createTextNode(String(day.day)));
    td.appendChild(dayLabel);

    if (tasks.length > 0) {
      var list = el('ul', 'calendar__tasks');
      tasks.forEach(function (task) {
        var item = el('li', 'calendar__task ' + statusClass(task.status).replace('status ', ''));
        var link = el('a', null, task.title);
        link.href = '#/task/' + encodeURIComponent(task.id);
        link.title = task.title + ' (' + task.status + ')';
        item.appendChild(link);
        item.appendChild(el('span', 'visually-hidden', ', ' + task.status));
        list.appendChild(item);
      });
      td.appendChild(list);
    }
    return td;
  }

  function buildCalendarStatics() {
    window.TaskCalendar.WEEKDAYS.forEach(function (weekday) {
      var th = el('th');
      th.scope = 'col';
      var abbr = el('abbr', null, weekday.short);
      abbr.title = weekday.long;
      th.appendChild(abbr);
      els.calendarWeekdays.appendChild(th);
    });

    window.TaskService.STATUSES.forEach(function (status) {
      var item = el('li', 'calendar-legend__item');
      var swatch = el('span', 'calendar-legend__swatch ' + statusClass(status).replace('status ', ''));
      swatch.setAttribute('aria-hidden', 'true');
      item.appendChild(swatch);
      item.appendChild(el('span', null, status));
      els.calendarLegend.appendChild(item);
    });
  }

  // ---------- Detail view ----------

  function renderDetail(id) {
    return loadForRender(function () {
      return window.TaskService.get(id);
    }).then(function (result) {
      if (!result) return;
      if (!result.ok || !result.task) {
        navigate('#/');
        notify(result.ok ? 'Task not found' : result.errors[0], 'error');
        return;
      }
      showDetail(result.task);
    });
  }

  function showDetail(task) {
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
    els.detailDelete.setAttribute('data-title', task.title);
    els.detailDelete.setAttribute('aria-label', 'Delete task ' + task.title);
    showView('detail');
  }

  // ---------- Delete ----------

  // The title comes from the rendered button, so no extra request is needed to confirm.
  function deleteTask(button) {
    if (button.disabled) return;
    var id = button.getAttribute('data-id');
    var title = button.getAttribute('data-title');

    var confirmed = window.confirm('Delete task "' + title + '"? This cannot be undone.');
    if (!confirmed) return;

    button.disabled = true;
    window.TaskService.remove(id).then(function (result) {
      button.disabled = false;
      if (!result.ok) {
        notify(result.errors[0], 'error');
        return;
      }
      navigate('#/');
      notify('Task deleted', 'success');
    });
  }

  // ---------- Init ----------

  function init() {
    window.TaskService.STATUSES.forEach(function (status) {
      var option = el('option', null, status);
      option.value = status;
      els.statusSelect.appendChild(option);
    });
    resetForm();
    buildCalendarStatics();

    els.form.addEventListener('submit', onSubmit);
    els.newTaskDialog.addEventListener('close', onNewTaskDialogClose);
    els.newTaskCancel.addEventListener('click', function () {
      els.newTaskDialog.close();
    });

    els.rows.addEventListener('click', function (event) {
      var button = event.target.closest('[data-action="delete"]');
      if (button) deleteTask(button);
    });

    els.detailDelete.addEventListener('click', function () {
      deleteTask(els.detailDelete);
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
