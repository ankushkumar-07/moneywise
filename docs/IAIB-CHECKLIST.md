# IAIB 2026 checklist: MoneyWise

This file copies what the IAIB 2026 screening brief asks for and shows where each point is in this repository. **Problem statement chosen:** *MoneyWise: Pocket Money and Savings Tracker.*

## 1. What the user logs

| Brief | In the app |
|---|---|
| Date | Date field (cannot be a future or impossible date) |
| Money in / out | "Money out" / "Money in" switch |
| Category | Money in: Pocket money, Gift, Other income. Money out: Food & snacks, Travel, Books, Entertainment, Shopping, Other |
| Amount (₹) | Positive amount, at most 2 decimals, up to ₹1 crore |
| Note | Optional, up to 80 characters, always shown as plain text |

## 2. Goal and dashboard

| Brief | In the app |
|---|---|
| Goal: target amount by a date | Goal card: name, target amount, date (must be after today, within 10 years) |
| Total money received | Dashboard totals |
| Total money spent and balance | Dashboard totals |
| Spending by category (chart) | Donut chart (hand-drawn SVG) with a legend |
| Progress toward the goal | Progress bar with 25 / 50 / 75 / 100% marks |

## 3. Required smart alerts

| Text in the brief | Text the app shows (with the sample data) |
|---|---|
| "Save ₹55 a day to reach your goal in 20 days." | "Save ₹55 a day to reach your goal in 20 days." |
| "Snacks are 45% of your spending." | "Food & snacks are 45% of your spending." |

Both are calculated from the user's own entries and goal. Load them with **More > Load sample data**.

## 4. The six mandatory features

| # | Feature | Where | Checked by |
|---|---|---|---|
| F1 | Add an entry, with validation (blank, negative, zero, text, 3 decimals, impossible and future dates) | `js/logic.js` `validateEntry`, `js/app.js` form | unit tests + browser test "F1" |
| F2 | Saved history, newest first, kept after refresh | `js/storage.js` (localStorage), `sortNewestFirst` | browser test "F1 + F2" |
| F3 | Edit and delete, everything updates at once | `js/app.js` `commit()` re-renders totals, chart, goal, alerts, report | browser tests "F3" |
| F4 | Filter by category and date range, and search | `filterEntries`, filter bar in the History panel | browser test "F4" |
| F5 | Goal, key totals, chart, progress bar | goal card, totals, donut chart | browser test "F5" |
| F6 | At least two smart alerts, one using dates | `buildAlerts` (7 kinds, 5 use dates) | browser test "F6" |

## 5. Rules and technical requirements

| Rule | Status |
|---|---|
| Works on laptop and phone; judges may use a small phone | Tested from a 280 px foldable to a 4K screen, phone and tablet, portrait and landscape; no sideways scrolling; touch targets at least 44 px |
| No login or sign-up | None |
| Data saved in the browser, no server | `localStorage`, with a safe in-memory fallback if storage is blocked |
| Sample or fictional data only | "Load sample data" is made up (Kabir-style student); no real details anywhere |
| List every AI tool, app builder, library and tool | README, section "Tools, libraries and AI used" |
| No passwords, API keys or secrets in the repo | None are used or stored |
| "This week" = last 7 days including today | `weekSpending` in `js/logic.js`; explained in the README |

## 6. Optional extras (up to 5 marks)

Monthly spending budget, no-spend streak, savings milestones and badges, **spending report** (last 7 days / 30 days / this month, by category and item), dark mode, installable app that works offline. The "AI money coach" idea from the brief is **not** built, because it needs a server and an API key (a key must never go in a public repo).

## 7. What to submit

| Item | Status |
|---|---|
| Public GitHub repo with all code and a README (description, features, screenshots, every tool) | Code and README are in this folder. **You:** upload it and make it public |
| Live app link that opens without login, kept live until 27 Dec 2026 | **You:** turn on GitHub Pages; test in a private window and on a phone |
| 2–3 minute explanation video (max 3 minutes), Unlisted YouTube or Google Drive "Anyone with the link" | Made (about 2:57). **You:** upload it to Google Drive and share with "Anyone with the link" |

Suggested video structure from the brief: 0:00 introduce yourself and the problem; 0:20 who it helps; 0:50 demonstrate all six features; 2:00 how you built it and one problem you solved; 2:40 what you would add next. The script in [VIDEO-SCRIPT.md](VIDEO-SCRIPT.md) follows it.

## 8. How it is marked (100 marks)

| Criterion | Marks | Where to look |
|---|---|---|
| Six required features work | 36 (6 each) | section 4 |
| Correct results and validation | 12 | `js/logic.js`, 49 unit tests, number rules in the README |
| How well the app solves the problem | 12 | goal maths, alerts, spending report |
| Design, usability and mobile experience | 12 | phone-first layout, bottom menu, dark mode, screenshots |
| Code and GitHub repository | 10 | small files, pure logic separated from the page, tests, README |
| Explanation video | 13 | [VIDEO-SCRIPT.md](VIDEO-SCRIPT.md) |
| Optional extras | 5 | section 6 |

Scoring for each feature: 6 = works fully on laptop and phone; 4 = one small issue; 2 = partly works; 0 = missing.

## 9. Dates

- Problem statement selection: 30 November to 19 December 2026.
- **Submission deadline: 19 December 2026, 11:59 PM IST.** Submit all three links before it.
- Live link must stay up until 27 December 2026 (Grand Finale shortlist announcement).

The official Screening Round Guidelines and Rules of Participation take precedence if anything differs.
