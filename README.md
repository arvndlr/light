# Light ✨

Your all-in-one daily life app: focus, health, money, sleep, hygiene, character, emotional intelligence, comedy, and freedom from social media, gambling, fast food and soda.

**Live app: https://arvndlr.github.io/light/**

It runs in any modern browser on a laptop or phone, works offline, and keeps all data **privately on the device** (no account, no server).

## Run it on your laptop

```bash
cd D:\Light
python -m http.server 5173
```

Then open http://localhost:5173. In Chrome/Edge, click the **install** icon in the address bar to get it as a desktop app.

## Run it on your phone

**Quick test (same Wi-Fi):** keep the command above running, find your laptop's IP (`ipconfig` → IPv4, e.g. 192.168.1.20) and open `http://192.168.1.20:5173` on your phone. Offline mode and "install" need HTTPS, so for daily use, host it:

**Recommended: free HTTPS hosting.** Upload this folder to GitHub Pages, Netlify Drop (drag & drop the folder at app.netlify.com/drop) or Cloudflare Pages. Open the link on your phone, then:
- **Android (Chrome):** ⋮ → *Install app* / *Add to Home screen*
- **iPhone (Safari):** Share → *Add to Home Screen*

Put the Light icon where your social media apps used to be.

## Your data

Data lives in the browser on each device. Your laptop and phone do **not** sync automatically. Use ⚙️ Settings → **Export backup** and **Import backup** to move data, and export now and then as a safety copy.

## What's inside

