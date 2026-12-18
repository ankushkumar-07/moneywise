# Explanation video: script

The video is **English voice-over with English subtitles** (burned into the picture), about **2:55** long. The voice is an AI voice (Speko text-to-speech, Azure "Priya", Indian English). You can read the same script in your own voice if you prefer.

Layout follows the IAIB brief: intro and problem, who it helps, demo of all six features, how it was built and one problem solved, what comes next.

| Time | Scene | Narration |
|---|---|---|
| 0:00 | Logo and title | Hi! This is MoneyWise, a pocket money and savings tracker made for students. It shows you where your money goes, and turns your savings goal into one simple daily number. |
| 0:12 | Kabir's story | Meet Kabir. He gets pocket money, spends it on snacks, bus rides and books, and wants to save for headphones. But by the end of the month, he never knows where the money went. MoneyWise is built for students like him. It works on any phone, needs no login, and keeps your data on your own device. |
| 0:34 | Demo F1 | Let's try it. First, adding an entry. If I leave the amount empty, or type a negative number, the app tells me exactly what to fix. Now a valid one: fifteen hundred rupees of pocket money. It is saved instantly, and the balance updates. |
| 0:57 | Demo F5 | Next, a savings goal. Headphones, two thousand rupees, in twenty days. The goal card shows a progress bar, and the dashboard shows total received, total spent, and balance. |
| 1:12 | Demo F6 | Load the sample data, and the smart alerts appear. Save fifty-five rupees a day to reach your goal in twenty days. And, snacks are forty-five percent of your spending, with a donut chart showing every category. |
| 1:28 | Demo F2 | Everything is saved, newest first. Even after I refresh the page, nothing is lost. |
| 1:36 | Demo F4 | I can filter by type, category or dates, or search for a word, like pizza. |
| 1:43 | Demo F3 | Made a mistake? Edit any entry, or delete it, and the totals, chart and alerts update immediately. |
| 1:51 | Bonus: report | The spending report shows seven days, thirty days, or this month, by category and item. |
| 1:58 | Phone | It works just as well on a small phone, with big buttons and a bottom menu. |
| 2:04 | How it is built | How is it built? I vibe coded it with Claude, an AI assistant. The IAIB rules allow AI tools, and I list Claude in the README. It is plain HTML, CSS and JavaScript, with no libraries. Data lives in local storage, the chart is hand-drawn SVG, and money is counted in paise, so there are no rounding errors. Seventy-one automated tests check everything. One problem I solved: on small phones the date filters overlapped, so I redesigned the layout. |
| 2:43 | What next | Next, I would add CSV export, recurring pocket money, and an AI money coach. Thank you for watching MoneyWise. Save smart, spend wise. |

**About the AI statement.** The IAIB brief says: "AI tools and app builders are allowed. List every AI tool, app builder, library and other tool used in your README and submission form." So saying in the video that the app was vibe coded with Claude is allowed and honest. Also list Claude, the Speko AI voice, FFmpeg and Playwright in the README (already done) and in the submission form.

English subtitles for the video: [moneywise-english-subtitles.srt](moneywise-english-subtitles.srt).
