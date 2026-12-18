// Pure month/date helpers for the calendar view. Dates are 'YYYY-MM-DD' strings and months
// are 'YYYY-MM' keys; arithmetic uses Date.UTC so time zones never shift a day.
(function () {
  'use strict';

  var MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // Weeks start on Sunday.
  var WEEKDAYS = [
    { short: 'Sun', long: 'Sunday' },
    { short: 'Mon', long: 'Monday' },
    { short: 'Tue', long: 'Tuesday' },
    { short: 'Wed', long: 'Wednesday' },
    { short: 'Thu', long: 'Thursday' },
    { short: 'Fri', long: 'Friday' },
    { short: 'Sat', long: 'Saturday' }
  ];

  var DAY_MS = 24 * 60 * 60 * 1000;

  function pad(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function isValidMonth(key) {
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(key)) && Number(key.slice(0, 4)) >= 1000;
  }

  function parseMonth(key) {
    return { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) };
  }

  function currentMonth(now) {
    var d = now || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1);
  }

  function today(now) {
    var d = now || new Date();
    return currentMonth(d) + '-' + pad(d.getDate());
  }

  function addMonths(key, n) {
    var m = parseMonth(key);
    var index = m.year * 12 + (m.month - 1) + n;
    return Math.floor(index / 12) + '-' + pad((index % 12) + 1);
  }

  function monthLabel(key) {
    var m = parseMonth(key);
    return MONTH_NAMES[m.month - 1] + ' ' + m.year;
  }

  function utcDateString(time) {
    var d = new Date(time);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  function buildMonth(key) {
    var m = parseMonth(key);
    var first = Date.UTC(m.year, m.month - 1, 1);
    var daysInMonth = new Date(Date.UTC(m.year, m.month, 0)).getUTCDate();
    var leading = new Date(first).getUTCDay();
    var totalCells = Math.ceil((leading + daysInMonth) / 7) * 7;
    var start = first - leading * DAY_MS;

    var weeks = [];
    for (var i = 0; i < totalCells; i++) {
      if (i % 7 === 0) weeks.push([]);
      var time = start + i * DAY_MS;
      var date = utcDateString(time);
      weeks[weeks.length - 1].push({
        date: date,
        day: new Date(time).getUTCDate(),
        weekday: WEEKDAYS[i % 7],
        inMonth: date.slice(0, 7) === key
      });
    }
    return weeks;
  }

  window.TaskCalendar = {
    WEEKDAYS: WEEKDAYS,
    isValidMonth: isValidMonth,
    currentMonth: currentMonth,
    today: today,
    addMonths: addMonths,
    monthLabel: monthLabel,
    buildMonth: buildMonth
  };
})();
