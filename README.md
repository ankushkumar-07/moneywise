<p align="center">
  <img src="assets/logos/moneywise-logo-1-bars-coin.svg" alt="MoneyWise logo" width="420">
</p>

# MoneyWise: Pocket Money and Savings Tracker

MoneyWise helps students see where their pocket money goes and how much to save each day to reach a goal. Add money in and money out, set a savings goal with a date, and the app shows your balance, a spending chart, a progress bar, smart alerts and a **spending report** (last 7 days, last 30 days or this month, by category and by item). It works on a phone, a tablet and a laptop, needs no login, and keeps everything in your own browser. It can also be installed like an app and opens offline.

Built for the **IAIB 2026 screening round** (problem statement: *MoneyWise*). Everything the brief asks for is listed, with where to find it in this repo, in [docs/IAIB-CHECKLIST.md](docs/IAIB-CHECKLIST.md).

- **Live app:**https://ankushkumar-07.github.io/moneywise/
- **Explanation video:** https://drive.google.com/file/d/13QZaEt6W3FxvUjd8P1xUIPVHNI4aXbv-/view?usp=sharing
  Script and subtitles: [docs/VIDEO-SCRIPT.md](docs/VIDEO-SCRIPT.md)

> All data in this project is made up. No real personal details are used.

## Who it helps

Students who get pocket money and want to save for something, like headphones, a bike or a trip, but do not know where their money goes. Example: Kabir wants to save ₹2,000 for headphones. He logs his pocket money and what he spends. MoneyWise shows his balance, which category eats most of his money, how close he is to the goal, and how much to save every day.

## Screenshots

| Dashboard (phone) | Chart (phone) | Validation (phone) |
|---|---|---|
| <img src="docs/screenshots/01-dashboard-phone.png" width="240" alt="Phone dashboard with goal progress, totals and smart alerts"> | <img src="docs/screenshots/02-chart-phone.png" width="240" alt="Spending by category donut chart"> | <img src="docs/screenshots/03-add-entry-validation-phone.png" width="240" alt="Add entry form showing validation messages"> |

| History and filter (phone) | Edit an entry (phone) |
|---|---|
| <img src="docs/screenshots/04-history-filter-phone.png" width="240" alt="History list filtered by category"> | <img src="docs/screenshots/05-edit-entry-phone.png" width="240" alt="Editing an existing entry"> |

| Spending report, 7 days (phone) | Report with items, 30 days (phone) | Report in dark mode (phone) |
|---|---|---|
| <img src="docs/screenshots/08-report-7days-phone.png" width="240" alt="Spending report for the last 7 days with a day-by-day bar chart"> | <img src="docs/screenshots/09-report-30days-items-phone.png" width="240" alt="Spending report for 30 days with categories opened to show items"> | <img src="docs/screenshots/12-report-dark-phone.png" width="240" alt="Spending report in dark mode"> |

**Tablet**

<img src="docs/screenshots/10-report-tablet.png" width="520" alt="Spending report on a tablet">

**Laptop**

![MoneyWise on a laptop](docs/screenshots/06-dashboard-laptop.png)

![Spending report on a laptop](docs/screenshots/11-report-laptop.png)

## Features

### The six required features

| | Feature | How it works in MoneyWise |
|---|---|---|
| F1 | **Add an entry** | Form with date, money in or out, category, amount and an optional note. It rejects blank fields, negative or zero amounts, text, more than 2 decimal places, impossible dates like 30 February, dates in the future, and notes over 80 characters. Each error appears next to its field. |
| F2 | **Saved history** | Every entry is saved in the browser (`localStorage`) and listed newest first. Entries are still there after a refresh or reopening the browser. |
| F3 | **Edit and delete** | Edit loads the entry into the form. Delete asks for confirmation. Totals, chart, progress bar and alerts all update straight away. |
| F4 | **Filter and search** | Filter by money in or out, category and a date range, and search by note, category or amount. Filters combine. A backwards date range shows a clear message. |
| F5 | **Goal and dashboard** | Set a goal name, target amount and date. The dashboard shows money received, money spent, balance, a donut chart of spending by category and a progress bar toward the goal. |
| F6 | **Smart alerts** | Alerts change as the data changes (see below). |

### Smart alerts

| Alert | Example | Uses dates? |
|---|---|---|
| Daily saving needed | "Save ₹55 a day to reach your goal in 20 days." | Yes |
| Biggest spending category | "Food & snacks are 45% of your spending." | No |
| This week vs last week | "You spent ₹230 this week, 18% less than last week (₹280)." | Yes |
| Inactive period | "You have not added an entry for 5 days (last: 12 Dec 2026)." | Yes |
| Goal reached, due today or overdue | "Goal reached!" or "Your goal date passed 3 days ago and you are ₹400 short." | Yes |
| Spent more than received | "You have spent ₹250 more than you received." | No |
| Monthly budget | "You are ₹50 over your monthly budget of ₹300." | Yes |

### Bonus features

