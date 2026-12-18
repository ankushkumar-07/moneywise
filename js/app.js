/*
 * MoneyWise app: connects the page to the logic in logic.js.
 * State lives in one object, every change goes through commit() which saves it
 * and redraws the whole page, so totals, chart, progress and alerts never go stale.
 */
(function () {
  'use strict';

  var L = window.MWLogic;
  var S = window.MWStorage;
  var C = window.MWChart;

  var PAGE_SIZE = 50;
  var TYPE_LABEL = { in: 'Money in', out: 'Money out' };
  var MILESTONE_NAMES = { 25: 'Quarter way', 50: 'Halfway', 75: 'Almost there', 100: 'Goal reached' };

  /* ---------- Tiny helpers ---------- */

  function $(selector) { return document.querySelector(selector); }

  function h(tag, props, children) {
    var el = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  var ICONS = {
    check: 'M5 12.5l4.5 4.5L19 7.5',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
    warn: 'M12 4l9 16H3zM12 10v4M12 17h.01',
    danger: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6',
    edit: 'M4 20l4-1 11-11-3-3L5 16zM14 7l3 3',
    trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6',
    flame: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z',
    lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z',
    trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8M10 17h4'
  };

  function icon(name) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICONS[name]);
    svg.appendChild(path);
    return svg;
  }

  function clear(el) { el.textContent = ''; }
  function money(n) { return L.formatINR(n); }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function today() { return L.todayISO(); }

  /* ---------- State ---------- */

  var state = L.sanitizeState(S.load());

  var ui = {
    editingId: null,
    goalFormOpen: false,
    visible: PAGE_SIZE,
    filter: { type: 'all', category: 'all', from: '', to: '', query: '' },
    reportPeriod: '7d',
    reportOpen: {},
    lastDay: today()
  };

  function commit() {
    var saved = S.save(state);
    $('#storage-warning').hidden = saved;
    render();
  }

  /* ---------- Toasts and confirm dialog ---------- */

  function toast(message) {
    var region = $('#toast-region');
    var el = h('div', { class: 'toast', text: message });
    region.appendChild(el);
    while (region.children.length > 3) region.removeChild(region.firstChild);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3000);
  }

  function confirmDialog(opts) {
    var dialog = $('#confirm');
    if (typeof dialog.showModal !== 'function') {
      return Promise.resolve(window.confirm(opts.title + '\n' + opts.text));
    }
    $('#confirm-title').textContent = opts.title;
    $('#confirm-text').textContent = opts.text;
    $('#confirm-ok').textContent = opts.okLabel;
    $('#confirm-cancel').textContent = opts.cancelLabel || 'Keep it';
    return new Promise(function (resolve) {
      function done() {
        dialog.removeEventListener('close', done);
        resolve(dialog.returnValue === 'ok');
      }
      dialog.returnValue = '';
      dialog.addEventListener('close', done);
      dialog.showModal();
    });
  }

  /* ---------- Rendering: totals and goal ---------- */

  function renderTotals(tot) {
    $('#t-received').textContent = money(tot.received);
    $('#t-spent').textContent = money(tot.spent);
    var bal = $('#t-balance');
    bal.textContent = money(tot.balance);
    bal.classList.toggle('is-negative', tot.balance < 0);
  }

  function renderGoal(gp) {
    var view = $('#goal-view');
    var form = $('#goal-form');
    clear(view);
    var hasGoal = gp.status !== 'none';

    form.hidden = hasGoal && !ui.goalFormOpen;
    $('#goal-cancel').hidden = !hasGoal;
    $('#goal-remove').hidden = !hasGoal;
    $('#goal-form-title').textContent = hasGoal ? 'Edit your goal' : 'Set your savings goal';
    $('#goal').classList.toggle('is-empty', !hasGoal);

    if (!hasGoal) {
      view.appendChild(h('h2', { id: 'goal-title', class: 'hero-title', text: 'Save for something that matters' }));
      view.appendChild(h('p', { class: 'hero-lede', text: 'Pick a target and a date. MoneyWise works out how much to save each day.' }));
      view.appendChild(h('button', { type: 'button', class: 'btn btn-light', id: 'btn-sample-hero', text: 'Try it with sample data' }));
      return;
    }

    var state2 = gp.status;
    var head = h('div', { class: 'hero-head' }, [
      h('div', { class: 'hero-titles' }, [
        h('h2', { id: 'goal-title', class: 'hero-title', text: gp.name }),
        h('p', { class: 'hero-date', text: 'by ' + L.formatDate(state.goal.date) })
      ]),
      h('button', { type: 'button', class: 'link-btn', id: 'goal-edit', text: 'Edit goal' })
    ]);

    var amount = h('p', { class: 'hero-amount' }, [
      h('span', { class: 'hero-big', text: money(gp.saved) }),
      h('span', { class: 'hero-of', text: ' saved of ' + money(gp.target) })
    ]);

    var pct = Math.max(0, Math.min(100, gp.percent));
    var track = h('div', {
      class: 'track' + (state2 === 'reached' ? ' is-complete' : ''),
      role: 'progressbar',
      'aria-labelledby': 'goal-title',
      'aria-valuemin': 0,
      'aria-valuemax': 100,
      'aria-valuenow': gp.percentLabel,
      'aria-valuetext': money(gp.saved) + ' saved of ' + money(gp.target) + ', ' + gp.percentLabel + ' percent'
    });
    var fill = h('div', { class: 'track-fill' });
    fill.style.width = pct + '%';
    track.appendChild(fill);
    [25, 50, 75].forEach(function (m) {
      var tick = h('span', { class: 'track-tick' + (pct >= m ? ' is-passed' : ''), 'aria-hidden': 'true' });
      tick.style.left = m + '%';
      track.appendChild(tick);
    });
    var coin = h('span', { class: 'track-coin', 'aria-hidden': 'true' });
    coin.style.left = pct + '%';
    track.appendChild(coin);

    var meta = h('p', { class: 'hero-meta' });
    meta.appendChild(h('span', { class: 'hero-pct', text: gp.percentLabel + '%' }));
    if (state2 === 'reached') {
      meta.appendChild(h('span', { text: 'Goal reached. Well done!' }));
    } else {
      meta.appendChild(h('span', { text: money(gp.remaining) + ' to go' }));
      if (state2 === 'active') meta.appendChild(h('span', { text: plural(gp.daysLeft, 'day') + ' left' }));
      else if (state2 === 'due-today') meta.appendChild(h('span', { class: 'hero-flag', text: 'Goal date is today' }));
      else meta.appendChild(h('span', { class: 'hero-flag', text: 'Goal date passed ' + plural(-gp.daysLeft, 'day') + ' ago' }));
    }

    view.appendChild(head);
    view.appendChild(amount);
    view.appendChild(track);
    view.appendChild(meta);
  }

  /* ---------- Rendering: alerts, chart, extras ---------- */

  function renderAlerts(t) {
    var list = $('#alerts-list');
    clear(list);
    var LEVEL_ICON = { good: 'check', info: 'info', warn: 'warn', danger: 'danger' };
    var LEVEL_WORD = { good: 'Good news: ', info: 'Tip: ', warn: 'Heads up: ', danger: 'Warning: ' };
    L.buildAlerts(state, t).forEach(function (a, i) {
      list.appendChild(h('li', { class: 'alert alert-' + a.level + (i === 0 ? ' alert-lead' : ''), 'data-alert': a.id }, [
        h('span', { class: 'alert-icon' }, [icon(LEVEL_ICON[a.level])]),
        h('p', { class: 'alert-text' }, [h('span', { class: 'sr-only', text: LEVEL_WORD[a.level] }), a.text])
      ]));
    });
  }

  function renderChart(tot) {
    C.renderDonut($('#chart-view'), L.spendingByCategory(state.entries), tot.spent, {
      money: money,
      percent: L.percentLabel
    });
  }

  function renderExtras(t, gp) {
    // Budget
    var bv = $('#budget-view');
    clear(bv);
    var bs = L.budgetStatus(state.budget, L.monthSpending(state.entries, t), t);
    $('#budget-clear').hidden = !state.budget;
    if (bs.status === 'none') {
      bv.appendChild(h('p', { class: 'muted', text: 'Set a budget for this month and MoneyWise tracks how much of it you have used.' }));
    } else {
      var bar = h('div', {
        class: 'meter meter-' + bs.status,
        role: 'progressbar',
        'aria-label': 'Monthly budget used',
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': Math.min(bs.percentLabel, 100),
        'aria-valuetext': money(bs.spent) + ' of ' + money(bs.budget) + ' used'
      });
      var fill = h('div', { class: 'meter-fill' });
      fill.style.width = bs.percent + '%';
      bar.appendChild(fill);
      bv.appendChild(h('p', { class: 'budget-line' }, [
        h('strong', { text: money(bs.spent) }),
        ' of ' + money(bs.budget) + ' spent this month'
      ]));
      bv.appendChild(bar);
      bv.appendChild(h('p', { class: 'muted', text: bs.status === 'over'
        ? money(bs.over) + ' over budget.'
        : money(bs.remaining) + ' left for the next ' + plural(bs.daysLeft, 'day') + '.' }));
    }

    // Streak
    var sv = $('#streak-view');
    clear(sv);
    if (!state.entries.length) {
      sv.appendChild(h('p', { class: 'muted', text: 'Add your first entry to start a streak of days without spending.' }));
    } else {
      var days = L.noSpendStreak(state.entries, t);
      sv.appendChild(h('div', { class: 'streak' + (days > 0 ? ' is-on' : '') }, [
        icon('flame'),
        h('p', { class: 'streak-text' }, [
          h('strong', { text: plural(days, 'day') }),
          days > 0 ? ' without spending' : ' so far. You spent today, so the streak restarts tomorrow.'
        ])
      ]));
    }

    // Milestones
    var badges = $('#badges');
    clear(badges);
    L.milestones(gp).forEach(function (m) {
      badges.appendChild(h('li', { class: 'badge' + (m.reached ? ' is-earned' : '') }, [
        icon(m.reached ? 'trophy' : 'lock'),
        h('span', { class: 'badge-mark', text: m.mark + '%' }),
        h('span', { class: 'badge-name', text: MILESTONE_NAMES[m.mark] }),
        h('span', { class: 'sr-only', text: m.reached ? ' (earned)' : ' (locked)' })
      ]));
    });
  }

  /* ---------- Rendering: spending report (7 days, 30 days, this month) ---------- */

  var DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var PERIOD_WORD = { '7d': 'last 7 days', '30d': 'last 30 days', 'month': 'this month so far' };
  var PREV_WORD = { '7d': 'the 7 days before', '30d': 'the 30 days before', 'month': 'the same number of days before' };

  function shortDate(str) {
    var p = L.parseISO(str);
    return p.d + ' ' + L.formatDate(str).split(' ')[1];
  }
  function dayName(str) { return DAY_NAMES[new Date(L.parseISO(str).t).getUTCDay()]; }

  // Short label above a bar so big amounts never overflow a narrow column (the full amount is in the screen-reader text).
  function barLabel(n) {
    if (n >= 10000000) return '\u20B9' + (n / 10000000).toFixed(1).replace(/\.0$/, '') + 'Cr';
    if (n >= 100000) return '\u20B9' + (n / 100000).toFixed(1).replace(/\.0$/, '') + 'L';
    if (n >= 10000) return '\u20B9' + (n / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return money(n).replace(/\.00$/, '');
  }

  function renderReport(t) {
    var r = L.spendingReport(state.entries, ui.reportPeriod, t);
    var view = $('#report-view');
    clear(view);
    $('#report-range').textContent = shortDate(r.from) + ' to ' + shortDate(r.to);
    Array.prototype.forEach.call(document.querySelectorAll('#report-tabs button'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-period') === ui.reportPeriod ? 'true' : 'false');
    });

    if (r.count === 0) {
      view.appendChild(h('p', { class: 'rempty', text: 'No spending in the ' + PERIOD_WORD[r.period] + ' yet. Add a "Money out" entry and it will show up here.' }));
      return;
    }

    view.appendChild(h('div', { class: 'rstats' }, [
      h('div', { class: 'rstat' }, [h('span', { class: 'rstat-label', text: 'Total spent' }), h('span', { class: 'rstat-value', 'data-r': 'total', text: money(r.total) })]),
      h('div', { class: 'rstat' }, [h('span', { class: 'rstat-label', text: 'Average a day' }), h('span', { class: 'rstat-value', 'data-r': 'avg', text: money(r.avgPerDay) })]),
      h('div', { class: 'rstat' }, [h('span', { class: 'rstat-label', text: 'Entries' }), h('span', { class: 'rstat-value', 'data-r': 'count', text: String(r.count) })])
    ]));

    var cmp;
    if (r.prevTotal === 0) cmp = [h('span', { text: 'You did not spend anything in ' + PREV_WORD[r.period] + '.' })];
    else if (r.change === 0) cmp = [h('span', { text: 'Same as ' + PREV_WORD[r.period] + ' (' + money(r.prevTotal) + ').' })];
    else cmp = [h('strong', { text: Math.abs(r.change) + '% ' + (r.change < 0 ? 'less' : 'more') }), h('span', { text: ' than ' + PREV_WORD[r.period] + ' (' + money(r.prevTotal) + ').' })];
    view.appendChild(h('p', { class: 'rcompare', 'data-r': 'compare' }, cmp));

    // Spending day by day
    var max = 0;
    r.byDay.forEach(function (d) { if (d.amount > max) max = d.amount; });
    var dense = r.days > 10;
    view.appendChild(h('h3', { class: 'rsub', text: 'Day by day' }));
    var bars = h('ul', { class: 'rbars' + (dense ? ' is-dense' : ''), 'aria-label': 'Spending for each day' });
    r.byDay.forEach(function (d) {
      var isPeak = r.peakDay && d.date === r.peakDay.date;
      var fill = h('span', { class: 'rbar-fill' });
      fill.style.height = max ? Math.round(d.amount / max * 82) + '%' : '0';
      bars.appendChild(h('li', { class: 'rbar' + (d.amount === 0 ? ' is-zero' : '') + (isPeak ? ' is-peak' : ''), 'data-date': d.date }, [
        dense ? null : h('span', { class: 'rbar-val', text: d.amount ? barLabel(d.amount) : '' }),
        fill,
        dense ? null : h('span', { class: 'rbar-day', text: dayName(d.date) }),
        h('span', { class: 'sr-only', text: dayName(d.date) + ' ' + shortDate(d.date) + ': ' + (d.amount ? money(d.amount) : 'nothing spent') })
      ]));
    });
    view.appendChild(bars);
    if (dense) view.appendChild(h('div', { class: 'raxis', 'aria-hidden': 'true' }, [
      h('span', { text: shortDate(r.from) }), h('span', { text: shortDate(r.to) })
    ]));
    if (r.peakDay) view.appendChild(h('p', { class: 'rcompare', 'data-r': 'peak', text: 'Highest day: ' + dayName(r.peakDay.date) + ' ' + shortDate(r.peakDay.date) + ', ' + money(r.peakDay.amount) + '.' }));

    // By category, with the items inside each category
    view.appendChild(h('h3', { class: 'rsub', text: 'By category (tap to see items)' }));
    var cats = h('ul', { class: 'rcats' });
    r.byCategory.forEach(function (c, i) {
      var key = r.period + '|' + c.category;
      var open = ui.reportOpen[key] === undefined ? i === 0 : ui.reportOpen[key];
      var meter = h('span');
      meter.style.width = Math.max(2, Math.round(c.share * 100)) + '%';
      meter.style.background = C.colorFor(c.category);
      var sw = h('span', { class: 'rcat-swatch', 'aria-hidden': 'true' });
      sw.style.background = C.colorFor(c.category);
      var det = h('details', { class: 'rcat', 'data-category': c.category, open: open }, [
        h('summary', {}, [
          sw,
          h('span', { class: 'rcat-name' }, [c.category, h('small', { text: c.count + (c.count === 1 ? ' entry' : ' entries') })]),
          h('span', { class: 'rcat-amt' }, [money(c.amount), h('small', { text: L.percentLabel(c.share) })]),
          h('span', { class: 'rcat-meter', 'aria-hidden': 'true' }, [meter])
        ]),
        h('ul', { class: 'ritems' }, c.items.map(function (it) {
          return h('li', { class: 'ritem' }, [
            h('span', { class: 'ritem-name' }, [it.name, h('small', { text: (it.count > 1 ? it.count + ' times, last on ' : 'on ') + shortDate(it.lastDate) })]),
            h('span', { class: 'ritem-amt', text: money(it.amount) })
          ]);
        }))
      ]);
      det.addEventListener('toggle', function () { ui.reportOpen[key] = det.open; });
      cats.appendChild(h('li', {}, [det]));
    });
    view.appendChild(cats);

    // Biggest items
    view.appendChild(h('h3', { class: 'rsub', text: 'Biggest items' }));
    view.appendChild(h('ol', { class: 'rtop', 'data-r': 'top' }, r.topItems.map(function (it, i) {
      return h('li', { class: 'ritem' }, [
        h('span', { class: 'ritem-left' }, [
          h('span', { class: 'rtop-rank', 'aria-hidden': 'true', text: String(i + 1) }),
          h('span', { class: 'ritem-name' }, [it.name, h('small', { text: it.category + (it.count > 1 ? ', ' + it.count + ' times' : '') })])
        ]),
        h('span', { class: 'ritem-amt', text: money(it.amount) })
      ]);
    })));
  }

  $('#report-tabs').addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-period]');
    if (!b) return;
    ui.reportPeriod = b.getAttribute('data-period');
    renderReport(today());
  });

  /* ---------- Rendering: filters and history ---------- */

  function fillCategoryFilter() {
    var sel = $('#flt-cat');
    var type = ui.filter.type;
    var current = ui.filter.category;
    clear(sel);
    sel.appendChild(h('option', { value: 'all', text: 'All categories' }));
    ['in', 'out'].forEach(function (tp) {
      if (type !== 'all' && type !== tp) return;
      var group = h('optgroup', { label: TYPE_LABEL[tp] });
      L.CATEGORIES[tp].forEach(function (c) { group.appendChild(h('option', { value: c, text: c })); });
      sel.appendChild(group);
    });
    var stillThere = Array.prototype.some.call(sel.options, function (o) { return o.value === current; });
    if (!stillThere) ui.filter.category = 'all';
    sel.value = ui.filter.category;
  }

  function activeFilters() {
    var f = ui.filter;
    var range = L.validateFilter(f);
    return {
      type: f.type,
      category: f.category,
      from: range.ok ? f.from : '',
      to: range.ok ? f.to : '',
      query: f.query
    };
  }

  function filtersAreOn() {
    var f = ui.filter;
    return f.type !== 'all' || f.category !== 'all' || f.from !== '' || f.to !== '' || L.cleanText(f.query) !== '';
  }

  function renderHistory() {
    var range = L.validateFilter(ui.filter);
    $('#flt-error').textContent = range.error;
    $('#flt-from').setAttribute('aria-invalid', range.ok ? 'false' : 'true');
    $('#flt-to').setAttribute('aria-invalid', range.ok ? 'false' : 'true');

    var total = state.entries.length;
    var sorted = L.sortNewestFirst(state.entries);
    var shown = L.filterEntries(sorted, activeFilters());
    var list = $('#history-list');
    clear(list);

    $('#history-count').textContent = total ? plural(total, 'entry').replace('entrys', 'entries') : '';

    var summary = $('#history-summary');
    if (!total) {
      summary.textContent = '';
      list.appendChild(h('li', { class: 'empty-state' }, [
        h('p', { class: 'empty-title', text: 'No entries yet' }),
        h('p', { class: 'empty-text', text: 'Add your first entry using the form, or load sample data to see how MoneyWise works.' }),
        h('button', { type: 'button', class: 'btn btn-primary btn-small', id: 'btn-sample-empty', text: 'Load sample data' })
      ]));
      $('#show-more-wrap').hidden = true;
      return;
    }

    if (!shown.length) {
      summary.textContent = 'Showing 0 of ' + plural(total, 'entry').replace('entrys', 'entries') + '.';
      list.appendChild(h('li', { class: 'empty-state' }, [
        h('p', { class: 'empty-title', text: 'No entries match' }),
        h('p', { class: 'empty-text', text: 'Try a different search or clear the filters.' }),
        h('button', { type: 'button', class: 'btn btn-ghost btn-small', id: 'btn-clear-empty', text: 'Clear filters' })
      ]));
      $('#show-more-wrap').hidden = true;
      return;
    }

    if (filtersAreOn()) {
      var tt = L.totals(shown);
      summary.textContent = 'Showing ' + shown.length + ' of ' + total + '. Received ' + money(tt.received) + ', spent ' + money(tt.spent) + '.';
    } else {
      summary.textContent = 'Newest first.';
    }

    shown.slice(0, ui.visible).forEach(function (e) { list.appendChild(entryRow(e)); });
    $('#show-more-wrap').hidden = shown.length <= ui.visible;
  }

  var MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function entryRow(e) {
    var p = L.parseISO(e.date);
    var sign = e.type === 'in' ? '+' : '\u2212';
    var description = e.category + ', ' + money(e.amount) + ', ' + L.formatDate(e.date);
    var li = h('li', { class: 'entry entry-' + e.type + (e.id === ui.editingId ? ' is-editing' : ''), 'data-id': e.id }, [
      h('div', { class: 'entry-date' }, [
        h('span', { class: 'entry-day', text: String(p.d) }),
        h('span', { class: 'entry-mon', text: MONTH_SHORT[p.m - 1] + ' ' + p.y })
      ]),
      h('div', { class: 'entry-main' }, [
        h('span', { class: 'entry-cat', text: e.category }),
        e.note ? h('span', { class: 'entry-note', text: e.note }) : null
      ]),
      h('p', { class: 'entry-amount' }, [
        h('span', { class: 'sr-only', text: TYPE_LABEL[e.type] + ' ' }),
        sign + money(e.amount)
      ]),
      h('div', { class: 'entry-actions' }, [
        h('button', { type: 'button', class: 'icon-btn', 'data-action': 'edit', 'aria-label': 'Edit ' + description }, [icon('edit'), h('span', { text: 'Edit' })]),
        h('button', { type: 'button', class: 'icon-btn icon-btn-danger', 'data-action': 'delete', 'aria-label': 'Delete ' + description }, [icon('trash'), h('span', { text: 'Delete' })])
      ])
    ]);
    return li;
  }

  /* ---------- Master render ---------- */

  function render() {
    var t = today();
    var tot = L.totals(state.entries);
    var gp = L.goalProgress(state.goal, tot.balance, t);

    renderTotals(tot);
    renderGoal(gp);
    renderAlerts(t);
    renderChart(tot);
    renderReport(t);
    renderExtras(t, gp);
    renderHistory();
    syncDateLimits(t);
  }

  function syncDateLimits(t) {
    var date = $('#f-date');
    date.max = t;
    date.min = L.MIN_DATE;
    if (!date.value) date.value = t;
    $('#flt-from').max = t;
    $('#flt-to').max = t;
    $('#g-date').min = L.addDays(t, 1);
  }

  /* ---------- Entry form (F1, F3) ---------- */

  var entryForm = $('#entry-form');
  var ENTRY_FIELDS = [
    { key: 'type', input: null, error: '#err-type' },
    { key: 'date', input: '#f-date', error: '#err-date' },
    { key: 'category', input: '#f-category', error: '#err-category' },
    { key: 'amount', input: '#f-amount', error: '#err-amount' },
    { key: 'note', input: '#f-note', error: '#err-note' }
  ];

  function currentType() {
    return entryForm.elements.type.value || 'out';
  }

  function fillCategoryOptions(selected) {
    var sel = $('#f-category');
    var type = currentType();
    clear(sel);
    sel.appendChild(h('option', { value: '', text: 'Choose a category' }));
    L.CATEGORIES[type].forEach(function (c) { sel.appendChild(h('option', { value: c, text: c })); });
    sel.value = L.CATEGORIES[type].indexOf(selected) !== -1 ? selected : '';
  }

  function showFieldError(field, message) {
    $(field.error).textContent = message || '';
    if (field.input) {
      if (message) $(field.input).setAttribute('aria-invalid', 'true');
      else $(field.input).removeAttribute('aria-invalid');
    }
  }

  function clearEntryErrors() {
    ENTRY_FIELDS.forEach(function (f) { showFieldError(f, ''); });
  }

  function readEntryForm() {
    return {
      date: $('#f-date').value,
      type: entryForm.elements.type.value,
      category: $('#f-category').value,
      amount: $('#f-amount').value,
      note: $('#f-note').value
    };
  }

  function resetEntryForm() {
    ui.editingId = null;
    clearEntryErrors();
    $('#f-amount').value = '';
    $('#f-note').value = '';
    $('#f-category').value = '';
    $('#form-title').textContent = 'Add an entry';
    $('#entry-submit').textContent = 'Add entry';
    $('#entry-cancel').hidden = true;
    $('#edit-banner').hidden = true;
    $('#add').classList.remove('is-editing');
  }

  function startEdit(id) {
    var e = state.entries.filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    ui.editingId = id;
    clearEntryErrors();
    entryForm.elements.type.value = e.type;
    fillCategoryOptions(e.category);
    $('#f-date').value = e.date;
    $('#f-amount').value = String(e.amount);
    $('#f-note').value = e.note;
    $('#form-title').textContent = 'Edit entry';
    $('#entry-submit').textContent = 'Save changes';
    $('#entry-cancel').hidden = false;
    var banner = $('#edit-banner');
    banner.textContent = 'Editing ' + e.category + ' (' + money(e.amount) + ') from ' + L.formatDate(e.date) + '. Change anything, then save.';
    banner.hidden = false;
    $('#add').classList.add('is-editing');
    renderHistory();
    $('#add').scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    $('#f-amount').focus({ preventScroll: true });
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function cancelEdit() {
    var type = currentType();
    resetEntryForm();
    entryForm.elements.type.value = type;
    fillCategoryOptions('');
    $('#f-date').value = today();
    renderHistory();
  }

  entryForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var result = L.validateEntry(readEntryForm(), today());
    if (!result.ok) {
      var firstBad = null;
      ENTRY_FIELDS.forEach(function (f) {
        showFieldError(f, result.errors[f.key]);
        if (result.errors[f.key] && !firstBad) firstBad = f;
      });
      var target = firstBad.input ? $(firstBad.input) : entryForm.querySelector('input[name="type"]');
      target.focus();
      return;
    }

    clearEntryErrors();
    var v = result.value;
    if (ui.editingId) {
      var existing = state.entries.filter(function (x) { return x.id === ui.editingId; })[0];
      if (existing) {
        existing.date = v.date;
        existing.type = v.type;
        existing.category = v.category;
        existing.amount = v.amount;
        existing.note = v.note;
      }
      var keepType = v.type;
      resetEntryForm();
      entryForm.elements.type.value = keepType;
      fillCategoryOptions('');
      $('#f-date').value = today();
      commit();
      toast('Entry updated');
    } else {
      state.entries.push({ id: L.uid(), date: v.date, type: v.type, category: v.category, amount: v.amount, note: v.note, createdAt: Date.now() });
      $('#f-amount').value = '';
      $('#f-note').value = '';
      $('#f-category').value = '';
      ui.visible = PAGE_SIZE;
      commit();
      toast((v.type === 'in' ? 'Money in' : 'Money out') + ' of ' + money(v.amount) + ' added');
    }
  });

  entryForm.addEventListener('change', function (ev) {
    if (ev.target.name === 'type') {
      fillCategoryOptions($('#f-category').value);
      showFieldError(ENTRY_FIELDS[0], '');
      showFieldError(ENTRY_FIELDS[2], '');
    }
  });

  ENTRY_FIELDS.forEach(function (f) {
    if (!f.input) return;
    var input = $(f.input);
    input.addEventListener('input', function () { showFieldError(f, ''); });
    input.addEventListener('change', function () { showFieldError(f, ''); });
  });

  $('#entry-cancel').addEventListener('click', cancelEdit);

  /* ---------- Goal form (F5) ---------- */

  var goalForm = $('#goal-form');
  var GOAL_FIELDS = [
    { key: 'name', input: '#g-name', error: '#err-g-name' },
    { key: 'target', input: '#g-target', error: '#err-g-target' },
    { key: 'date', input: '#g-date', error: '#err-g-date' }
  ];

  function openGoalForm() {
    ui.goalFormOpen = true;
    GOAL_FIELDS.forEach(function (f) { showFieldError(f, ''); });
    if (state.goal) {
      $('#g-name').value = state.goal.name;
      $('#g-target').value = String(state.goal.target);
      $('#g-date').value = state.goal.date;
    }
    render();
    $('#g-name').focus();
  }

  function closeGoalForm() {
    ui.goalFormOpen = false;
    GOAL_FIELDS.forEach(function (f) { showFieldError(f, ''); });
    render();
  }

  goalForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var result = L.validateGoal({
      name: $('#g-name').value,
      target: $('#g-target').value,
      date: $('#g-date').value
    }, today());
    if (!result.ok) {
      var firstBad = null;
      GOAL_FIELDS.forEach(function (f) {
        showFieldError(f, result.errors[f.key]);
        if (result.errors[f.key] && !firstBad) firstBad = f;
      });
      $(firstBad.input).focus();
      return;
    }
    state.goal = result.value;
    ui.goalFormOpen = false;
    commit();
    toast('Goal saved');
  });

  GOAL_FIELDS.forEach(function (f) {
    $(f.input).addEventListener('input', function () { showFieldError(f, ''); });
  });

  $('#goal-cancel').addEventListener('click', closeGoalForm);

  $('#goal-remove').addEventListener('click', function () {
    confirmDialog({
      title: 'Remove this goal?',
      text: 'Your entries stay. You can set a new goal any time.',
      okLabel: 'Remove goal'
    }).then(function (yes) {
      if (!yes) return;
      state.goal = null;
      ui.goalFormOpen = false;
      $('#g-name').value = '';
      $('#g-target').value = '';
      $('#g-date').value = '';
      commit();
      toast('Goal removed');
    });
  });

  $('#goal-view').addEventListener('click', function (ev) {
    if (ev.target.closest('#goal-edit')) openGoalForm();
    if (ev.target.closest('#btn-sample-hero')) loadSample();
  });

  /* ---------- Budget (bonus) ---------- */

  $('#budget-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = $('#b-amount');
    var res = L.parseAmount(input.value, { empty: 'Enter a monthly budget, like 1200.' });
    $('#err-budget').textContent = res.ok ? '' : res.error;
    if (!res.ok) { input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
    input.removeAttribute('aria-invalid');
    state.budget = res.value;
    commit();
    toast('Monthly budget set to ' + money(res.value));
  });

  $('#b-amount').addEventListener('input', function () {
    $('#err-budget').textContent = '';
    this.removeAttribute('aria-invalid');
  });

  $('#budget-clear').addEventListener('click', function () {
    state.budget = null;
    $('#b-amount').value = '';
    $('#err-budget').textContent = '';
    commit();
    toast('Budget cleared');
  });

  /* ---------- History: filter, search, edit, delete (F3, F4) ---------- */

  function onFilterChange() {
    ui.visible = PAGE_SIZE;
    renderHistory();
  }

  $('#flt-q').addEventListener('input', function () { ui.filter.query = this.value; onFilterChange(); });
  $('#flt-type').addEventListener('change', function () {
    ui.filter.type = this.value;
    fillCategoryFilter();
    onFilterChange();
  });
  $('#flt-cat').addEventListener('change', function () { ui.filter.category = this.value; onFilterChange(); });
  $('#flt-from').addEventListener('change', function () { ui.filter.from = this.value; onFilterChange(); });
  $('#flt-to').addEventListener('change', function () { ui.filter.to = this.value; onFilterChange(); });
  $('#filters').addEventListener('submit', function (ev) { ev.preventDefault(); });

  function clearFilters() {
    ui.filter = { type: 'all', category: 'all', from: '', to: '', query: '' };
    $('#flt-q').value = '';
    $('#flt-type').value = 'all';
    $('#flt-from').value = '';
    $('#flt-to').value = '';
    fillCategoryFilter();
    onFilterChange();
  }

  $('#flt-clear').addEventListener('click', clearFilters);

  $('#show-more').addEventListener('click', function () {
    ui.visible += PAGE_SIZE;
    renderHistory();
  });

  $('#history-list').addEventListener('click', function (ev) {
    if (ev.target.closest('#btn-sample-empty')) return loadSample();
    if (ev.target.closest('#btn-clear-empty')) return clearFilters();

    var btn = ev.target.closest('button[data-action]');
    if (!btn) return;
    var row = btn.closest('[data-id]');
    var id = row && row.getAttribute('data-id');
    if (btn.getAttribute('data-action') === 'edit') startEdit(id);
    if (btn.getAttribute('data-action') === 'delete') deleteEntry(id);
  });

  function deleteEntry(id) {
    var e = state.entries.filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    confirmDialog({
      title: 'Delete this entry?',
      text: e.category + ', ' + money(e.amount) + ', ' + L.formatDate(e.date) + (e.note ? ' (' + e.note + ')' : '') + '. This cannot be undone.',
      okLabel: 'Delete'
    }).then(function (yes) {
      if (!yes) return;
      state.entries = state.entries.filter(function (x) { return x.id !== id; });
      if (ui.editingId === id) cancelEdit();
      commit();
      toast('Entry deleted');
    });
  }

  /* ---------- Menu: sample data and reset ---------- */

  function closeMenu() { $('#menu').open = false; }

  function loadSample() {
    closeMenu();
    var hasData = state.entries.length > 0 || state.goal;
    var proceed = hasData
      ? confirmDialog({
          title: 'Replace your data with sample data?',
          text: 'This swaps your current entries and goal for a made-up student example.',
          okLabel: 'Load sample data',
          cancelLabel: 'Cancel'
        })
      : Promise.resolve(true);
    proceed.then(function (yes) {
      if (!yes) return;
      state = L.sanitizeState(L.sampleData(today()));
      afterBulkChange();
      commit();
      toast('Sample data loaded');
    });
  }

  function afterBulkChange() {
    ui.goalFormOpen = false;
    ui.visible = PAGE_SIZE;
    if (ui.editingId) cancelEdit();
    $('#b-amount').value = state.budget ? String(state.budget) : '';
    if (state.goal) {
      $('#g-name').value = state.goal.name;
      $('#g-target').value = String(state.goal.target);
      $('#g-date').value = state.goal.date;
    }
  }

  $('#btn-sample').addEventListener('click', loadSample);

  $('#btn-reset').addEventListener('click', function () {
    closeMenu();
    confirmDialog({
      title: 'Reset all data?',
      text: 'This deletes every entry, your goal and your budget from this browser. It cannot be undone.',
      okLabel: 'Reset everything',
      cancelLabel: 'Cancel'
    }).then(function (yes) {
      if (!yes) return;
      state = L.sanitizeState(null);
      S.clear();
      ['#g-name', '#g-target', '#g-date', '#b-amount'].forEach(function (s) { $(s).value = ''; });
      afterBulkChange();
      clearFilters();
      commit();
      toast('All data reset');
    });
  });

  document.addEventListener('click', function (ev) {
    var menu = $('#menu');
    if (menu.open && !menu.contains(ev.target)) menu.open = false;
  });

  /* ---------- Keep the page fresh ---------- */

  // Another tab changed the data.
  S.onExternalChange(function () {
    state = L.sanitizeState(S.load());
    afterBulkChange();
    render();
  });

  // The date can change while the page stays open (midnight, or the phone wakes up the next day).
  function refreshIfNewDay() {
    var t = today();
    if (t !== ui.lastDay) {
      var dateField = $('#f-date');
      if (!ui.editingId && dateField.value === ui.lastDay) dateField.value = t;
      ui.lastDay = t;
      render();
    }
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshIfNewDay(); });
  setInterval(refreshIfNewDay, 60000);

  /* ---------- Start ---------- */

  entryForm.elements.type.value = 'out';
  fillCategoryOptions('');
  fillCategoryFilter();
  $('#b-amount').value = state.budget ? String(state.budget) : '';
  if (state.goal) {
    $('#g-name').value = state.goal.name;
    $('#g-target').value = String(state.goal.target);
    $('#g-date').value = state.goal.date;
  }
  $('#f-date').value = today();
  $('#storage-warning').hidden = S.usable;
  render();
})();
