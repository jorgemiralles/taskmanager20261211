(function () {
  'use strict';

  var NOTIFY_MS = 3000;

  var views = {
    list: document.getElementById('view-list'),
    calendar: document.getElementById('view-calendar'),
    detail: document.getElementById('view-detail')
  };

  var els = {
    notification: document.getElementById('notification'),
    loadError: document.getElementById('load-error'),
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
    newTaskSubmit: document.getElementById('new-task-submit'),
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
  var currentView = null;
  var latestLoad = 0;
  var formSession = 0;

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
    if (!isFirstRender && !stayingInCalendar) {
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

  // ---------- Routing ----------

  function route() {
    var hash = location.hash || '#/';
    var detailMatch = hash.match(/^#\/task\/(.+)$/);
    var calendarMatch = hash.match(/^#\/calendar(?:\/(.*))?$/);

    if (hash !== '#/new' && els.newTaskDialog.open) {
      els.newTaskDialog.close();
    }

    // The pop-up opens at once; the list behind it follows when its data arrives.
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

  // Loads a view's data, then renders it. A response that arrives after the user has moved
  // on is ignored.
  async function loadThen(promise, onLoaded, onFailed) {
    var load = ++latestLoad;
    var data;
    var failed = false;
    try {
      data = await promise;
    } catch (e) {
      failed = true;
    }
    if (load !== latestLoad) return;

    els.loadError.textContent = failed ? 'Could not load tasks' : '';
    els.loadError.hidden = !failed;
    if (failed) {
      onFailed();
    } else {
      onLoaded(data);
    }
  }

  // ---------- List view ----------

  function renderList() {
    loadThen(window.TaskService.list(), showList, showListWithoutTasks);
  }

  function showListWithoutTasks() {
    els.rows.textContent = '';
    els.table.hidden = true;
    els.emptyMessage.hidden = true;
    showView('list');
  }

  function showList(tasks) {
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
    formSession++;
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
    els.newTaskSubmit.disabled = false;
    clearFormErrors();
  }

  async function onSubmit(event) {
    event.preventDefault();
    if (els.newTaskSubmit.disabled) return;
    clearFormErrors();
    els.newTaskSubmit.disabled = true;
    var session = formSession;

    var f = els.form.elements;
    var result = await window.TaskService.create({
      title: f.title.value,
      date: f.date.value,
      description: f.description.value,
      status: f.status.value
    });

    // The pop-up was closed (and maybe opened again) while the task was being saved.
    if (session !== formSession || !els.newTaskDialog.open) {
      if (result.ok) {
        notify('Task created', 'success');
        route();
      } else {
        notify(result.errors[0], 'error');
      }
      return;
    }

    els.newTaskSubmit.disabled = false;
    if (!result.ok) {
      showFormErrors(result.errors, result.fields);
      return;
    }

    resetForm();
    navigate('#/');
    els.newTaskDialog.close();
    notify('Task created', 'success');
  }

  // ---------- Calendar view ----------

  function renderCalendar(requestedMonth) {
    var calendar = window.TaskCalendar;
    var monthKey = requestedMonth;
    if (!calendar.isValidMonth(monthKey)) {
      monthKey = calendar.currentMonth();
      if (requestedMonth !== undefined) history.replaceState(null, '', '#/calendar');
    }

    loadThen(window.TaskService.listInMonth(monthKey), function (tasks) {
      showCalendar(monthKey, tasks);
      els.calendarEmpty.hidden = tasks.length > 0;
    }, function () {
      showCalendar(monthKey, []);
      els.calendarEmpty.hidden = true;
    });
  }

  function showCalendar(monthKey, tasks) {
    var calendar = window.TaskCalendar;
    var label = calendar.monthLabel(monthKey);
    els.calendarHeading.textContent = label;
    els.calendarCaption.textContent = label;
    els.calendarPrev.href = '#/calendar/' + calendar.addMonths(monthKey, -1);
    els.calendarNext.href = '#/calendar/' + calendar.addMonths(monthKey, 1);

    var tasksByDate = {};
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
    loadThen(window.TaskService.get(id), showDetail, showListWithoutTasks);
  }

  function showDetail(task) {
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
    els.detailDelete.setAttribute('data-title', task.title);
    els.detailDelete.setAttribute('aria-label', 'Delete task ' + task.title);
    showView('detail');
  }

  // ---------- Delete ----------

  async function deleteTask(button) {
    var title = button.getAttribute('data-title');
    if (!window.confirm('Delete task "' + title + '"? This cannot be undone.')) return;

    var removed;
    button.disabled = true;
    try {
      removed = await window.TaskService.remove(button.getAttribute('data-id'));
    } catch (e) {
      notify('Could not delete the task', 'error');
      return;
    } finally {
      button.disabled = false;
    }

    navigate('#/');
    if (removed) {
      notify('Task deleted', 'success');
    } else {
      notify('Task not found', 'error');
    }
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
