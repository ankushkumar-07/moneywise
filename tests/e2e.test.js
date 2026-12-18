'use strict';
/*
 * End-to-end tests: open the real page in Chromium and use it like a person would.
 * Needs Playwright (dev only, not needed to run the app):  npm i -D playwright
 * Run with:  node --test tests/e2e.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff': 'font/woff', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

let server, browser, base;

test.before(async () => {
  server = http.createServer((req, res) => {
    const file = path.join(ROOT, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  base = 'http://localhost:' + server.address().port + '/';
  browser = await chromium.launch();
});

test.after(async () => {
  await browser.close();
  server.close();
});

/* ---------- helpers ---------- */

function pad(n) { return n < 10 ? '0' + n : String(n); }
function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function daysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); }
function daysAhead(n) { return daysAgo(-n); }

async function open(viewport, init) {
  const context = await browser.newContext({ viewport: viewport || { width: 390, height: 844 } });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  if (init) await page.addInitScript(init);
  await page.goto(base);
  page.problems = problems;
  page.ctx = context;
  return page;
}

async function addEntry(page, e) {
  await page.check(`input[name="type"][value="${e.type || 'out'}"]`, { force: true });
  if (e.date) await page.fill('#f-date', e.date);
  await page.selectOption('#f-category', e.category);
  await page.fill('#f-amount', String(e.amount));
  await page.fill('#f-note', e.note || '');
  await page.click('#entry-submit');
}

const rows = (page) => page.locator('#history-list .entry');
// Dialog buttons act on the dialog's close event, a moment after the click, so wait for the result.
const waitForRows = (page, n) =>
  page.waitForFunction((count) => document.querySelectorAll('#history-list .entry').length === count, n, { timeout: 4000 });
const dialogClosed = (page) => page.waitForSelector('#confirm', { state: 'hidden' });
// The visible sentence only (each alert also has a hidden screen-reader prefix like "Tip:").
const alertTexts = (page) => page.$$eval('#alerts-list .alert-text', (els) => els.map((e) => e.lastChild.textContent));

async function setGoal(page, name, target, date) {
  if (await page.locator('#goal-edit').count()) await page.click('#goal-edit');
  await page.fill('#g-name', name);
  await page.fill('#g-target', String(target));
  await page.fill('#g-date', date);
  await page.click('#goal-form button[type="submit"]');
}

/* ---------- tests ---------- */