- **Spending report** (last 7 days, last 30 days, this month). For each period it shows the total spent, the average a day, the number of entries, a comparison with the period before (for example "18% less than the 7 days before"), a bar for every day, and the highest-spending day. Spending is grouped **by category**, and tapping a category shows the **items** inside it (grouped by note, for example "Canteen lunch, 2 times, ₹125"). A "Biggest items" list shows the top 5. It updates straight away when entries are added, edited or deleted.
- **Monthly spending budget** with a progress meter and alerts at 80% and when over budget.
- **No-spend streak** that counts days in a row without spending.
- **Savings milestones** (25%, 50%, 75% and 100% of the goal).
- **Dark mode** that follows the phone or computer setting.
- **Install and offline:** it has a web app manifest and a service worker, so it can be added to a phone home screen and opens with no internet after the first visit. Data never leaves the device.

## How the numbers are worked out

- **Balance** = money received − money spent. Goal progress uses the balance (a negative balance counts as ₹0 saved).
- **Daily saving needed** = (goal amount − balance) ÷ days left, rounded **up** to a whole rupee, so saving that much each day really reaches the goal. Days left is the number of days between today and the goal date.
- **Category share** = money spent in that category ÷ total money spent.
- **"This week"** means the last 7 days, including today and the 6 days before. "Last week" is the 7 days before that.
- **Spending report periods:** *Last 7 days* = today and the 6 days before. *Last 30 days* = today and the 29 days before. *This month* = the 1st of this month up to today. Only "Money out" entries count. The comparison uses the same number of days directly before the period. Items are grouped by note, ignoring capital letters; an entry with no note is listed under its category name.
- **No-spend streak** counts days up to and including today with no spending, starting from the first record.
- Amounts are added up in paise (whole numbers), so there are no rounding surprises like 0.1 + 0.2.

## Phone and accessibility

- Designed phone first and checked on a 280 px foldable, small phones (320, 360, 375, 390, 412 px), landscape phones, tablets (768 and 1024 px, portrait and landscape), laptops (1366 px), a desktop (1920 px) and a 4K screen, in light and dark mode, with no sideways scrolling. A ₹1 crore entry or a very long word in a note does not break the layout.
- Buttons and fields are at least 44 px tall. A bottom bar on phones jumps to each section.
- Every field has a label and a clear error message. Keyboard focus is visible. The progress bars use `role="progressbar"`.
- Text colours meet the WCAG AA contrast ratio. Moving parts stop when the device asks for reduced motion.

## Run it locally

No build step and no install is needed to use the app.

```bash
# Option 1: open index.html in a browser
# Option 2: serve the folder
python3 -m http.server 8080
# then open http://localhost:8080
```

## Tests

```bash
npm test            # 49 unit tests for validation, dates, goal maths, alerts and the report (Node 18+)
npm install         # only needed for the browser tests
npx playwright install chromium
npm run test:e2e    # 22 browser tests: add, edit, delete, filters, goal, alerts, report, install/offline, phone, tablet and PC sizes
```

## Project structure

```
index.html            the page
css/styles.css        all styles (phone first)
js/logic.js           pure logic: validation, dates, totals, goal maths, alerts (no DOM)
js/storage.js         saves and loads data in localStorage, with a safe fallback
js/chart.js           the donut chart, drawn as plain SVG
js/app.js             connects the page to the logic: forms, rendering, events
tests/                unit tests and browser tests
assets/               logos, fonts and app icons
manifest.webmanifest  makes the app installable
sw.js                 service worker (opens offline after the first visit)
docs/IAIB-CHECKLIST.md        what the IAIB brief asks for and where it is in this repo
docs/SUBMISSION-GUIDE.md      steps to publish and submit
docs/VIDEO-SCRIPT.md          explanation video script and English subtitles
docs/screenshots/     screenshots used in this README
```

## Privacy

Everything stays in your browser. There is no account, no server, no tracking and no secrets in this repository. "Reset all data" in the **More** menu deletes it.

## Tools, libraries and AI used

**AI tools**

- **Claude (Anthropic)**, used through Claude Code ("vibe coding"): wrote the app code, tests, logo ideas, README and video script from my project brief. The IAIB rules allow AI tools. I reviewed the result and ran the tests.

**Libraries in the app:** none. The app is plain HTML, CSS and JavaScript, and the chart is hand-drawn SVG.

**Fonts** (self-hosted, free under the SIL Open Font License): DM Sans and Poppins.

**Development and testing tools:** Node.js and its built-in test runner (`node:test`), Playwright with Chromium (browser tests, screenshots and screen recording), Python `http.server` (local preview), fontTools (font subsetting and turning logo text into outlines), librsvg `rsvg-convert` (logo PNG export).

**Explanation video tools:** Claude (script and scene animation, written as HTML and CSS), Playwright (recording the real app), the **Speko** text-to-speech service with the Azure "Priya" Indian English voice (AI voice-over), and **FFmpeg** (joining scenes, English subtitles, sound effect).

**Hosting:** GitHub and GitHub Pages.

## What I would add next

- Export and import entries as a CSV file, so data can move between devices.
- Recurring entries, such as weekly pocket money.
- An AI money coach that reads the student's own totals and suggests next steps.
- Several goals at once.
