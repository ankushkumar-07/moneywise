/*
 * MoneyWise core logic.
 * Pure functions only: no DOM, no storage. Runs in the browser (window.MWLogic)
 * and in Node (require), so the same code is unit-tested in tests/logic.test.js.
 *
 * Money is handled in paise (integers) whenever amounts are added up,
 * so 0.1 + 0.2 style rounding errors never reach the screen.
 * Dates are plain "YYYY-MM-DD" strings in the user's local time zone.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MWLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- Constants ---------- */

  var MAX_AMOUNT = 10000000; // Rs 1 crore. Anything above is almost certainly a typo.
  var MIN_DATE = '2000-01-01';
  var NOTE_MAX = 80;
  var NAME_MAX = 40;
  var GOAL_MAX_DAYS = 3650; // goal date must be within 10 years

  var CATEGORIES = {
    in: ['Pocket money', 'Gift', 'Other income'],
    out: ['Food & snacks', 'Travel', 'Books', 'Entertainment', 'Shopping', 'Other']
  };

  // Categories whose name is plural, for "Books are 30%..." vs "Travel is 30%...".
  var PLURAL_CATEGORIES = { 'Food & snacks': true, 'Books': true };

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ---------- Dates ---------- */

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function todayISO(now) {
    var d = now || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // Returns {y, m, d, t} for a real calendar date, or null (e.g. "2026-02-30").
  function parseISO(str) {
    if (typeof str !== 'string') return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { y: y, m: mo, d: d, t: dt.getTime() };
  }

  function isValidDate(str) { return parseISO(str) !== null; }

  // Whole days from date a to date b (b - a). Negative if b is earlier.
  function daysBetween(a, b) {
    var pa = parseISO(a), pb = parseISO(b);
    return Math.round((pb.t - pa.t) / 86400000);
  }

  function addDays(str, n) {
    var p = parseISO(str);
    var dt = new Date(p.t + n * 86400000);
    return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
  }

  function daysInMonth(str) {
    var p = parseISO(str);
    return new Date(Date.UTC(p.y, p.m, 0)).getUTCDate();
  }

  // "2026-12-16" -> "16 Dec 2026"
  function formatDate(str) {
    var p = parseISO(str);
    if (!p) return '';
    return p.d + ' ' + MONTHS[p.m - 1] + ' ' + p.y;
  }

  /* ---------- Money ---------- */

  function toPaise(n) { return Math.round(n * 100); }

  // 1234567.5 -> "₹12,34,567.50" (Indian digit grouping). Whole rupees show no decimals.
  function formatINR(n) {
    var neg = n < 0;
    var p = Math.round(Math.abs(n) * 100);
    var rupees = Math.floor(p / 100), paise = p % 100;
    var s = String(rupees);
    var last3 = s.slice(-3), rest = s.slice(0, -3);
    if (rest) s = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
    if (paise) s += '.' + pad(paise);
    return (neg ? '-' : '') + '\u20B9' + s;
  }

  // "45%" style label. Never shows 0% for a real (tiny) share.
  function percentLabel(share) {
    var pct = Math.round(share * 100);
    if (pct === 0 && share > 0) return '<1%';
    return pct + '%';
  }

  /*
   * Parse what the user typed into an amount.
   * Accepts "150", "49.50", "1,200", "₹300". Rejects blank, negative, zero,
   * letters, more than 2 decimals, and unrealistically large numbers.
   */
  function parseAmount(input, messages) {
    var msg = messages || {};
    function fail(text) { return { ok: false, error: text }; }
    if (input === null || input === undefined) return fail(msg.empty || 'Enter an amount.');
    var s = String(input).trim().replace(/^\u20B9\s*/, '').replace(/,/g, '');
    if (s === '') return fail(msg.empty || 'Enter an amount.');
    if (/^-/.test(s)) return fail('Amount cannot be negative. Enter a number above 0.');
    if (/^\d*\.\d{3,}$/.test(s)) return fail('Use at most 2 decimal places, like 49.50.');
    if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(s)) return fail('Use numbers only, like 150 or 49.50.');
    var value = parseFloat(s);
    if (!(value > 0)) return fail('Amount must be more than \u20B90.');
    if (value > MAX_AMOUNT) return fail('Amount can be at most ' + formatINR(MAX_AMOUNT) + '.');
    return { ok: true, value: toPaise(value) / 100 };
  }

  /* ---------- Validation ---------- */

  function cleanText(value) {
    // Collapse whitespace and drop control characters.
    return String(value === null || value === undefined ? '' : value)
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function validateEntry(raw, today) {
    var errors = {};
    var r = raw || {};
    var date = String(r.date || '').trim();
    var type = r.type;
    var category = String(r.category || '').trim();
    var note = cleanText(r.note);

    if (date === '') errors.date = 'Choose a date.';
    else if (!isValidDate(date)) errors.date = 'That date does not exist. Pick a real date.';
    else if (date < MIN_DATE) errors.date = 'Date must be ' + formatDate(MIN_DATE) + ' or later.';
    else if (date > today) errors.date = 'Date cannot be in the future.';

    if (type !== 'in' && type !== 'out') errors.type = 'Choose money in or money out.';

    if (category === '') {
      errors.category = 'Choose a category.';
    } else if (type === 'in' || type === 'out') {
      if (CATEGORIES[type].indexOf(category) === -1) errors.category = 'Choose a category from the list.';
    }

    var amt = parseAmount(r.amount);
    if (!amt.ok) errors.amount = amt.error;

    if (note.length > NOTE_MAX) errors.note = 'Keep the note under ' + NOTE_MAX + ' characters.';

    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { date: date, type: type, category: category, amount: amt.value, note: note } : null
    };
  }

  function validateGoal(raw, today) {
    var errors = {};
    var r = raw || {};
    var name = cleanText(r.name);
    var date = String(r.date || '').trim();

    if (name.length > NAME_MAX) errors.name = 'Keep the goal name under ' + NAME_MAX + ' characters.';

    var amt = parseAmount(r.target, { empty: 'Enter your target amount.' });
    if (!amt.ok) errors.target = amt.error;

    if (date === '') errors.date = 'Choose the date you want to reach your goal by.';
    else if (!isValidDate(date)) errors.date = 'That date does not exist. Pick a real date.';
    else if (date <= today) errors.date = 'Pick a date after today.';
    else if (date > addDays(today, GOAL_MAX_DAYS)) errors.date = 'Pick a date within the next 10 years.';

    var ok = Object.keys(errors).length === 0;
    return {
      ok: ok,
      errors: errors,
      value: ok ? { name: name || 'My goal', target: amt.value, date: date } : null
    };
  }

  function validateFilter(f) {
    var from = (f && f.from) || '', to = (f && f.to) || '';
    if (from && !isValidDate(from)) return { ok: false, error: 'Start date is not a real date.' };
    if (to && !isValidDate(to)) return { ok: false, error: 'End date is not a real date.' };
    if (from && to && from > to) return { ok: false, error: 'Start date must be on or before the end date.' };
    return { ok: true, error: '' };
  }

  /* ---------- Sorting and filtering ---------- */

  // Newest first by date; entries on the same date show the most recently added first.
  function sortNewestFirst(entries) {
    return entries.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      var ca = a.createdAt || 0, cb = b.createdAt || 0;
      if (ca !== cb) return cb - ca;
      return String(b.id).localeCompare(String(a.id));
    });
  }

  function filterEntries(entries, f) {
    var filter = f || {};
    var q = cleanText(filter.query).toLowerCase();
    return entries.filter(function (e) {
      if (filter.type && filter.type !== 'all' && e.type !== filter.type) return false;
      if (filter.category && filter.category !== 'all' && e.category !== filter.category) return false;
      if (filter.from && e.date < filter.from) return false;
      if (filter.to && e.date > filter.to) return false;
      if (q) {
        var hay = [e.note, e.category, String(e.amount), formatDate(e.date), e.date].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  /* ---------- Totals and breakdowns ---------- */

  function totals(entries) {
    var received = 0, spent = 0;
    entries.forEach(function (e) {
      if (e.type === 'in') received += toPaise(e.amount);
      else spent += toPaise(e.amount);
    });
    return { received: received / 100, spent: spent / 100, balance: (received - spent) / 100 };
  }

  // [{category, amount, share (0..1)}] for expenses, biggest first.
  function spendingByCategory(entries) {
    var map = {}, total = 0;
    entries.forEach(function (e) {
      if (e.type !== 'out') return;
      var p = toPaise(e.amount);
      map[e.category] = (map[e.category] || 0) + p;
      total += p;
    });
    return Object.keys(map)
      .map(function (c) { return { category: c, amount: map[c] / 100, share: total ? map[c] / total : 0 }; })
      .sort(function (a, b) { return b.amount - a.amount || a.category.localeCompare(b.category); });
  }

  /* ---------- Goal ---------- */

  function goalProgress(goal, balance, today) {
    if (!goal) return { status: 'none' };
    var targetP = toPaise(goal.target);
    var savedP = Math.max(toPaise(balance), 0);
    var remainingP = Math.max(targetP - savedP, 0);
    var daysLeft = daysBetween(today, goal.date);
    var reached = remainingP === 0;
    var status = reached ? 'reached' : daysLeft > 0 ? 'active' : daysLeft === 0 ? 'due-today' : 'overdue';
    var percent = Math.min(100, (savedP / targetP) * 100);
    return {
      status: status,
      name: goal.name,
      target: goal.target,
      saved: savedP / 100,
      remaining: remainingP / 100,
      percent: percent,
      // Whole-number label that only says 100% when the goal is actually reached.
      percentLabel: reached ? 100 : Math.min(99, Math.floor(percent)),
      daysLeft: daysLeft,
      // Rounded UP to a whole rupee so saving this much a day really reaches the goal.
      dailyNeeded: status === 'active' ? Math.ceil(remainingP / (daysLeft * 100)) : null
    };
  }

  function milestones(progress) {
    var marks = [25, 50, 75, 100];
    return marks.map(function (m) {
      return { mark: m, reached: progress.status !== 'none' && (progress.status === 'reached' || progress.percent >= m) };
    });
  }

  /* ---------- Date-based insights ---------- */

  // "This week" = last 7 days including today. "Last week" = the 7 days before that.
  function weekSpending(entries, today) {
    var thisStart = addDays(today, -6);
    var lastStart = addDays(today, -13), lastEnd = addDays(today, -7);
    var thisP = 0, lastP = 0;
    entries.forEach(function (e) {
      if (e.type !== 'out') return;
      if (e.date >= thisStart && e.date <= today) thisP += toPaise(e.amount);
      else if (e.date >= lastStart && e.date <= lastEnd) lastP += toPaise(e.amount);
    });
    return { thisWeek: thisP / 100, lastWeek: lastP / 100 };
  }

  /* ---------- Spending report (7 days, 30 days, this month) ---------- */

  var REPORT_PERIODS = ['7d', '30d', 'month'];

  // {from, to, days} for a period. "Last 7 days" and "Last 30 days" include today.
  // "month" runs from the 1st of this month up to today.
  function periodRange(period, today) {
    if (period === '30d') return { from: addDays(today, -29), to: today, days: 30 };
    if (period === 'month') {
      var from = today.slice(0, 7) + '-01';
      return { from: from, to: today, days: daysBetween(from, today) + 1 };
    }
    return { from: addDays(today, -6), to: today, days: 7 };
  }

  function sumSpent(entries, from, to) {
    var p = 0;
    entries.forEach(function (e) {
      if (e.type === 'out' && e.date >= from && e.date <= to) p += toPaise(e.amount);
    });
    return p;
  }

  // One row per distinct note (ignoring case), so "Pizza" and "pizza " count together.
  function itemName(e) {
    var n = cleanText(e.note || '');
    return n || ('No note (' + e.category + ')');
  }

  /*
   * Everything the Spending report panel shows for one period:
   * totals, a bar per day, spending by category with the items inside each
   * category, the biggest items, and a comparison with the period before.
   */
  function spendingReport(entries, period, today) {
    var r = periodRange(period, today);
    var rows = entries.filter(function (e) { return e.type === 'out' && e.date >= r.from && e.date <= r.to; });

    var totalP = 0, dayMap = {}, catMap = {}, itemMap = {}, biggest = null;
    rows.forEach(function (e) {
      var p = toPaise(e.amount);
      totalP += p;
      dayMap[e.date] = (dayMap[e.date] || 0) + p;
      var c = catMap[e.category] || (catMap[e.category] = { total: 0, count: 0, items: {} });
      c.total += p; c.count += 1;
      var name = itemName(e), key = name.toLowerCase();
      var it = c.items[key] || (c.items[key] = { name: name, total: 0, count: 0, lastDate: e.date });
      it.total += p; it.count += 1;
      if (e.date >= it.lastDate) { it.lastDate = e.date; it.name = name; }
      var g = itemMap[e.category + '|' + key] || (itemMap[e.category + '|' + key] = { name: name, category: e.category, total: 0, count: 0 });
      g.total += p; g.count += 1;
      if (!biggest || p > biggest.p) biggest = { p: p, note: e.note || '', category: e.category, date: e.date };
    });

    var byDay = [], peak = null;
    for (var i = 0; i < r.days; i++) {
      var d = addDays(r.from, i), v = dayMap[d] || 0;
      byDay.push({ date: d, amount: v / 100 });
      if (v > 0 && (!peak || v > peak.p)) peak = { p: v, date: d };
    }

    function byAmount(a, b) { return b.amount - a.amount || a.name.localeCompare(b.name); }
    var byCategory = Object.keys(catMap).map(function (cat) {
      var c = catMap[cat];
      return {
        category: cat,
        amount: c.total / 100,
        share: totalP ? c.total / totalP : 0,
        count: c.count,
        items: Object.keys(c.items).map(function (k) {
          var it = c.items[k];
          return { name: it.name, amount: it.total / 100, count: it.count, lastDate: it.lastDate };
        }).sort(byAmount)
      };
    }).sort(function (a, b) { return b.amount - a.amount || a.category.localeCompare(b.category); });

    var topItems = Object.keys(itemMap).map(function (k) {
      var g = itemMap[k];
      return { name: g.name, category: g.category, amount: g.total / 100, count: g.count };
    }).sort(byAmount).slice(0, 5);

    var prevTo = addDays(r.from, -1), prevFrom = addDays(r.from, -r.days);
    var prevP = sumSpent(entries, prevFrom, prevTo);

    return {
      period: period, from: r.from, to: r.to, days: r.days,
      total: totalP / 100,
      count: rows.length,
      avgPerDay: Math.round(totalP / r.days) / 100,
      prevTotal: prevP / 100,
      change: prevP > 0 ? Math.round((totalP - prevP) / prevP * 100) : null,
      peakDay: peak ? { date: peak.date, amount: peak.p / 100 } : null,
      biggest: biggest ? { note: biggest.note, category: biggest.category, date: biggest.date, amount: biggest.p / 100 } : null,
      byDay: byDay,
      byCategory: byCategory,
      topItems: topItems
    };
  }

  // Days since the most recent entry (0 = today). null if there are no entries.
  function daysSinceLastEntry(entries, today) {
    var latest = null;
    entries.forEach(function (e) { if (e.date <= today && (latest === null || e.date > latest)) latest = e.date; });
    if (latest === null) return null;
    return { days: daysBetween(latest, today), date: latest };
  }

  // Consecutive days up to and including today with no spending. Starts counting at the first record.
  function noSpendStreak(entries, today) {
    var first = null, lastSpend = null;
    entries.forEach(function (e) {
      if (e.date > today) return;
      if (first === null || e.date < first) first = e.date;
      if (e.type === 'out' && (lastSpend === null || e.date > lastSpend)) lastSpend = e.date;
    });
    if (first === null) return 0;
    if (lastSpend === null) return daysBetween(first, today) + 1;
    return daysBetween(lastSpend, today);
  }

  function monthSpending(entries, today) {
    var prefix = today.slice(0, 7), p = 0;
    entries.forEach(function (e) {
      if (e.type === 'out' && e.date.slice(0, 7) === prefix && e.date <= today) p += toPaise(e.amount);
    });
    return p / 100;
  }

  function budgetStatus(budget, spent, today) {
    if (!budget) return { status: 'none' };
    var percent = (spent / budget) * 100;
    var status = spent > budget ? 'over' : percent >= 80 ? 'warn' : 'ok';
    var daysLeft = daysInMonth(today) - parseISO(today).d + 1; // including today
    return {
      status: status,
      budget: budget,
      spent: spent,
      remaining: Math.max(toPaise(budget) - toPaise(spent), 0) / 100,
      over: Math.max(toPaise(spent) - toPaise(budget), 0) / 100,
      percent: Math.min(100, percent),
      percentLabel: Math.round(percent),
      daysLeft: daysLeft
    };
  }

  /* ---------- Smart alerts (F6) ---------- */

  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /*
   * Builds the list of alerts for the current data and date.
   * Each alert: {id, level: 'good' | 'info' | 'warn' | 'danger', text}
   */
  function buildAlerts(state, today) {
    var entries = state.entries || [];
    var alerts = [];
    var t = totals(entries);

    // 1. Goal plan (uses dates): how much to save each day.
    var gp = goalProgress(state.goal, t.balance, today);
    if (gp.status === 'none') {
      alerts.push({ id: 'goal', level: 'info', text: 'Set a savings goal to see how much to save each day.' });
    } else if (gp.status === 'reached') {
      alerts.push({ id: 'goal', level: 'good', text: 'Goal reached! You have saved ' + formatINR(gp.saved) + ' for ' + gp.name + '.' });
    } else if (gp.status === 'active') {
      alerts.push({
        id: 'goal',
        level: 'info',
        text: 'Save ' + formatINR(gp.dailyNeeded) + ' a day to reach your goal in ' + plural(gp.daysLeft, 'day') + '.'
      });
    } else if (gp.status === 'due-today') {
      alerts.push({ id: 'goal', level: 'warn', text: 'Your goal date is today and you still need ' + formatINR(gp.remaining) + '.' });
    } else {
      alerts.push({
        id: 'goal',
        level: 'danger',
        text: 'Your goal date passed ' + plural(-gp.daysLeft, 'day') + ' ago and you are ' + formatINR(gp.remaining) + ' short. Pick a new date for a fresh daily plan.'
      });
    }

    if (entries.length === 0) {
      alerts.push({ id: 'empty', level: 'info', text: 'Add your first entry to start tracking where your money goes.' });
      return alerts;
    }

    // 2. Biggest spending category share.
    var cats = spendingByCategory(entries);
    if (cats.length) {
      var top = cats[0];
      var verb = PLURAL_CATEGORIES[top.category] ? 'are' : 'is';
      alerts.push({
        id: 'category',
        level: top.share >= 0.5 ? 'warn' : 'info',
        text: top.category + ' ' + verb + ' ' + percentLabel(top.share) + ' of your spending.'
      });
    } else {
      alerts.push({ id: 'category', level: 'info', text: 'No spending recorded yet. Add an expense to see where your money goes.' });
    }

    // 3. This week vs last week (uses dates).
    var w = weekSpending(entries, today);
    if (w.thisWeek > 0 || w.lastWeek > 0) {
      if (w.lastWeek === 0) {
        alerts.push({ id: 'week', level: 'info', text: 'You spent ' + formatINR(w.thisWeek) + ' this week and nothing the week before.' });
      } else if (w.thisWeek === 0) {
        alerts.push({ id: 'week', level: 'good', text: 'No spending in the last 7 days. The 7 days before that cost ' + formatINR(w.lastWeek) + '.' });
      } else {
        var diff = Math.round(((w.thisWeek - w.lastWeek) / w.lastWeek) * 100);
        if (diff === 0) {
          alerts.push({ id: 'week', level: 'info', text: 'You spent ' + formatINR(w.thisWeek) + ' this week, the same as last week.' });
        } else {
          alerts.push({
            id: 'week',
            level: diff >= 20 ? 'warn' : diff < 0 ? 'good' : 'info',
            text: 'You spent ' + formatINR(w.thisWeek) + ' this week, ' + Math.abs(diff) + '% ' + (diff > 0 ? 'more' : 'less') + ' than last week (' + formatINR(w.lastWeek) + ').'
          });
        }
      }
    }

    // 4. Inactive period (uses dates).
    var last = daysSinceLastEntry(entries, today);
    if (last && last.days >= 3) {
      alerts.push({
        id: 'inactive',
        level: 'warn',
        text: 'You have not added an entry for ' + plural(last.days, 'day') + ' (last: ' + formatDate(last.date) + '). Log recent spending to keep your totals right.'
      });
    }

    // 5. Spending more than received.
    if (t.balance < 0) {
      alerts.push({ id: 'negative', level: 'danger', text: 'You have spent ' + formatINR(-t.balance) + ' more than you received.' });
    }

    // 6. Monthly budget (bonus).
    var bs = budgetStatus(state.budget, monthSpending(entries, today), today);
    if (bs.status === 'over') {
      alerts.push({ id: 'budget', level: 'danger', text: 'You are ' + formatINR(bs.over) + ' over your monthly budget of ' + formatINR(bs.budget) + '.' });
    } else if (bs.status === 'warn') {
      alerts.push({
        id: 'budget',
        level: 'warn',
        text: 'You have used ' + bs.percentLabel + '% of your monthly budget. ' + formatINR(bs.remaining) + ' is left for the next ' + plural(bs.daysLeft, 'day') + '.'
      });
    } else if (bs.status === 'ok') {
      alerts.push({
        id: 'budget',
        level: 'good',
        text: 'You have used ' + bs.percentLabel + '% of your monthly budget. ' + formatINR(bs.remaining) + ' is left for the next ' + plural(bs.daysLeft, 'day') + '.'
      });
    }

    return alerts;
  }

  /* ---------- Loading saved data safely ---------- */

  var uidCounter = 0;
  function uid() {
    uidCounter += 1;
    return 'e' + Date.now().toString(36) + uidCounter.toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function isAllowedCategory(type, category) {
    return CATEGORIES[type] && CATEGORIES[type].indexOf(category) !== -1;
  }

  /*
   * Takes whatever was in localStorage (maybe edited by hand, maybe from an old
   * version) and returns a clean state. Bad records are dropped, never crash the app.
   */
  function sanitizeState(raw) {
    var clean = { version: 1, entries: [], goal: null, budget: null };
    if (!raw || typeof raw !== 'object') return clean;

    if (Array.isArray(raw.entries)) {
      var seen = {};
      raw.entries.forEach(function (e, i) {
        if (!e || typeof e !== 'object') return;
        if (e.type !== 'in' && e.type !== 'out') return;
        if (!isValidDate(e.date)) return;
        var amount = typeof e.amount === 'number' ? e.amount : NaN;
        if (!(amount > 0) || amount > MAX_AMOUNT || !isFinite(amount)) return;
        var category = isAllowedCategory(e.type, e.category) ? e.category : (e.type === 'in' ? 'Other income' : 'Other');
        var id = typeof e.id === 'string' && e.id && !seen[e.id] ? e.id : uid();
        seen[id] = true;
        clean.entries.push({
          id: id,
          date: e.date,
          type: e.type,
          category: category,
          amount: toPaise(amount) / 100,
          note: cleanText(e.note).slice(0, NOTE_MAX),
          createdAt: typeof e.createdAt === 'number' ? e.createdAt : i
        });
      });
    }

    var g = raw.goal;
    if (g && typeof g === 'object' && typeof g.target === 'number' && g.target > 0 && g.target <= MAX_AMOUNT && isValidDate(g.date)) {
      clean.goal = { name: cleanText(g.name).slice(0, NAME_MAX) || 'My goal', target: toPaise(g.target) / 100, date: g.date };
    }

    if (typeof raw.budget === 'number' && raw.budget > 0 && raw.budget <= MAX_AMOUNT) {
      clean.budget = toPaise(raw.budget) / 100;
    }
    return clean;
  }

  /* ---------- Sample data (fictional) ---------- */

  /*
   * A made-up student, Kabir, saving for headphones. Dates are relative to "today"
   * so the demo always looks current. Balance is Rs 900 of Rs 2,000, 20 days left:
   * the alert reads "Save Rs 55 a day to reach your goal in 20 days."
   */
  function sampleData(today) {
    var rows = [
      [27, 'in', 'Pocket money', 1500, 'Monthly pocket money'],
      [26, 'out', 'Food & snacks', 60, 'Samosa and chai'],
      [25, 'out', 'Travel', 100, 'Metro card recharge'],
      [22, 'out', 'Books', 180, 'Maths guide book'],
      [19, 'out', 'Food & snacks', 45, 'Canteen lunch'],
      [15, 'out', 'Entertainment', 150, 'Movie with friends'],
      [14, 'out', 'Shopping', 55, 'Pen set and notebook'],
      [13, 'in', 'Gift', 500, 'Birthday gift from uncle'],
      [12, 'out', 'Food & snacks', 120, 'Pizza with friends'],
      [11, 'out', 'Travel', 70, 'Auto to tuition'],
      [8, 'out', 'Food & snacks', 90, 'Snacks before exam'],
      [4, 'out', 'Food & snacks', 80, 'Canteen lunch'],
      [3, 'out', 'Travel', 50, 'Bus fare'],
      [2, 'out', 'Food & snacks', 100, 'Momos after school']
    ];
    var base = Date.now() - rows.length;
    return {
      version: 1,
      entries: rows.map(function (r, i) {
        return {
          id: 'sample-' + (i + 1),
          date: addDays(today, -r[0]),
          type: r[1],
          category: r[2],
          amount: r[3],
          note: r[4],
          createdAt: base + i
        };
      }),
      goal: { name: 'Headphones', target: 2000, date: addDays(today, 20) },
      budget: 1200
    };
  }

  return {
    MAX_AMOUNT: MAX_AMOUNT,
    MIN_DATE: MIN_DATE,
    NOTE_MAX: NOTE_MAX,
    NAME_MAX: NAME_MAX,
    CATEGORIES: CATEGORIES,
    todayISO: todayISO,
    parseISO: parseISO,
    isValidDate: isValidDate,
    daysBetween: daysBetween,
    addDays: addDays,
    daysInMonth: daysInMonth,
    formatDate: formatDate,
    toPaise: toPaise,
    formatINR: formatINR,
    percentLabel: percentLabel,
    parseAmount: parseAmount,
    cleanText: cleanText,
    validateEntry: validateEntry,
    validateGoal: validateGoal,
    validateFilter: validateFilter,
    sortNewestFirst: sortNewestFirst,
    filterEntries: filterEntries,
    totals: totals,
    spendingByCategory: spendingByCategory,
    goalProgress: goalProgress,
    milestones: milestones,
    weekSpending: weekSpending,
    daysSinceLastEntry: daysSinceLastEntry,
    noSpendStreak: noSpendStreak,
    monthSpending: monthSpending,
    REPORT_PERIODS: REPORT_PERIODS,
    periodRange: periodRange,
    spendingReport: spendingReport,
    budgetStatus: budgetStatus,
    buildAlerts: buildAlerts,
    sanitizeState: sanitizeState,
    sampleData: sampleData,
    uid: uid
  };
});