test('loads cleanly with no errors and shows at least two alerts', async () => {
  const page = await open();
  assert.equal((await alertTexts(page)).length >= 2, true);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test('F1: validation rejects blank, negative, text, zero and future dates', async () => {
  const page = await open();
  await page.click('#entry-submit');
  assert.match(await page.locator('#err-category').innerText(), /category/i);
  assert.match(await page.locator('#err-amount').innerText(), /amount/i);
  assert.equal(await rows(page).count() , 0, 'blank form adds nothing');

  await page.selectOption('#f-category', 'Travel');
  for (const [bad, pattern] of [['-50', /negative/i], ['0', /more than/i], ['abc', /numbers only/i], ['12.345', /2 decimal/i]]) {
    await page.fill('#f-amount', bad);
    await page.click('#entry-submit');
    assert.match(await page.locator('#err-amount').innerText(), pattern, bad);
  }
  assert.equal(await page.locator('#f-amount').getAttribute('aria-invalid'), 'true');

  await page.fill('#f-amount', '40');
  await page.fill('#f-date', daysAhead(3));
  await page.click('#entry-submit');
  assert.match(await page.locator('#err-date').innerText(), /future/i);

  await page.fill('#f-date', '');
  await page.click('#entry-submit');
  assert.match(await page.locator('#err-date').innerText(), /choose a date/i);
  assert.equal(await rows(page).count(), 0);
  await page.ctx.close();
});

test('F1 + F2: add entries, newest first, totals update, data survives a reload', async () => {
  const page = await open();
  await addEntry(page, { type: 'in', category: 'Pocket money', amount: 1000, date: daysAgo(5), note: 'Monthly' });
  await addEntry(page, { type: 'out', category: 'Food & snacks', amount: 60, date: daysAgo(1), note: 'Samosa' });
  await addEntry(page, { type: 'out', category: 'Travel', amount: 40, date: daysAgo(3), note: 'Bus' });

  assert.equal(await rows(page).count(), 3);
  const notes = await page.locator('#history-list .entry-note').allInnerTexts();
  assert.deepEqual(notes, ['Samosa', 'Bus', 'Monthly'], 'newest first');
  assert.equal(await page.locator('#t-received').innerText(), '\u20B91,000');
  assert.equal(await page.locator('#t-spent').innerText(), '\u20B9100');
  assert.equal(await page.locator('#t-balance').innerText(), '\u20B9900');

  await page.reload();
  assert.equal(await rows(page).count(), 3, 'still there after refresh');
  assert.equal(await page.locator('#t-balance').innerText(), '\u20B9900');
  assert.deepEqual(await page.locator('#history-list .entry-note').allInnerTexts(), ['Samosa', 'Bus', 'Monthly']);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test('F3: edit changes the record, totals, chart and alerts straight away', async () => {
  const page = await open();
  await addEntry(page, { type: 'in', category: 'Gift', amount: 500, date: daysAgo(2), note: 'Gift' });
  await addEntry(page, { type: 'out', category: 'Travel', amount: 100, date: daysAgo(1), note: 'Auto' });
  await addEntry(page, { type: 'out', category: 'Books', amount: 100, date: daysAgo(1), note: 'Guide' });
  assert.ok((await alertTexts(page)).some((t) => /Books are 50% of your spending/.test(t) || /Travel is 50% of your spending/.test(t)));

  await page.locator('#history-list .entry', { hasText: 'Auto' }).getByRole('button', { name: /Edit/ }).click();
  assert.equal(await page.locator('#entry-submit').innerText(), 'Save changes');
  assert.equal(await page.inputValue('#f-amount'), '100');
  await page.fill('#f-amount', '300');
  await page.click('#entry-submit');

  assert.equal(await page.locator('#entry-submit').innerText(), 'Add entry', 'back to add mode');
  assert.equal(await rows(page).count(), 3, 'no duplicate created');
  assert.equal(await page.locator('#t-spent').innerText(), '\u20B9400');
  assert.equal(await page.locator('#t-balance').innerText(), '\u20B9100');
  assert.ok((await alertTexts(page)).some((t) => t === 'Travel is 75% of your spending.'), (await alertTexts(page)).join(' | '));
  assert.match(await page.locator('.donut').getAttribute('aria-label'), /Travel 75%/);

  await page.reload();
  assert.equal(await page.locator('#t-spent').innerText(), '\u20B9400', 'edit is saved');
  await page.ctx.close();
});

test('F3: edit can be cancelled, and edit can switch money in/out category list', async () => {
  const page = await open();
  await addEntry(page, { type: 'out', category: 'Travel', amount: 50, date: daysAgo(1), note: 'Bus' });
  await page.getByRole('button', { name: /Edit/ }).first().click();
  await page.fill('#f-amount', '999');
  await page.click('#entry-cancel');
  assert.equal(await page.locator('#t-spent').innerText(), '\u20B950');
  assert.equal(await page.inputValue('#f-amount'), '');
  await page.check('input[name="type"][value="in"]', { force: true });
  const options = await page.locator('#f-category option').allInnerTexts();
  assert.ok(options.includes('Pocket money') && !options.includes('Travel'));
  await page.ctx.close();
});

test('F3: delete asks first, can be cancelled, then removes and updates everything', async () => {
  const page = await open();
  await addEntry(page, { type: 'in', category: 'Pocket money', amount: 800, date: daysAgo(2) });
  await addEntry(page, { type: 'out', category: 'Food & snacks', amount: 200, date: daysAgo(1), note: 'Pizza' });

  await page.getByRole('button', { name: /Delete Food/ }).click();
  await page.click('#confirm-cancel');
  await dialogClosed(page);
  assert.equal(await rows(page).count(), 2, 'cancel keeps it');

  await page.getByRole('button', { name: /Delete Food/ }).click();
  await page.click('#confirm-ok');
  await waitForRows(page, 1);
  assert.equal(await page.locator('#t-spent').innerText(), '\u20B90');
  assert.equal(await page.locator('#t-balance').innerText(), '\u20B9800');
  assert.match(await page.locator('#chart-view').innerText(), /No spending to chart yet/);
  await page.reload();
  assert.equal(await rows(page).count(), 1, 'delete is saved');
  await page.ctx.close();
});

test('F4: filter by category, date range, money in/out and search', async () => {
  const page = await open();
  await addEntry(page, { type: 'in', category: 'Pocket money', amount: 1000, date: daysAgo(10), note: 'Monthly' });
  await addEntry(page, { type: 'out', category: 'Food & snacks', amount: 60, date: daysAgo(8), note: 'Samosa' });
  await addEntry(page, { type: 'out', category: 'Travel', amount: 45, date: daysAgo(4), note: 'Bus to school' });
  await addEntry(page, { type: 'out', category: 'Food & snacks', amount: 120, date: daysAgo(1), note: 'Pizza' });

  await page.selectOption('#flt-cat', 'Food & snacks');
  assert.equal(await rows(page).count(), 2);
  assert.match(await page.locator('#history-summary').innerText(), /Showing 2 of 4/);

  await page.fill('#flt-from', daysAgo(2));
  assert.equal(await rows(page).count(), 1);
  await page.click('#flt-clear');
  assert.equal(await rows(page).count(), 4);

  await page.fill('#flt-from', daysAgo(9));
  await page.fill('#flt-to', daysAgo(4));
  assert.equal(await rows(page).count(), 2, 'range includes both ends');
  await page.click('#flt-clear');

  await page.selectOption('#flt-type', 'in');
  assert.equal(await rows(page).count(), 1);
  const cats = await page.locator('#flt-cat option').allInnerTexts();
  assert.ok(cats.includes('Pocket money') && !cats.includes('Travel'), 'category list follows money in/out');
  await page.click('#flt-clear');

  await page.fill('#flt-q', 'PIZZA');
  assert.equal(await rows(page).count(), 1);
  await page.fill('#flt-q', '45');
  assert.equal(await rows(page).count(), 1, 'search by amount');
  await page.fill('#flt-q', 'zzz');
  assert.match(await page.locator('#history-list').innerText(), /No entries match/);
  await page.click('#btn-clear-empty');
  assert.equal(await rows(page).count(), 4);

  await page.fill('#flt-from', daysAgo(1));
  await page.fill('#flt-to', daysAgo(5));
  assert.match(await page.locator('#flt-error').innerText(), /Start date must be/);
  await page.ctx.close();
});

test('F5: goal validation, progress bar and daily plan', async () => {
  const page = await open();
  await addEntry(page, { type: 'in', category: 'Pocket money', amount: 900, date: daysAgo(1) });

  await page.click('#goal-form button[type="submit"]');
  assert.match(await page.locator('#err-g-target').innerText(), /target amount/i);
  assert.match(await page.locator('#err-g-date').innerText(), /choose the date/i);

  await page.fill('#g-target', '-20');
  await page.fill('#g-date', daysAgo(2));
  await page.click('#goal-form button[type="submit"]');
  assert.match(await page.locator('#err-g-target').innerText(), /negative/i);
  assert.match(await page.locator('#err-g-date').innerText(), /after today/i);

  await setGoal(page, 'Headphones', 2000, daysAhead(20));
  const bar = page.locator('#goal .track');
  assert.equal(await bar.getAttribute('role'), 'progressbar');
  assert.equal(await bar.getAttribute('aria-valuenow'), '45');
  assert.match(await bar.getAttribute('aria-valuetext'), /\u20B9900 saved of \u20B92,000/);
  assert.ok((await alertTexts(page)).includes('Save \u20B955 a day to reach your goal in 20 days.'), (await alertTexts(page)).join(' | '));

  // Adding money moves the bar and the daily amount.
  await addEntry(page, { type: 'in', category: 'Gift', amount: 400, date: daysAgo(0) });
  assert.equal(await bar.getAttribute('aria-valuenow'), '65');
  assert.ok((await alertTexts(page)).includes('Save \u20B935 a day to reach your goal in 20 days.'), (await alertTexts(page)).join(' | '));

  // Reaching the goal.
  await addEntry(page, { type: 'in', category: 'Gift', amount: 700, date: daysAgo(0) });
  assert.equal(await bar.getAttribute('aria-valuenow'), '100');
  assert.ok((await alertTexts(page))[0].startsWith('Goal reached!'));

  await page.reload();
  assert.match(await page.locator('#goal-title').innerText(), /Headphones/, 'goal survives refresh');
  await page.ctx.close();
});

test('F6: alerts react to the data, including date-based ones', async () => {
  const page = await open();
  await addEntry(page, { type: 'in', category: 'Pocket money', amount: 1000, date: daysAgo(6) });
  let texts = (await alertTexts(page)).join(' | ');
  assert.match(texts, /Set a savings goal/);
  assert.match(texts, /not added an entry for 6 days/, 'inactive-period alert uses dates');

  await addEntry(page, { type: 'out', category: 'Books', amount: 300, date: daysAgo(0) });
  texts = (await alertTexts(page)).join(' | ');
  assert.match(texts, /Books are 100% of your spending/);
  assert.doesNotMatch(texts, /not added an entry/);
  assert.match(texts, /You spent \u20B9300 this week and nothing the week before/);

  await addEntry(page, { type: 'out', category: 'Travel', amount: 900, date: daysAgo(0) });
  texts = (await alertTexts(page)).join(' | ');
  assert.match(texts, /Travel is 75% of your spending/);
  assert.match(texts, /You have spent \u20B9200 more than you received/);
  await page.ctx.close();
});

test('sample data gives the two example alerts from the brief', async () => {
  const page = await open();
  await page.click('#btn-sample-hero');
  const texts = await alertTexts(page);
  assert.ok(texts.includes('Save \u20B955 a day to reach your goal in 20 days.'), texts.join(' | '));
  assert.ok(texts.includes('Food & snacks are 45% of your spending.'), texts.join(' | '));
  assert.equal(await rows(page).count(), 14);
  assert.equal(await page.locator('#t-balance').innerText(), '\u20B9900');
  assert.ok(await page.locator('.donut-seg').count() >= 4);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test('bonus: monthly budget and no-spend streak', async () => {
  const page = await open();
  await addEntry(page, { type: 'in', category: 'Pocket money', amount: 2000, date: daysAgo(0) });
  await page.fill('#b-amount', 'abc');
  await page.click('#budget-form button[type="submit"]');
  assert.match(await page.locator('#err-budget').innerText(), /numbers only/i);
  await page.fill('#b-amount', '500');
  await page.click('#budget-form button[type="submit"]');
  assert.match(await page.locator('#budget-view').innerText(), /\u20B90 of \u20B9500 spent this month/);
  assert.match(await page.locator('#streak-view').innerText(), /1 day without spending/);
  await addEntry(page, { type: 'out', category: 'Shopping', amount: 600, date: daysAgo(0) });
  assert.ok((await alertTexts(page)).some((t) => /over your monthly budget of \u20B9500/.test(t)));
  assert.match(await page.locator('#streak-view').innerText(), /0 days/);
  await page.ctx.close();
});

test('notes are shown as plain text, never run as HTML', async () => {
  const page = await open();
  await addEntry(page, { type: 'out', category: 'Other', amount: 10, date: daysAgo(0), note: '<img src=x onerror="window.__hacked=1"><b>bold</b>' });
  assert.equal(await page.evaluate(() => window.__hacked), undefined);
  assert.match(await page.locator('.entry-note').innerText(), /<img src=x/);
  assert.equal(await page.locator('.entry-note b').count(), 0);
  await page.ctx.close();
});

test('broken saved data does not crash the app', async () => {
  const page = await open(null, () => {
    if (!sessionStorage.getItem('seeded')) { localStorage.setItem('moneywise.v1', '{not json'); sessionStorage.setItem('seeded', '1'); }
  });
  assert.equal(await rows(page).count(), 0);
  await addEntry(page, { type: 'out', category: 'Travel', amount: 20, date: daysAgo(0) });
  assert.equal(await rows(page).count(), 1);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test('reset all data clears everything after confirming', async () => {
  const page = await open();
  await page.click('#btn-sample-hero');
  await page.click('#menu summary');
  await page.click('#btn-reset');
  await page.click('#confirm-ok');
  await waitForRows(page, 0);
  assert.equal(await page.locator('#t-balance').innerText(), '\u20B90');
  await page.reload();
  assert.equal(await rows(page).count(), 0);
  await page.ctx.close();
});

test('no sideways scrolling on small phones and laptops, with plenty of data', async () => {
  for (const vp of [{ width: 320, height: 640 }, { width: 360, height: 740 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1366, height: 800 }]) {
    const page = await open(vp);
    await page.click('#btn-sample-hero');
    await addEntry(page, { type: 'out', category: 'Entertainment', amount: 12345678, date: daysAgo(0), note: 'A very long note that keeps going and going to test wrapping' });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.equal(over, 0, `horizontal overflow at ${vp.width}px`);
    await page.ctx.close();
  }
});

test('touch targets are at least 44px tall on a phone', async () => {
  const page = await open({ width: 390, height: 844 });
  await page.click('#btn-sample-hero');
  const small = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('button, select, input:not([type="radio"]), summary, .bottom-nav a').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.height < 43.5) out.push((el.id || el.className || el.tagName) + ' ' + Math.round(r.height));
    });
    return out;
  });
  assert.deepEqual(small, []);
  await page.ctx.close();
});

/* ---------- Spending report ---------- */

const reportNumbers = (page) => page.$$eval('#report-view [data-r]', (els) => Object.fromEntries(els.filter((e) => ['total', 'avg', 'count'].includes(e.dataset.r)).map((e) => [e.dataset.r, e.textContent])));

test('report: empty state, then 7-day / 30-day / month views with category and item breakdown', async () => {
  const page = await open();
  assert.match(await page.locator('#report-view .rempty').innerText(), /No spending in the last 7 days/);
  await addEntry(page, { category: 'Food & snacks', amount: 80, note: 'Pizza', date: daysAgo(1) });
  await addEntry(page, { category: 'Food & snacks', amount: 40, note: 'pizza ', date: daysAgo(3) });
  await addEntry(page, { category: 'Travel', amount: 50, note: 'Bus fare', date: daysAgo(9) });
  await addEntry(page, { category: 'Books', amount: 200, note: 'Maths guide', date: daysAgo(25) });
  await addEntry(page, { type: 'in', category: 'Gift', amount: 500, date: daysAgo(1) });

  // last 7 days: only the two pizzas
  assert.deepEqual(await reportNumbers(page), { total: '₹120', avg: '₹17.14', count: '2' });
  assert.equal(await page.locator('#report-view .rbar').count(), 7);
  const food = page.locator('#report-view details.rcat[data-category="Food & snacks"]');
  assert.equal(await food.locator('.ritem').count(), 1, 'Pizza and pizza are one item');
  assert.match(await food.locator('.ritem').innerText(), /Pizza[\s\S]*2 times[\s\S]*₹120/);
  assert.equal(await page.locator('#report-view details.rcat').count(), 1, 'income and older spending are not in this period');

  await page.click('#report-tabs [data-period="30d"]');
  assert.equal((await reportNumbers(page)).total, '₹370');
  assert.equal(await page.locator('#report-view .rbar').count(), 30);
  assert.equal(await page.locator('#report-view details.rcat').count(), 3);
  assert.equal(await page.getAttribute('#report-tabs [data-period="30d"]', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#report-tabs [data-period="7d"]', 'aria-pressed'), 'false');
  assert.match(await page.locator('#report-view .rtop').innerText(), /1[\s\S]*Maths guide[\s\S]*₹200/);

  await page.click('#report-tabs [data-period="month"]');
  const day = new Date().getDate();
  assert.equal(await page.locator('#report-view .rbar').count(), day);
  assert.deepEqual(page.problems, []);
  await page.ctx.close();
});

test('report: updates straight away when an entry is edited or deleted', async () => {
  const page = await open();
  await addEntry(page, { category: 'Shopping', amount: 300, note: 'T-shirt', date: daysAgo(0) });
  assert.equal((await reportNumbers(page)).total, '₹300');
  await page.locator('#history-list .entry').first().getByRole('button', { name: /Edit/ }).click();
  await page.fill('#f-amount', '250');
  await page.click('#entry-submit');
  assert.equal((await reportNumbers(page)).total, '₹250');
  await page.locator('#history-list .entry').first().getByRole('button', { name: /Delete/ }).click();
  await page.click('#confirm-ok');
  await dialogClosed(page);
  assert.match(await page.locator('#report-view .rempty').innerText(), /No spending/);
  await page.ctx.close();
});

test('report: sample data numbers match the alerts, and the open category stays open', async () => {
  const page = await open();
  await page.click('#btn-sample-hero');
  await page.waitForSelector('#report-view .rstats');
  assert.equal((await reportNumbers(page)).total, '₹230');
  assert.match(await page.locator('[data-r="compare"]').innerText(), /18% less/);
  await page.click('#report-tabs [data-period="30d"]');
  assert.equal((await reportNumbers(page)).total, '₹1,100');
  assert.match(await page.locator('#report-view details.rcat').first().innerText(), /Food & snacks[\s\S]*₹495[\s\S]*45%/);
  // closing a category survives a redraw (adding an entry redraws the page)
  await page.click('#report-view details.rcat summary');
  await addEntry(page, { category: 'Other', amount: 5, date: daysAgo(0) });
  assert.equal(await page.locator('#report-view details.rcat').first().evaluate((d) => d.open), false);
  await page.ctx.close();
});

test('report: no sideways scrolling and tappable tabs on phone, tablet and PC', async () => {
  for (const vp of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    const page = await open(vp);
    await page.click('#btn-sample-hero');
    for (const p of ['7d', '30d', 'month']) {
      await page.click(`#report-tabs [data-period="${p}"]`);
      const o = await page.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth, rep: document.querySelector('#report').scrollWidth > document.querySelector('#report').clientWidth }));
      assert.equal(o.over, false, `${vp.width}px ${p}: page scrolls sideways`);
      assert.equal(o.rep, false, `${vp.width}px ${p}: report overflows`);
    }
    const hs = await page.$$eval('#report-tabs button', (bs) => bs.map((b) => b.getBoundingClientRect().height));
    hs.forEach((h) => assert.ok(h >= 44, `${vp.width}px tab height ${h}`));
    await page.ctx.close();
  }
});

/* ---------- Installable app (PWA): manifest, icons, offline ---------- */

test('install: manifest and icons are valid, and the app opens with no internet after one visit', async () => {
  const page = await open();
  const m = await page.evaluate(() => fetch(document.querySelector('link[rel="manifest"]').href).then((r) => r.json()));
  assert.equal(m.short_name, 'MoneyWise');
  assert.equal(m.display, 'standalone');
  assert.ok(m.icons.some((i) => i.sizes === '192x192') && m.icons.some((i) => i.sizes === '512x512'));
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
  for (const i of m.icons) {
    const r = await page.evaluate((src) => fetch(src).then((x) => ({ ok: x.ok, type: x.headers.get('content-type') })), i.src);
    assert.ok(r.ok && r.type === 'image/png', i.src);
  }
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // the worker now controls the page
  await page.click('#btn-sample-hero');
  await page.waitForSelector('#report-view .rstats');
  await page.ctx.setOffline(true);
  await page.reload();
  assert.equal(await page.locator('#history-list .entry').count(), 14, 'saved data and the whole app load offline');
  assert.match(await page.locator('#report-view').innerText(), /Total spent/);
  assert.deepEqual(page.problems.filter((p) => !/Failed to load resource|net::ERR/.test(p)), []);
  await page.ctx.close();
});

/* ---------- Report with extreme values (regression: huge amounts and long words used to push the page sideways) ---------- */

test('report: a ₹1 crore entry and a very long unbroken note never cause sideways scrolling', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const seed = JSON.stringify({ version: 1, goal: null, budget: null, entries: [
    { id: 'a1', date: today, type: 'out', category: 'Shopping', amount: 9999999.99, note: 'Supercalifragilisticexpialidocious_unbreakable_word_without_spaces_1234567890_abcdefghij', createdAt: 1 },
    { id: 'a2', date: today, type: 'out', category: 'Food & snacks', amount: 20, note: '<img src=x onerror=alert(1)>', createdAt: 2 }
  ] });
  for (const vp of [{ width: 320, height: 640 }, { width: 360, height: 740 }, { width: 768, height: 1024 }, { width: 1366, height: 768 }]) {
    const page = await open(vp, `if (!sessionStorage.getItem('s')) { localStorage.setItem('moneywise.v1', ${JSON.stringify(seed)}); sessionStorage.setItem('s','1'); }`);
    await page.waitForSelector('#report-view .rstats');
    for (const p of ['7d', '30d', 'month']) {
      await page.click(`#report-tabs [data-period="${p}"]`);
      await page.$$eval('#report-view details.rcat', (ds) => ds.forEach((d) => { d.open = true; }));
      const o = await page.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth, rep: document.querySelector('#report').scrollWidth > document.querySelector('#report').clientWidth, imgs: document.querySelectorAll('#report img').length }));
      assert.equal(o.over, false, `${vp.width}px ${p}: page scrolls sideways`);
      assert.equal(o.rep, false, `${vp.width}px ${p}: report overflows`);
      assert.equal(o.imgs, 0, 'notes stay plain text');
    }
    assert.deepEqual(page.problems, []);
    await page.ctx.close();
  }
});
