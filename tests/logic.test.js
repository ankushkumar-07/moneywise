'use strict';
// Run with:  node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const TODAY = '2026-12-16';

function entry(date, type, category, amount, extra) {
  return Object.assign({ id: date + category + amount, date, type, category, amount, note: '', createdAt: 1 }, extra);
}

/* ---------- Dates ---------- */

test('parseISO accepts real dates and rejects impossible ones', () => {
  assert.ok(L.isValidDate('2026-12-31'));
  assert.ok(L.isValidDate('2028-02-29'), 'leap day');
  assert.equal(L.isValidDate('2026-02-30'), false);
  assert.equal(L.isValidDate('2027-02-29'), false, 'not a leap year');
  assert.equal(L.isValidDate('2026-13-01'), false);
  assert.equal(L.isValidDate('2026-00-10'), false);
  assert.equal(L.isValidDate('26-12-01'), false);
  assert.equal(L.isValidDate(''), false);
  assert.equal(L.isValidDate(null), false);
});

test('daysBetween and addDays work across month and year ends', () => {
  assert.equal(L.daysBetween('2026-12-16', '2027-01-05'), 20);
  assert.equal(L.daysBetween('2026-12-16', '2026-12-16'), 0);
  assert.equal(L.daysBetween('2026-12-16', '2026-12-10'), -6);
  assert.equal(L.addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(L.addDays('2026-03-01', -1), '2026-02-28');
});

test('daysBetween is not thrown off by daylight saving changes', () => {
  assert.equal(L.daysBetween('2026-03-07', '2026-03-09'), 2);
  assert.equal(L.daysBetween('2026-10-24', '2026-11-02'), 9);
});

test('formatDate and daysInMonth', () => {
  assert.equal(L.formatDate('2026-12-06'), '6 Dec 2026');
  assert.equal(L.daysInMonth('2028-02-10'), 29);
  assert.equal(L.daysInMonth('2026-02-10'), 28);
  assert.equal(L.daysInMonth('2026-12-16'), 31);
});

/* ---------- Money ---------- */

test('formatINR uses Indian digit grouping', () => {
  assert.equal(L.formatINR(0), '\u20B90');
  assert.equal(L.formatINR(55), '\u20B955');
  assert.equal(L.formatINR(1000), '\u20B91,000');
  assert.equal(L.formatINR(100000), '\u20B91,00,000');
  assert.equal(L.formatINR(12345678), '\u20B91,23,45,678');
  assert.equal(L.formatINR(49.5), '\u20B949.50');
  assert.equal(L.formatINR(-250), '-\u20B9250');
});

test('parseAmount accepts good input', () => {
  assert.deepEqual(L.parseAmount('150'), { ok: true, value: 150 });
  assert.deepEqual(L.parseAmount(' 49.50 '), { ok: true, value: 49.5 });
  assert.deepEqual(L.parseAmount('1,200'), { ok: true, value: 1200 });
  assert.deepEqual(L.parseAmount('\u20B9300'), { ok: true, value: 300 });
  assert.deepEqual(L.parseAmount('.5'), { ok: true, value: 0.5 });
  assert.deepEqual(L.parseAmount(75), { ok: true, value: 75 });
});

test('parseAmount rejects blank, negative, zero, text and oversize values', () => {
  ['', '   ', null, undefined].forEach((v) => assert.equal(L.parseAmount(v).ok, false, String(v)));
  ['-50', '-0.5', '0', '0.00', 'abc', '12abc', '1e5', '1.2.3', '+5', '--5', 'NaN', 'Infinity'].forEach((v) =>
    assert.equal(L.parseAmount(v).ok, false, v)
  );
  assert.match(L.parseAmount('-50').error, /negative/);
  assert.match(L.parseAmount('1.234').error, /2 decimal/);
  assert.equal(L.parseAmount('10000001').ok, false);
  assert.equal(L.parseAmount('10000000').ok, true);
});

test('amounts add up without floating point drift', () => {
  const t = L.totals([entry(TODAY, 'out', 'Other', 0.1), entry(TODAY, 'out', 'Other', 0.2), entry(TODAY, 'in', 'Gift', 1)]);
  assert.equal(t.spent, 0.3);
  assert.equal(t.balance, 0.7);
});

/* ---------- F1: validation ---------- */

const good = { date: '2026-12-10', type: 'out', category: 'Travel', amount: '45', note: 'Bus' };

test('validateEntry accepts a valid entry and cleans it', () => {
  const r = L.validateEntry(Object.assign({}, good, { note: '  Bus   fare  ' }), TODAY);
  assert.ok(r.ok);
  assert.deepEqual(r.value, { date: '2026-12-10', type: 'out', category: 'Travel', amount: 45, note: 'Bus fare' });
});

test('validateEntry allows a blank note', () => {
  assert.ok(L.validateEntry(Object.assign({}, good, { note: '' }), TODAY).ok);
});

test('validateEntry rejects blank required fields', () => {
  const r = L.validateEntry({ date: '', type: '', category: '', amount: '', note: '' }, TODAY);
  assert.equal(r.ok, false);
  ['date', 'type', 'category', 'amount'].forEach((k) => assert.ok(r.errors[k], k + ' should have an error'));
});

test('validateEntry rejects negative and zero amounts', () => {
  assert.ok(L.validateEntry(Object.assign({}, good, { amount: '-10' }), TODAY).errors.amount);
  assert.ok(L.validateEntry(Object.assign({}, good, { amount: '0' }), TODAY).errors.amount);
});

test('validateEntry rejects impossible and future dates', () => {
  assert.ok(L.validateEntry(Object.assign({}, good, { date: '2026-02-30' }), TODAY).errors.date);
  assert.ok(L.validateEntry(Object.assign({}, good, { date: '2026-12-17' }), TODAY).errors.date, 'tomorrow');
  assert.ok(L.validateEntry(Object.assign({}, good, { date: '1999-12-31' }), TODAY).errors.date);
  assert.ok(L.validateEntry(Object.assign({}, good, { date: 'tomorrow' }), TODAY).errors.date);
  assert.ok(L.validateEntry(Object.assign({}, good, { date: TODAY }), TODAY).ok, 'today is allowed');
});

test('validateEntry rejects a category that does not match money in/out', () => {
  assert.ok(L.validateEntry(Object.assign({}, good, { type: 'in', category: 'Travel' }), TODAY).errors.category);
  assert.ok(L.validateEntry(Object.assign({}, good, { category: 'Pocket money' }), TODAY).errors.category);
  assert.ok(L.validateEntry(Object.assign({}, good, { category: 'Crypto' }), TODAY).errors.category);
});

test('validateEntry rejects a note that is too long', () => {
  assert.ok(L.validateEntry(Object.assign({}, good, { note: 'x'.repeat(81) }), TODAY).errors.note);
  assert.ok(L.validateEntry(Object.assign({}, good, { note: 'x'.repeat(80) }), TODAY).ok);
});

test('validateGoal checks name, target and date', () => {
  const ok = L.validateGoal({ name: ' Headphones ', target: '2000', date: '2027-01-05' }, TODAY);
  assert.ok(ok.ok);
  assert.deepEqual(ok.value, { name: 'Headphones', target: 2000, date: '2027-01-05' });
  assert.equal(L.validateGoal({ name: '', target: '500', date: '2027-01-05' }, TODAY).value.name, 'My goal');
  assert.ok(L.validateGoal({ target: '', date: '2027-01-05' }, TODAY).errors.target);
  assert.ok(L.validateGoal({ target: '-5', date: '2027-01-05' }, TODAY).errors.target);
  assert.ok(L.validateGoal({ target: '500', date: '' }, TODAY).errors.date);
  assert.ok(L.validateGoal({ target: '500', date: TODAY }, TODAY).errors.date, 'today is too soon');
  assert.ok(L.validateGoal({ target: '500', date: '2026-12-01' }, TODAY).errors.date, 'past');
  assert.ok(L.validateGoal({ target: '500', date: '2027-02-31' }, TODAY).errors.date, 'impossible');
  assert.ok(L.validateGoal({ target: '500', date: '2040-01-01' }, TODAY).errors.date, 'too far');
});

/* ---------- F2: order ---------- */

test('sortNewestFirst orders by date, then by most recently added', () => {
  const list = [
    entry('2026-12-01', 'out', 'Other', 1, { id: 'a', createdAt: 1 }),
    entry('2026-12-10', 'out', 'Other', 2, { id: 'b', createdAt: 1 }),
    entry('2026-12-10', 'out', 'Other', 3, { id: 'c', createdAt: 5 }),
    entry('2026-11-30', 'out', 'Other', 4, { id: 'd', createdAt: 9 })
  ];
  assert.deepEqual(L.sortNewestFirst(list).map((e) => e.id), ['c', 'b', 'a', 'd']);
  assert.equal(list[0].id, 'a', 'original array is not changed');
});

/* ---------- F4: filter ---------- */

const sample = [
  entry('2026-12-01', 'in', 'Pocket money', 1000, { note: 'Monthly' }),
  entry('2026-12-05', 'out', 'Food & snacks', 60, { note: 'Samosa' }),
  entry('2026-12-10', 'out', 'Travel', 45, { note: 'Bus to school' }),
  entry('2026-12-14', 'out', 'Food & snacks', 120, { note: 'Pizza' })
];

test('filterEntries by category, type, date range and text', () => {
  assert.equal(L.filterEntries(sample, { category: 'Food & snacks' }).length, 2);
  assert.equal(L.filterEntries(sample, { type: 'in' }).length, 1);
  assert.equal(L.filterEntries(sample, { from: '2026-12-05', to: '2026-12-10' }).length, 2, 'both ends included');
  assert.equal(L.filterEntries(sample, { from: '2026-12-11' }).length, 1);
  assert.equal(L.filterEntries(sample, { to: '2026-12-01' }).length, 1);
  assert.equal(L.filterEntries(sample, { query: 'PIZZA' }).length, 1, 'case-insensitive');
  assert.equal(L.filterEntries(sample, { query: 'bus' }).length, 1);
  assert.equal(L.filterEntries(sample, { query: '120' }).length, 1, 'search by amount');
  assert.equal(L.filterEntries(sample, { query: 'travel' }).length, 1, 'search by category');
  assert.equal(L.filterEntries(sample, { query: 'nothing here' }).length, 0);
  assert.equal(L.filterEntries(sample, { category: 'Food & snacks', from: '2026-12-10' }).length, 1, 'filters combine');
  assert.equal(L.filterEntries(sample, {}).length, 4);
  assert.equal(L.filterEntries(sample, { type: 'all', category: 'all' }).length, 4);
});

test('validateFilter catches a backwards date range', () => {
  assert.equal(L.validateFilter({ from: '2026-12-10', to: '2026-12-01' }).ok, false);
  assert.equal(L.validateFilter({ from: '2026-12-01', to: '2026-12-01' }).ok, true);
  assert.equal(L.validateFilter({ from: '', to: '2026-12-01' }).ok, true);
});

/* ---------- F5: totals, categories, goal ---------- */

test('totals', () => {
  assert.deepEqual(L.totals(sample), { received: 1000, spent: 225, balance: 775 });
  assert.deepEqual(L.totals([]), { received: 0, spent: 0, balance: 0 });
});

test('spendingByCategory sums, sorts and calculates share', () => {
  const cats = L.spendingByCategory(sample);
  assert.equal(cats.length, 2);
  assert.equal(cats[0].category, 'Food & snacks');
  assert.equal(cats[0].amount, 180);
  assert.equal(cats[0].share, 180 / 225);
  assert.equal(cats[1].category, 'Travel');
  assert.deepEqual(L.spendingByCategory([sample[0]]), [], 'income is not spending');
});

test('percentLabel never rounds a real share down to 0%', () => {
  assert.equal(L.percentLabel(0.45), '45%');
  assert.equal(L.percentLabel(0.004), '<1%');
  assert.equal(L.percentLabel(1), '100%');
});

test('goalProgress: the 55-a-day example from the brief', () => {
  const goal = { name: 'Headphones', target: 2000, date: '2027-01-05' }; // 20 days after TODAY
  const gp = L.goalProgress(goal, 900, TODAY);
  assert.equal(gp.status, 'active');
  assert.equal(gp.remaining, 1100);
  assert.equal(gp.daysLeft, 20);
  assert.equal(gp.dailyNeeded, 55);
  assert.equal(gp.percent, 45);
  assert.equal(gp.percentLabel, 45);
});

test('goalProgress rounds the daily amount up so the goal is really reached', () => {
  const goal = { name: 'x', target: 2000, date: '2027-01-05' };
  assert.equal(L.goalProgress(goal, 899, TODAY).dailyNeeded, 56); // 1101 / 20 = 55.05
  assert.equal(L.goalProgress(goal, 0, TODAY).dailyNeeded, 100);
  assert.equal(L.goalProgress({ name: 'x', target: 100, date: '2026-12-17' }, 0, TODAY).dailyNeeded, 100, '1 day left');
});

test('goalProgress statuses: reached, due today, overdue, none', () => {
  const goal = { name: 'x', target: 500, date: '2027-01-05' };
  assert.equal(L.goalProgress(goal, 500, TODAY).status, 'reached');
  assert.equal(L.goalProgress(goal, 700, TODAY).percent, 100);
  assert.equal(L.goalProgress(goal, 700, TODAY).percentLabel, 100);
  assert.equal(L.goalProgress({ name: 'x', target: 500, date: TODAY }, 100, TODAY).status, 'due-today');
  assert.equal(L.goalProgress({ name: 'x', target: 500, date: '2026-12-10' }, 100, TODAY).status, 'overdue');
  assert.equal(L.goalProgress(null, 100, TODAY).status, 'none');
});

test('goalProgress does not show 100% until the goal is reached, and ignores negative balance', () => {
  const goal = { name: 'x', target: 1000, date: '2027-01-05' };
  assert.equal(L.goalProgress(goal, 999.5, TODAY).percentLabel, 99);
  const neg = L.goalProgress(goal, -300, TODAY);
  assert.equal(neg.saved, 0);
  assert.equal(neg.percent, 0);
  assert.equal(neg.remaining, 1000);
});

test('milestones follow progress', () => {
  const goal = { name: 'x', target: 1000, date: '2027-01-05' };
  const m = L.milestones(L.goalProgress(goal, 510, TODAY));
  assert.deepEqual(m.map((x) => x.reached), [true, true, false, false]);
  assert.deepEqual(L.milestones(L.goalProgress(goal, 1000, TODAY)).map((x) => x.reached), [true, true, true, true]);
  assert.deepEqual(L.milestones({ status: 'none' }).map((x) => x.reached), [false, false, false, false]);
});

/* ---------- F6: dates and alerts ---------- */

test('weekSpending: "this week" is the last 7 days including today', () => {
  const list = [
    entry('2026-12-16', 'out', 'Other', 10), // today -> this week
    entry('2026-12-10', 'out', 'Other', 20), // 6 days ago -> this week (day 7)
    entry('2026-12-09', 'out', 'Other', 40), // 7 days ago -> last week
    entry('2026-12-03', 'out', 'Other', 80), // 13 days ago -> last week
    entry('2026-12-02', 'out', 'Other', 160), // 14 days ago -> neither
    entry('2026-12-16', 'in', 'Gift', 999) // income ignored
  ];
  assert.deepEqual(L.weekSpending(list, TODAY), { thisWeek: 30, lastWeek: 120 });
});

test('daysSinceLastEntry and noSpendStreak', () => {
  const list = [entry('2026-12-01', 'in', 'Gift', 100), entry('2026-12-12', 'out', 'Other', 10)];
  assert.deepEqual(L.daysSinceLastEntry(list, TODAY), { days: 4, date: '2026-12-12' });
  assert.equal(L.daysSinceLastEntry([], TODAY), null);
  assert.equal(L.noSpendStreak(list, TODAY), 4);
  assert.equal(L.noSpendStreak([entry(TODAY, 'out', 'Other', 5)], TODAY), 0);
  assert.equal(L.noSpendStreak([entry('2026-12-14', 'in', 'Gift', 5)], TODAY), 3, 'no spending ever: counts from first record');
  assert.equal(L.noSpendStreak([], TODAY), 0);
});

test('budgetStatus', () => {
  assert.equal(L.budgetStatus(null, 100, TODAY).status, 'none');
  assert.equal(L.budgetStatus(1000, 500, TODAY).status, 'ok');
  assert.equal(L.budgetStatus(1000, 800, TODAY).status, 'warn');
  assert.equal(L.budgetStatus(1000, 1000, TODAY).status, 'warn', 'exactly on budget is not over');
  const over = L.budgetStatus(1000, 1250, TODAY);
  assert.equal(over.status, 'over');
  assert.equal(over.over, 250);
  assert.equal(L.budgetStatus(1000, 500, TODAY).daysLeft, 16, '16 Dec to 31 Dec inclusive');
  assert.equal(L.monthSpending([entry('2026-12-01', 'out', 'Other', 70), entry('2026-11-30', 'out', 'Other', 9)], TODAY), 70);
});

function texts(alerts) { return alerts.map((a) => a.text); }

test('alerts: the two example messages from the brief', () => {
  const state = {
    entries: [
      entry('2026-12-01', 'in', 'Pocket money', 1500),
      entry('2026-12-02', 'in', 'Gift', 500),
      entry('2026-12-14', 'out', 'Food & snacks', 495),
      entry('2026-12-15', 'out', 'Travel', 300),
      entry('2026-12-15', 'out', 'Books', 305)
    ],
    goal: { name: 'Headphones', target: 2000, date: '2027-01-05' },
    budget: null
  };
  const t = texts(L.buildAlerts(state, TODAY));
  assert.ok(t.includes('Save \u20B955 a day to reach your goal in 20 days.'), t.join(' | '));
  assert.ok(t.includes('Food & snacks are 45% of your spending.'), t.join(' | '));
});

test('alerts change when the data changes', () => {
  const base = {
    entries: [entry('2026-12-15', 'in', 'Pocket money', 1000), entry('2026-12-15', 'out', 'Travel', 100)],
    goal: { name: 'Bike', target: 2000, date: '2027-01-05' },
    budget: null
  };
  const before = texts(L.buildAlerts(base, TODAY));
  assert.ok(before.includes('Save \u20B955 a day to reach your goal in 20 days.'));
  assert.ok(before.includes('Travel is 100% of your spending.'));

  const more = Object.assign({}, base, { entries: base.entries.concat(entry('2026-12-16', 'out', 'Food & snacks', 300)) });
  const after = texts(L.buildAlerts(more, TODAY));
  assert.ok(after.includes('Save \u20B970 a day to reach your goal in 20 days.'), after.join(' | '));
  assert.ok(after.includes('Food & snacks are 75% of your spending.'));
  assert.ok(!after.includes('Travel is 100% of your spending.'));
});

test('alerts: dates move the daily amount and days left', () => {
  const state = { entries: [entry('2026-12-15', 'in', 'Gift', 100)], goal: { name: 'x', target: 1100, date: '2027-01-05' }, budget: null };
  assert.ok(texts(L.buildAlerts(state, '2026-12-16')).includes('Save \u20B950 a day to reach your goal in 20 days.'));
  assert.ok(texts(L.buildAlerts(state, '2026-12-26')).includes('Save \u20B9100 a day to reach your goal in 10 days.'));
  assert.ok(texts(L.buildAlerts(state, '2027-01-04')).includes('Save \u20B91,000 a day to reach your goal in 1 day.'));
});

test('alerts: goal reached, due today, overdue, missing', () => {
  const mk = (goal, amount) => ({ entries: [entry('2026-12-15', 'in', 'Gift', amount)], goal, budget: null });
  assert.match(texts(L.buildAlerts(mk({ name: 'Bike', target: 500, date: '2027-01-05' }, 600), TODAY))[0], /Goal reached/);
  assert.match(texts(L.buildAlerts(mk({ name: 'Bike', target: 500, date: TODAY }, 100), TODAY))[0], /goal date is today/);
  assert.match(texts(L.buildAlerts(mk({ name: 'Bike', target: 500, date: '2026-12-13' }, 100), TODAY))[0], /passed 3 days ago and you are \u20B9400 short/);
  assert.match(texts(L.buildAlerts(mk(null, 100), TODAY))[0], /Set a savings goal/);
});

test('alerts: week comparison wording', () => {
  const st = (thisW, lastW) => ({
    entries: [entry('2026-12-15', 'out', 'Other', thisW), entry('2026-12-05', 'out', 'Other', lastW)].filter((e) => e.amount > 0).concat(entry('2026-12-01', 'in', 'Gift', 1)),
    goal: null,
    budget: null
  });
  assert.ok(texts(L.buildAlerts(st(150, 100), TODAY)).includes('You spent \u20B9150 this week, 50% more than last week (\u20B9100).'));
  assert.ok(texts(L.buildAlerts(st(75, 100), TODAY)).includes('You spent \u20B975 this week, 25% less than last week (\u20B9100).'));
  assert.ok(texts(L.buildAlerts(st(100, 100), TODAY)).includes('You spent \u20B9100 this week, the same as last week.'));
  assert.ok(texts(L.buildAlerts(st(100, 0), TODAY)).includes('You spent \u20B9100 this week and nothing the week before.'));
});

test('alerts: inactive period appears after 3 days and uses the date', () => {
  const mk = (date) => ({ entries: [entry(date, 'in', 'Gift', 100)], goal: null, budget: null });
  assert.ok(!texts(L.buildAlerts(mk('2026-12-14'), TODAY)).some((t) => /not added an entry/.test(t)), '2 days: no alert');
  const t = texts(L.buildAlerts(mk('2026-12-13'), TODAY)).find((x) => /not added an entry/.test(x));
  assert.ok(t && t.includes('3 days') && t.includes('13 Dec 2026'), t);
});

test('alerts: negative balance and budget', () => {
  const state = {
    entries: [entry('2026-12-15', 'in', 'Gift', 100), entry('2026-12-15', 'out', 'Other', 350)],
    goal: null,
    budget: 300
  };
  const t = texts(L.buildAlerts(state, TODAY));
  assert.ok(t.includes('You have spent \u20B9250 more than you received.'), t.join(' | '));
  assert.ok(t.includes('You are \u20B950 over your monthly budget of \u20B9300.'), t.join(' | '));
});

test('alerts: always at least two messages, even with no data', () => {
  const none = L.buildAlerts({ entries: [], goal: null, budget: null }, TODAY);
  assert.ok(none.length >= 2);
  const some = L.buildAlerts({ entries: [entry('2026-12-15', 'in', 'Gift', 100)], goal: null, budget: null }, TODAY);
  assert.ok(some.length >= 2);
});

test('alerts use the right verb for plural categories', () => {
  const t = (cat) => texts(L.buildAlerts({ entries: [entry('2026-12-15', 'out', cat, 10)], goal: null, budget: null }, TODAY));
  assert.ok(t('Books').includes('Books are 100% of your spending.'));
  assert.ok(t('Travel').includes('Travel is 100% of your spending.'));
});

/* ---------- Loading saved data ---------- */

test('sanitizeState survives garbage and keeps good records', () => {
  assert.deepEqual(L.sanitizeState(null), { version: 1, entries: [], goal: null, budget: null });
  assert.deepEqual(L.sanitizeState('hello').entries, []);
  const s = L.sanitizeState({
    entries: [
      { id: 'a', date: '2026-12-01', type: 'out', category: 'Travel', amount: 10, note: 'ok', createdAt: 1 },
      { id: 'b', date: '2026-02-30', type: 'out', category: 'Travel', amount: 10 }, // bad date
      { id: 'c', date: '2026-12-01', type: 'out', category: 'Travel', amount: -5 }, // negative
      { id: 'd', date: '2026-12-01', type: 'out', category: 'Travel', amount: '12' }, // string amount
      { id: 'e', date: '2026-12-01', type: 'sideways', category: 'Travel', amount: 5 }, // bad type
      { id: 'f', date: '2026-12-01', type: 'out', category: 'Mystery', amount: 5 }, // unknown category -> Other
      null,
      42
    ],
    goal: { name: 'Bike', target: 900, date: '2027-02-01' },
    budget: 500
  });
  assert.deepEqual(s.entries.map((e) => e.id), ['a', 'f']);
  assert.equal(s.entries[1].category, 'Other');
  assert.deepEqual(s.goal, { name: 'Bike', target: 900, date: '2027-02-01' });
  assert.equal(s.budget, 500);
  assert.equal(L.sanitizeState({ goal: { target: -1, date: '2027-02-01' } }).goal, null);
  assert.equal(L.sanitizeState({ budget: 'lots' }).budget, null);
});

test('sanitizeState gives duplicate ids a fresh id', () => {
  const dup = { date: '2026-12-01', type: 'out', category: 'Travel', amount: 10, id: 'same' };
  const s = L.sanitizeState({ entries: [dup, Object.assign({}, dup)] });
  assert.equal(s.entries.length, 2);
  assert.notEqual(s.entries[0].id, s.entries[1].id);
});

/* ---------- Sample data ---------- */

test('sample data is valid and gives the "Save 55 a day in 20 days" alert', () => {
  const sd = L.sampleData(TODAY);
  assert.equal(L.sanitizeState(sd).entries.length, sd.entries.length, 'every sample entry passes validation');
  sd.entries.forEach((e) => assert.ok(L.validateEntry(e, TODAY).ok, e.note));
  assert.ok(L.validateGoal({ name: sd.goal.name, target: String(sd.goal.target), date: sd.goal.date }, TODAY).ok);
  const t = texts(L.buildAlerts(sd, TODAY));
  assert.ok(t.includes('Save \u20B955 a day to reach your goal in 20 days.'), t.join(' | '));
  assert.ok(t.includes('Food & snacks are 45% of your spending.'), t.join(' | '));
  assert.equal(L.totals(sd.entries).balance, 900);
});

/* ---------- Spending report (7 days, 30 days, this month) ---------- */

test('periodRange: 7 and 30 days include today; month runs from the 1st', () => {
  assert.deepEqual(L.periodRange('7d', TODAY), { from: '2026-12-10', to: TODAY, days: 7 });
  assert.deepEqual(L.periodRange('30d', TODAY), { from: '2026-11-17', to: TODAY, days: 30 });
  assert.deepEqual(L.periodRange('month', TODAY), { from: '2026-12-01', to: TODAY, days: 16 });
  assert.deepEqual(L.periodRange('month', '2026-12-01'), { from: '2026-12-01', to: '2026-12-01', days: 1 });
  assert.deepEqual(L.periodRange('bogus', TODAY), L.periodRange('7d', TODAY), 'unknown period falls back to 7 days');
});

test('spendingReport: only money out inside the window counts, edges included', () => {
  const list = [
    entry('2026-12-16', 'out', 'Food & snacks', 10),
    entry('2026-12-10', 'out', 'Travel', 20), // day 7 of 7 -> in
    entry('2026-12-09', 'out', 'Travel', 40), // 8th day back -> out of 7d, in 30d
    entry('2026-11-17', 'out', 'Books', 80), // first day of 30d
    entry('2026-11-16', 'out', 'Books', 160), // one day too old
    entry('2026-12-16', 'in', 'Gift', 999) // income is ignored
  ];
  const r7 = L.spendingReport(list, '7d', TODAY);
  assert.equal(r7.total, 30);
  assert.equal(r7.count, 2);
  const r30 = L.spendingReport(list, '30d', TODAY);
  assert.equal(r30.total, 150);
  assert.equal(r30.count, 4);
});

test('spendingReport: one bar per day, totals agree everywhere', () => {
  const list = [
    entry('2026-12-16', 'out', 'Food & snacks', 0.1),
    entry('2026-12-16', 'out', 'Food & snacks', 0.2),
    entry('2026-12-14', 'out', 'Travel', 49.9),
    entry('2026-12-12', 'out', 'Books', 100, { note: 'Maths guide' })
  ];
  for (const p of L.REPORT_PERIODS) {
    const r = L.spendingReport(list, p, TODAY);
    assert.equal(r.byDay.length, r.days);
    assert.equal(r.byDay[r.byDay.length - 1].date, TODAY);
    const sum = (xs) => Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100;
    assert.equal(sum(r.byDay.map((d) => d.amount)), r.total, p + ' days add up');
    assert.equal(sum(r.byCategory.map((c) => c.amount)), r.total, p + ' categories add up');
    r.byCategory.forEach((c) => assert.equal(sum(c.items.map((i) => i.amount)), c.amount, c.category + ' items add up'));
  }
  assert.equal(L.spendingReport(list, '7d', TODAY).byDay.find((d) => d.date === TODAY).amount, 0.3, '0.1 + 0.2 is exactly 0.3');
});

test('spendingReport: categories biggest first, items grouped by note ignoring case', () => {
  const list = [
    entry('2026-12-15', 'out', 'Food & snacks', 50, { note: 'Pizza' }),
    entry('2026-12-14', 'out', 'Food & snacks', 70, { note: ' pizza ' }),
    entry('2026-12-13', 'out', 'Food & snacks', 20, { note: 'Chai' }),
    entry('2026-12-12', 'out', 'Travel', 200, { note: 'Train ticket' }),
    entry('2026-12-11', 'out', 'Other', 5)
  ];
  const r = L.spendingReport(list, '7d', TODAY);
  assert.deepEqual(r.byCategory.map((c) => c.category), ['Travel', 'Food & snacks', 'Other']);
  const food = r.byCategory[1];
  assert.equal(food.items.length, 2);
  assert.deepEqual([food.items[0].name, food.items[0].amount, food.items[0].count], ['Pizza', 120, 2]);
  assert.equal(food.items[0].lastDate, '2026-12-15');
  assert.equal(r.byCategory[2].items[0].name, 'No note (Other)', 'entries without a note get a readable name');
  assert.equal(r.topItems[0].name, 'Train ticket');
  assert.ok(r.topItems.length <= 5);
  assert.equal(Math.round(r.byCategory.reduce((a, c) => a + c.share, 0) * 1000) / 1000, 1);
});

test('spendingReport: comparison with the period before, average and peak day', () => {
  const list = [
    entry('2026-12-16', 'out', 'Other', 70),
    entry('2026-12-12', 'out', 'Other', 30),
    entry('2026-12-05', 'out', 'Other', 50) // in the previous 7 days (Dec 3 - Dec 9)
  ];
  const r = L.spendingReport(list, '7d', TODAY);
  assert.equal(r.total, 100);
  assert.equal(r.prevTotal, 50);
  assert.equal(r.change, 100, 'twice as much = 100% more');
  assert.equal(r.avgPerDay, 14.29);
  assert.deepEqual(r.peakDay, { date: '2026-12-16', amount: 70 });
  assert.deepEqual(r.biggest, { note: '', category: 'Other', date: '2026-12-16', amount: 70 });
  const none = L.spendingReport([entry('2026-12-16', 'out', 'Other', 5)], '7d', TODAY);
  assert.equal(none.prevTotal, 0);
  assert.equal(none.change, null, 'no percentage when there was nothing before');
});

test('spendingReport: empty and income-only data give a clean empty report', () => {
  for (const list of [[], [entry('2026-12-16', 'in', 'Gift', 100)]]) {
    const r = L.spendingReport(list, '30d', TODAY);
    assert.equal(r.total, 0);
    assert.equal(r.count, 0);
    assert.equal(r.avgPerDay, 0);
    assert.deepEqual(r.byCategory, []);
    assert.deepEqual(r.topItems, []);
    assert.equal(r.peakDay, null);
    assert.equal(r.biggest, null);
  }
});

test('spendingReport: works across month and year ends', () => {
  const r = L.spendingReport([entry('2027-01-01', 'out', 'Other', 10), entry('2026-12-30', 'out', 'Other', 5)], '7d', '2027-01-02');
  assert.equal(r.from, '2026-12-27');
  assert.equal(r.total, 15);
  assert.equal(L.spendingReport([entry('2027-02-28', 'out', 'Other', 1)], 'month', '2027-03-01').total, 0, 'month view starts on the 1st');
});