| Tab | What it does |
| --- | --- |
| **Today** | Level/XP orb, 10-min morning & evening check-ins, daily wisdom + EQ lesson + glow-up tip, goals & top 3 priorities, personalized recommendations, water tracker, daily quests, AM/PM hygiene, freedom streaks, joke of the day |
| **Voice log** (on Today) | Tap **Tell Light what you did**, then the mic, and say it like you'd tell a friend: "walked 20 minutes, drank 2 glasses of water, spent 500 for family, got paid 7,500". Light writes it down as a dated log entry and suggests where each part goes: spending, income, savings and loan payments to **Money** (with a category, counting toward your budget and savings goal), glasses to **Water**, a habit's name ticks that **habit**, minutes of walking or a workout to **Move**, "worked on X for an hour" to **Focus**, and it ticks matching **top priorities**, **hygiene** items and **goal** progress. English and Tagalog both work ("gumastos ng 200 sa pamasahe", "natanggap ang sweldo", "uminom ng tubig", "kahapon" for yesterday). You untick or change anything before saving, and **Undo** puts it all back. The rules run on the phone, no AI and no internet. Offline voice: in the **Android app** the phone's own speech recognizer is used, which works offline once the offline speech pack for your language is on; in Chrome voice may need internet, so use your keyboard's mic in the box (Gboard works offline with offline voice typing on) |
| **Habits** | Your daily habits with a big tick for each: **Morning walk**, **AWS study hour** and **Civil Service review** (weekdays), and **Read before bed** to start with. Each one shows its **current and best streak**, the share of planned days done in the last 30 days, and a 7-day row you can tap to fix a day you forgot. Rest days (like weekends for a weekdays-only habit) never break a streak. If you missed the last planned day, Light says so plainly, so you **never miss twice**. Add, rename, reorder or remove habits, pick their days, time and icon. Today shows a compact tick list, and the weekly review shows how each habit went. **Atomic Habits** built in: give each habit an **identity** ("I am a reader", every tick is a vote for it, counted over 30 days), a **cue** for habit stacking ("After I put my phone in another room"), and a **two-minute version** for hard days that still counts and keeps the streak (offered right in the "never miss twice" warning). Each habit shows how much 1% better each time adds up to, and the tab shows the four laws (obvious, attractive, easy, satisfying) and a tip of the day. The starter routine comes with these filled in |
| **Focus** | **Deep work**, after Cal Newport's book: today's focused minutes against your daily goal (60 min to start, change it in Settings), days in a row at goal, this week's total. Start a **deep work block** (25, 50 or 90 min, 50 by default) after a short **before you start** list: phone in another room, notifications and chats closed, one clear task. **Book deep work** on your Time schedule like a meeting with yourself, and start a booked block with one tap. An end-of-day **shutdown ritual** (look over tasks and messages, write down open loops, plan tomorrow's deep work, check tomorrow's calendar, then "Shutdown complete") with a workday streak; from 5:00 PM on workdays it shows in Today's **Next up**. **Embrace boredom**: a daily tick for waiting without your phone. Plus a 14-day chart, your recent sessions and a deep work idea of the day |
| **Money** | **Money you have** (cash, bank & e-wallets, savings, what you owe, what's owed to you, net worth), a **balance-over-time chart** (30 days, 3 months or 1 year, with lowest and highest points), an **Avoid** list built from your own records (money leaks, overspending, borrowing for daily spending, overdue loans) plus common money traps, **loans** (borrowed or lent, total with interest, due dates, payments until paid off), monthly budget ring, safe-to-spend per day, category breakdown, 14-day chart, and **editable records** for any month (tap a record to change or delete it) |
| **Time** | Your time as a resource: a **schedule** of time blocks (one-off or repeating on chosen weekdays, skip a day, copy the day before, or start from a typical day), **your 24 hours** split into invested, essentials, time leaks and unplanned, **where your time goes** (7 or 30 days, per category), **insights** (time leaks in days a year, sleep, exercise, best day, morning vs evening, week-over-week), and **what you could become**: hours per year and in 5 years for each thing you invest in, the skill level that buys you, and years to mastery. Sleep check-ins, focus sessions, exercise and social media minutes fill in automatically. With the **Android app**, **screen time per app** (today or 7-day average) fills in too — tap an app to set what its time counts as. **Open Light instead?**: choose apps like TikTok or Facebook and, when you open one, the Android app shows a card over it (time used today, your daily limit, who you're becoming) with **Open Light · 60 seconds** or **Continue** for a while; it comes back when you reach your limit, and counts how often you chose Light |
| **Feed** | TikTok-style full-screen reels with **For You / Saved** tabs, topic filters (Stories, Laugh, Wisdom, Learn, Tech, Mind, Glow-up, Money), a "•••" menu (More like this / Not interested / Copy) and vivid animated color themes per topic: swipe up (or arrow keys), double-tap to like, save, reflect, share. A "For You" algorithm learns from likes, saves and how long you stay on each card. It remembers what you have seen (across sessions), so nothing repeats until a whole category is exhausted — 680+ cards in total. Card types: inspiring stories (tap Read full story for the full read, lesson and a challenge), wisdom, **tech knowledge & quizzes** (AI, IoT, networking, IT support, software engineering), did-you-know science facts, word of the day, quizzes, this-or-that polls, jokes with punchline reveal, EQ & comedy lessons, glow-up tips, breathing resets, real-life challenges, and cards about your own progress |
| **Me** | **Who I am**: your top 5 values checked against how you really spend your days, your strengths (20 statements → top 3 and a growth edge), a personality snapshot (five big traits), **your formula for a good day** (what your best-mood days have in common, from your own check-ins) and habit patterns. **Future me**: the 1-year projection, **identities you choose** (software engineer, fit and strong, debt-free…) with daily votes, streaks and 1- and 5-year projections, and sealed **letters to your future self**. **Stats** lives here too |
| **Stats** (in Me) | Life Score + 6 areas (Health & Sleep, Physical, Mental, Career, Money, EQ & Joy) with trends, charts, **1-year "Future You" projection**, and "Know yourself" pattern insights on your bad habits |
| **Today → Right now** | A plan for the current part of your day (built from your wake/bed times): wake-up, deep work, midday, afternoon, evening, wind-down, sleep — each with suggestions that tick themselves off from your data, plus a full-day timeline |
| **Grow → Fitness** | 31 no-equipment home exercises (how-to, form tips, reps per level), 8 routines, a weekly plan, time-aware "recommended right now", and a guided interval player with voice cues |
| **Grow → Health** | Immunity habits, asthma basics, triggers (incl. Philippine context), exercising with asthma, foods, myths vs facts, emergency warning signs, guided breathing exercises, and optional asthma tracking (daily reliever/symptom/night log, 7-day control check, inhaler reminders in Today’s plan). General information — not medical advice. |
| **Grow** | Comedy gym + joke notebook, EQ lab, glow-up do/avoid guide, Freedom center (streaks, urge log, gambling help), journal, badges |
| **Focus timer** | 15/25/50/90-min sessions that log focused minutes automatically, keep running if you close the app, and notify you when done (opens from Focus or Today) |
| **Weekly review** | Every Fri–Sun: your week in numbers, best day, wins, goal progress sliders, one habit to improve and a commitment shown all next week |
| **Daily reward chest** | Complete both check-ins to open a chest: common, rare or legendary XP + a quote or joke |
| **Urge? button** | 90-second urge-surfing breathing, your "why", healthy alternatives; log "I beat it" (+XP) or an honest slip |

## Language

Settings → **Language · Wika** (also on the welcome screen): English or **Tagalog (Taglish)**. The whole interface switches, including dates in Filipino, coaching tips and insights. Feed cards, stories, exercise how-tos and health articles are still in English for now; they can be translated in batches by adding entries to `js/i18n-tl.js`.

## Simple mode

Light opens in **simple mode**: only what you use every day shows, with more room and fewer boxes. **Today** is the one place for your day: **Next up**, the **voice log**, a quick row (**Water**, **Spend**, **Move**, **Urge**), today's **habits**, your next **focus** block, your **goals** and top priorities, and the two check-ins. **Habits**, **Focus** and **Money** keep their main tools and drop the extra charts, tips and duplicate buttons. Every other page (**Time**, **Calendar**, **Feed**, **Me**, **Grow**) stays under **More**. They get the same calmer look: Time keeps your schedule and where your hours go, Me keeps your values, strengths, personality, good-day formula, future you and stats, Grow keeps every section (Health keeps the warning signs, asthma tracking, breathing and immunity habits), and the Feed is unchanged.

Settings → Appearance → **Show more features** brings back everything else: the level/XP orb, daily quests, today's guide, hygiene, freedom streaks, recommendations, the floating Urge button, and the extra charts. Nothing is ever deleted either way: every record stays on the device, and the setting only changes what is shown.

## Getting around

On a phone the bottom bar keeps the four tabs you use every day: **Today**, **Habits**, **Focus** and **Money**. Tap **More** for **Time**, **Calendar**, **Feed**, **Me**, **Grow** and Settings. On a laptop the side rail has room, so it shows every page you have turned on.

## Look & feel

Settings → **Appearance**: Auto / Dark / Light mode and four accent colors (Sunrise, Ocean, Aurora, Forest). The Today screen opens with a smart **Next up** card that always shows the single most useful thing to do right now.

## Reminders

Settings → **Add reminders to my calendar** downloads a calendar file with daily morning/evening check-in alarms and a Sunday weekly review. Open it on your phone to add them to Google/Apple/Outlook calendar. These are reliable even when the app is closed.

## Google Calendar

Under **More → Calendar** (in the side rail on a laptop, and from the Focus tab's "Google Calendar" button) you can connect your Google Calendar:

- **Day view**: swipe through the next 14 days on the date strip (dots show each day's event colors), and see the day as a timeline with **colored event cards** in your Google Calendar colors, all-day events on top, a red line for now, and your deep work blocks beside your events (a dashed card means it's in Light only). The first free stretch long enough for deep work today or tomorrow shows as **Free until … · Book deep work**.
- **Week view**: the next 7 days (or the 7 after), each with its events and a bar of how busy it is from 6 AM to midnight. Tap a day to open it.
- Tap any event for its details and **Open in Google Calendar**; tap a deep work block to start it or add it to Google. The gear button holds the account, the auto-add switch and Disconnect.
- A booked deep work block that **overlaps** a meeting or class says so, on the Calendar page and on the Focus tab.
- **Add deep work to Google Calendar**: when you book a block, tick "Also add it to my Google Calendar" (on by default once connected), or tap **Add to Google** on a block later. It shows up as "Deep work: …" in your own time zone.
- The shutdown ritual's "Check tomorrow's calendar" step shows tomorrow's first event.
- A copy of the 14 days stays on the device, so the page still works offline.

**Privacy.** Signed out, Light makes no request to Google and works fully offline, exactly as before. Signing in happens in Google's own window, so Light never sees your password. There is no Light server: the browser talks straight to Google. The sign-in lasts about an hour and is kept only in that browser tab (never in your saved data or backups); after that, tap **Refresh** and Google signs you back in. **Disconnect** tells Google to drop Light's access and deletes the calendar copy from the device. (The calendar copy is included when you export a backup.)

**Permissions (scopes).** Light asks for the narrowest Google Calendar permissions that do the job:

| When | Scope | What it allows |
| --- | --- | --- |
| Connect | `calendar.events.owned.readonly` | See events on calendars you own |
| The first time you add a deep work block to Google | `calendar.events.owned` | See, add and change events on calendars you own |

Light reads only your main (primary) calendar, and only ever adds its own "Deep work" events. It never deletes anything on Google Calendar.

**Android app.** Google doesn't allow its sign-in inside apps that show a website in a built-in browser, like the Light Android app. Use Light in Chrome (or install it from Chrome with ⋮ → *Install app*) for Calendar. The Android app keeps its own data, so the calendar shows where you connected it.

### One-time setup: your own Google sign-in key (about 10 minutes)

Light has no server, so you create a free Google OAuth client for your copy of Light once. You need a Google account; no billing is needed.

1. **Create a project.** Open https://console.cloud.google.com/, click the project picker at the top → **New project**, name it `Light`, and create it. Make sure it's selected.
2. **Turn on the Calendar API.** Go to **APIs & Services → Library**, search for **Google Calendar API**, open it and click **Enable**.
3. **Set up the consent screen.** Go to **APIs & Services → OAuth consent screen** (in newer consoles: **Google Auth Platform → Branding / Audience / Data access**):
   - User type **External**. App name `Light`, user support email and developer contact: your own email.
   - Under **Data access** (or **Scopes**), add `.../auth/calendar.events.owned.readonly` and `.../auth/calendar.events.owned`. (Optional: Light asks for them itself, this just shows them on the consent screen.)
   - Under **Audience** (or **Test users**), leave the app in **Testing** and add your own Gmail address as a **test user**. Only test users can sign in, which is what you want for a personal app.
4. **Create the client ID.** Go to **APIs & Services → Credentials** (or **Google Auth Platform → Clients**) → **Create credentials → OAuth client ID**:
   - Application type: **Web application**, name `Light web`.
   - **Authorized JavaScript origins**: add `https://arvndlr.github.io` (no `/light`, no trailing slash). To test on your laptop too, also add `http://localhost:5173`. Leave **Authorized redirect URIs** empty.
   - Click **Create** and copy the **Client ID** (it ends in `.apps.googleusercontent.com`). You don't need the client secret; never put it in Light.
5. **Give Light the client ID**, one of two ways:
   - On each device: open Light → **More → Calendar → One-time setup**, paste the client ID and tap **Save client ID**. It stays on that device.
   - Or once for every device: put it in `js/config.js` (`export const GOOGLE_CLIENT_ID = '….apps.googleusercontent.com';`), bump `VERSION` in `sw.js` and push. A web client ID isn't a secret (Google expects it to be in the page), but it's left empty in the repo so you choose.
6. **Connect.** Tap **Connect Google Calendar**. Google says the app isn't verified, because it's your own app in Testing: click **Continue**, tick the calendar permission and allow. Light shows your next 14 days.

**If something goes wrong:**
- *"Error 400: redirect_uri_mismatch" or "origin_mismatch"*: the address in step 4 must match exactly where you open Light (`https://arvndlr.github.io`).
- *"Access blocked: Light has not completed the Google verification process"*: add your Gmail as a test user (step 3).
- *"The Google Calendar API is turned off"*: do step 2 in the same project as the client ID.
- *The sign-in window doesn't open*: allow pop-ups for the site, or open Light in Chrome instead of the Android app.

## Safety nets

- **Undo** on every delete.
- **Automatic daily snapshot**: Settings → *Restore automatic snapshot* rolls back to how your data looked at the start of the day.
- **Schema migrations**: older saved data is upgraded automatically; corrupt fields are repaired instead of crashing.
- **Error boundary**: if a screen fails, you see a recovery card (with Export backup) instead of a blank page.

## Development

```bash
npm test        # 143 unit tests for the core logic (Node 20+, no dependencies)
npm start       # serve on http://localhost:5173
```

Tests also run automatically on GitHub for every push (`.github/workflows/test.yml`).
When you change any file, bump `VERSION` in `sw.js` so installed apps pick up the update (users see a "new version ready" prompt).

## Files

- `index.html`: app shell
- `css/styles.css`: styles
- `js/app.js`: UI — screens, check-in wizards, focus timer, modals, actions
- `js/core.js`: domain logic — scores, streaks, XP, quests, badges, projection, insights, reminders (pure, unit-tested)
- `js/store.js`: saving, schema migrations, daily snapshot
- `js/feed.js`: "For You" feed algorithm (pure, unit-tested)
- `js/icons.js`: the app's line-icon set (open `tools/icon-sheet.html` to preview them all)
- `js/fitness.js`: exercises, routines, interval logic (unit-tested)
- `js/plan.js`: time-of-day plan for Today (unit-tested)
- `js/figures.js`: animated exercise demo figures (pose + IK engine; preview all at `tools/figure-sheet.html`)
- `js/stories.js`: inspiring stories (true stories, fables, parables, originals)
- `js/tech.js`: tech knowledge cards + quizzes for the feed
- `js/me.js`: values, strengths and personality scoring, good-day formula, identities and their votes
- `js/habits.js`: daily habits, streaks that skip rest days, "never miss twice", Atomic Habits (identity votes, habit stacking, two-minute version; starter habits in `js/habits-seed.js`)
- `js/gcal.js`: Google Calendar sync: sign-in in the browser (Google Identity Services), the 14-day events copy, the Calendar agenda, clashes with deep work, and adding deep work blocks to Google (unit-tested)
- `js/config.js`: optional Google OAuth web client ID for every device (empty by default)
- `js/deep.js`: the Focus tab's logic: deep work stats, booked deep work blocks, the shutdown ritual and boredom reps (unit-tested)
- `js/voice.js`: the voice log: on-device word rules (English and Tagalog) that turn what you said into Money, Water, Habits, Move, Focus, priorities, hygiene and goal entries, saving with undo, and listening through the Android app's speech recognizer or the browser (unit-tested)
- `js/screen.js`: screen time per app from the Android app (sync, app categories, averages) and the Open Light instead? settings
- `android/`: Light for Android — a small native shell that opens the live web app and reads per-app usage (Settings → Usage access). Built and published by `.github/workflows/android.yml` as https://github.com/arvndlr/light/releases/download/android/light.apk
- `js/time.js`: time blocks, where your time goes, time insights and "what you could become"
- `js/health.js`: immunity & asthma content + 7-day asthma control check (unit-tested)
- `js/i18n.js` + `js/i18n-tl.js`: language switch: translates the rendered screen from a Taglish phrase list (exact phrases + patterns for text with numbers/names); `tools/collect-strings.js` lists every interface phrase
- `js/charts.js`: tiny SVG charts (rings, lines, bars, heatmap)
- `js/util.js`: date & text helpers
- `js/content.js` + `js/content-extra.js`: wisdom, lessons, jokes, quizzes, facts, words, tips (edit freely to add your own!)
- `tests/core.test.js`: unit tests
- `sw.js`, `manifest.webmanifest`, `icons/`: offline + installable app support
- `tools/make-icons.cjs`: regenerates the PNG icons (`npm run icons`)
