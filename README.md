# ClickUp Time by Developer

A Google Apps Script web app that shows your team's weekly time entries from ClickUp — grouped by developer, color-coded against targets, with a slide-in detail panel for reviewing and editing individual entries.

Built as a companion tool to [clickup-time-entries-sheet](https://github.com/your-username/clickup-time-entries-sheet).

---

## What it does

**Weekly overview**
- Each day's hours are shown under the day name in the calendar header (the week total and breakdown are in the summary card)
- Color-coded hours: green (on target), yellow (light/slightly over), red (anomaly), gray (no hours on a workday)
- Targets: 8h/day, 40h/week
- Week navigation (Prev / Next / This Week)
- Toggle between **All developers** and **⭐ Favorites**
- Star any developer to add them to your personal shortlist. Each person has their own list, keyed by the Google account they sign in with (the shared ticket → tag memory stays team-wide).

**Developer detail panel**
- Click any developer row to open a slide-in panel showing their full week of entries
- Entries grouped by day with daily totals
- Columns per entry: Custom Task ID | Task Name | Description | Time | Labels | Billable
- Custom task IDs displayed (e.g. `CTK-1234`) — clickable, opens the task in ClickUp in a new tab
- Inline editing: Description (textarea), Tags (comma-separated), Billable (toggle)
- Save button per row, active only when something changed
- Syncs directly to ClickUp on Save

**Split time entry**
- Entries ≥ 30 minutes show a ✂ Split button
- Expanding an inline panel below the entry with:
  - Duration dropdown (15-min intervals, from 15 min up to original − 15 min)
  - Task lookup by custom ID (type e.g. `CTK-456`, click Resolve, see task name)
  - Description, tags, and billable flag pre-populated from original, fully editable
- On save: original entry is shortened, new entry created on the target task
- Times are adjusted: new entry occupies the tail end of the original block
- Panel auto-refreshes after split to show updated durations

---

## Setup

### 1. Create the Apps Script project

1. Open a new Google Apps Script project at [script.google.com](https://script.google.com)
2. Create two files:
   - `Code.gs` — paste the contents of `Code.gs`
   - `Index.html` — paste the contents of `Index.html`

### 2. Configure your credentials

Credentials live in a **Google Sheet**, not in code. In `Code.gs`, set the one pointer constant:

```javascript
const SPREADSHEET_ID = 'YOUR_SPREADSHEET_ID'; // the Sheet holding the Config tab
```

In that spreadsheet, create a tab named **`Config`** with key/value rows:

| Key | Value |
|---|---|
| `CLICKUP_API_TOKEN` | your ClickUp API token (ClickUp → Profile → Apps → API Token) |
| `CLICKUP_TEAM_ID` | your ClickUp Workspace/Team ID |
| `ADMIN_EMAILS` | comma-separated Google emails of admins, e.g. `you@curotec.com, boss@curotec.com` |
| `TIMEZONE_OFFSET` | **No longer used (v2.1.0).** The app always runs on US Eastern time (America/New_York, daylight saving included). You can delete this row. |
| `PTO_TICKET` | *(optional)* the ticket all PTO time is logged to, e.g. `CTK-1644`. Entries on it count as **PTO** in the week breakdown, whatever their billable flag. Defaults to `CTK-1644` if omitted. |
| `BILLABLE_TARGET_ADMIN` | *(optional)* billable-rate target in %, for developers whose email is in `ADMIN_EMAILS`. Defaults to `60`. |
| `BILLABLE_TARGET` | *(optional)* billable-rate target in %, for everyone else. Defaults to `80`. |

Then create a second tab named **`Tags`** — the whitelist of tag names allowed on CSV import:

| Tag name | Display Name |
|---|---|
| `code review` | Code Review |
| `dev` | Dev |
| `programming` | Programming |
| … | … |

- Column **A (`Tag name`)** is the whitelist, matched case-insensitively. Only these tags may be used when importing time via CSV; a row with any other tag is blocked until fixed.
- Column **B (`Display Name`)** controls which tags appear in the CSV import **dropdown** — only tags with a non-empty Display Name are offered. Tags without one are still accepted if they arrive in a CSV (shown amber), but won't clutter the picker. The Display Name text itself is not shown or saved.
- The header row (`Tag name` / `Display Name`) is skipped automatically.

Optionally, add a third tab named **`TagRules`** to auto-suggest tags on import:

| Keyword | Tag name |
|---|---|
| `1:1` | `meetings/calls` |
| `meeting` | `meetings/calls` |
| `standup` | `meetings/calls` |
| … | … |

- Column **A (`Keyword`)** is matched as a **case-insensitive substring** of the entry description. Column **B (`Tag name`)** is the tag to suggest (must be a valid `Tags` name).
- **First matching row wins**, in sheet order — put your most specific keywords first.
- Suggestions only fill a row whose CSV `tag` column is empty; you can still change them in the preview. The tab is optional.

Optionally, add a tab named **`EventRules`** to auto-assign a ticket (and tag/billable) to recurring events on import:

| Title keyword | Ticket | Tag | Billable |
|---|---|---|---|
| `1:1` | `CTK-1200` | `meetings/calls` | `false` |
| `standup` | `CTK-1201` | `meetings/calls` | |
| … | … | … | … |

- Column **A (`Title keyword`)** is matched as a **case-insensitive substring** of the (cleaned) title. **First matching row wins**, in sheet order.
- A rule only fills what the CSV row left unspecified: **Ticket** is applied only when the row has no ticket (an explicit CSV ticket, or a `CTK-XXXX` found in the title, always wins). **Tag** is applied only when the CSV tag is empty (and must be a valid `Tags` name). **Billable** is applied only when the CSV row's billable column was blank — a value in the CSV always wins. Blank `Billable` means "no opinion".
- Ticket and tag are still resolved/whitelist-checked as normal. The tab is optional.

**Access model:**
- Emails in `ADMIN_EMAILS` see **all** developers and can edit any entry.
- Everyone else sees **only their own** time data — matched by their Google login email to their ClickUp member email (case-insensitive) — with full edit/split/delete/reassign on their own entries.
- If a viewer's email can't be determined or doesn't match a ClickUp member, they get a "You don't have access" screen and no data. (So a developer's ClickUp email must equal their Google login email.)
- The Config sheet should **not** be shared with developers — it holds the token and admin list.

**Editing Tags and Event Rules without opening the sheet (admins):** click the ⚙ **Settings** button (left of Refresh — visible to admins only) to edit these two tabs from inside the app. The **Tags** tab lets you set display names and **Sync from ClickUp** (adds new tags, drops removed ones, keeps your display names). The **Event Rules** tab lets you add, edit, and delete rules with the tag and billable fields as dropdowns. Changes save straight back to the config Sheet. Every settings action is re-checked server-side for admin access.

**Finding your Team ID:** In ClickUp, go to Settings → Workspace. The ID appears in the URL or under Workspace settings.

### 3. Deploy as a Web App

1. Click **Deploy → New deployment**
2. Type: **Web app**
3. Execute as: **Me**
4. Who has access: **Anyone within [your Workspace domain]**
5. Click **Deploy**
6. Copy the web app URL and share with your team

**Updating:** paste in **both** Code.gs and Index.html, then **Deploy → Manage deployments → edit → Version: New version → Deploy**, and hard-refresh. The version tag in the lower-right corner confirms it: grey means both files match, red ("UI v… · server v…") means one of them is stale.

> ⚠️ **Access control depends on this deployment setting.** Viewer identity comes from `Session.getActiveUser().getEmail()`, which only returns the real viewer email when the app is deployed **Execute as: Me** with access limited to **Anyone within your Workspace domain**, and the viewer is signed in with a domain account. If access is set to plain "Anyone", the email comes back empty and everyone (except the deployer) fails closed.

### 4. Permissions

On first run, Google will ask you to authorize:
- External URL requests (to call the ClickUp API)
- Script and user properties (favorites per person, ticket → tag memory, settings)

---

## Permissions & access

| Setting | Recommended value |
|---|---|
| Execute as | Me (the script owner) |
| Who has access | Anyone within your Workspace domain |
| ClickUp API token | Read + Write time entries |

---

## Appearance & theme

The app uses the **Curotec Design System**: navy `#222C47` text, electric blue `#3A66FF` for actions and billable time, the slate greys, and the **Plus Jakarta Sans** font (loaded from Google Fonts).

- **Light and dark.** The **Dark** switch in the header changes the theme. Your choice is saved for you (keyed by your sign-in email) and follows you to other computers.
- **Until you choose,** the app follows your computer's light/dark setting, and switches live when that changes.
- **Calendar colours:**
  - solid blue = billable
  - grey = non-billable
  - gold stripes = PTO
  - red stripes = PTO marked billable (a discrepancy)
- **Day panel:** each entry is a card. A thin blue or grey stripe on its left shows whether it's saved as billable.

## Color coding reference

### Day cells (vs 8h target)

| Hours | Color | Meaning |
|---|---|---|
| 7h – 9h | 🟢 Green | On target |
| 4h – 7h or 9h – 10h | 🟡 Yellow | Light or slightly over |
| < 4h or > 10h | 🔴 Red | Anomaly |
| 0h (weekday) | ⬜ Gray | No entries |
| 0h (weekend) | — | Expected |

### Weekly total (vs 40h target)

| Hours | Color |
|---|---|
| 36h – 44h | 🟢 Green |
| 24h – 36h or 44h – 50h | 🟡 Yellow |
| < 24h or > 50h | 🔴 Red |

---

## Editing entries

Fields you can edit from the detail panel:

| Field | How |
|---|---|
| Description | Inline textarea |
| Tags | Comma-separated text input |
| Billable | Toggle switch |

Changes are not sent to ClickUp until you click **Save** on that row. The Save button is disabled until you make a change, and clears after a successful sync.

## Splitting entries

Any entry ≥ 30 minutes shows a **✂ Split** button. Clicking it expands an inline form:

1. **Choose duration** — dropdown in 15-minute increments (minimum 15 min, maximum = original − 15 min)
2. **Enter target task** — type the custom ID (e.g. `CTK-456`) and click **Resolve** to confirm the task name
3. **Edit fields** — description, tags, and billable are pre-populated from the original but fully editable
4. **Split & Save** — reduces the original entry's duration and creates a new time entry on the target task

The new entry's start time is calculated so it occupies the tail end of the original time block. For example, if the original runs 1:00–2:00 PM and you split 30 min, the original becomes 1:00–1:30 PM and the new entry is 1:30–2:00 PM.

---

## Importing time from CSV

Open a **day** in your own week (click a day cell), then click **⬆ Import CSV** in the panel header. You import into **your own** timesheet only.

**When the button appears:**
- You're viewing your **own** week (admins: only when the developer you're viewing is yourself).
- The day is within the allowed window — **5 business days back through 5 business days ahead** (weekends skipped when counting). Admins have no window restriction.

**CSV format** (header row auto-detected; extra columns are ignored):

| Column | Required | Notes |
|---|---|---|
| `title` | ✅ | Becomes the entry description |
| `start` | ✅ | ISO datetime **with offset**, e.g. `2026-07-08T09:00:00-03:00` |
| `end` | ✅ | ISO datetime with offset; must be after `start` |
| `ticket` | ✅ | Custom task ID, e.g. `CTK-1234` |
| `billable` | — | Blank = billable; `false`/`no`/`0` = not billable |
| `tag` | — | Must be a name from the `Tags` sheet, or the row is blocked |

**How it works:**
- Only rows whose date matches the open day are shown; other days are ignored, so one weekly export can be imported one day at a time. Max **50 rows** per day.
- A **preview** lists the matched rows. Title, ticket, tag, and billable are editable; times are not (fix those in the CSV).
- Each ticket resolves against ClickUp and shows its **task name** in the Task column, as a check that you picked the right ticket. A ticket that can't be resolved shows **not found** and is blocked.
- **Ticket search.** If you type text that isn't a `CTK-XXXXX` ID (4+ characters), the Ticket field searches your ClickUp tasks by name (all words must match, open tasks) and shows matches; picking one fills in its ID. Typing a full `CTK-XXXXX` still uses it directly. The task list is cached for speed — use the **↻ refresh** control in the dropdown if you've just created a ticket and don't see it.
- The **tag** field stays disabled until a row's ticket resolves to a real task.
- **Tags are auto-suggested** for rows with an empty tag: first by keyword rules (`TagRules` tab), then by the last tag you imported for that same ticket. Suggestions are pre-fills you can change.
- Rows that **overlap** an existing ClickUp entry or another row in the file, have an **unresolved ticket**, or use a **tag not in the whitelist** are blocked and can't be imported (this prevents double-booking the same block of time).
- Import runs per row: valid rows import even if others fail, and each row shows an **imported** / **failed** result.

Always include the timezone offset in your timestamps so entries land on the right day and time.

### Editing an entry's time

In the day panel, **double-click an entry's time** to edit its start and end. The duration updates as you type; **✓** (or Enter) saves and **✕** (or Esc) cancels. Times must stay on the same day with the end after the start. If the new time overlaps another entry you'll get a warning, and clicking ✓ again saves anyway. Save or discard any unsaved description/tag edits in the panel first, since saving a time reloads the week. Running timers can't be edited.

### Moving and resizing entries in the calendar

Click the **✎** button in the calendar's top-left corner to turn on edit mode. Then drag a block's **bottom edge** to change its end time, or drag the **block itself** to move it within its day. Both snap to quarter-hours; a plain click still opens the entry.

- **Move and resize combine.** Each drag builds on the block's staged times, so you can move a block and then stretch it (or the other way round). Nothing is saved until you confirm.
- **Several blocks at once.** Every block you change keeps its own staged change, with its own **✓** / **✕**. A bar above the calendar shows "N staged changes · **Save all** · **Discard all**". Enter saves all; Esc discards (it asks first when there's more than one).
- **Overlaps are allowed while you work, not when you save.** A staged block is checked against where the other blocks are *staged* to go, so you can swap two blocks. If it overlaps, it stays where you put it, outlined in red, and its ✓ (and Save all) are disabled until it's clear. A block that's only clear once another staged change is saved (one half of a swap) can't be saved on its own; use Save all.
- **Save all** saves one change at a time (ClickUp has no multi-entry save). If one fails, the rest still save; the failed one stays staged with ⚠ and the reason on hover. Staged changes survive the reload that follows a save.
- **Leaving with unsaved changes.** Changing week, going back to the developer list, or turning off ✎ asks before discarding. Closing or reloading the tab shows the browser's own warning.
- Unsaved edits in the day panel must be saved or discarded first. Creating a new entry waits until staged changes are saved or discarded. Running timers and entries crossing midnight can't be moved or resized.

The day panel's time editor (above) is the one place where you can still save an overlap on purpose, with a warning and a second ✓.

### Adding entries from the calendar

In edit mode on **your own week**, drag on empty space in a day column to select a time range (quarter-hour snap, 15 minutes minimum, within the day). A plain click still opens the day. When you release, a **New entry** card opens at the top of that day's panel with the range filled in. Fill in:

- **Time:** start and end, still editable.
- **Ticket:** focus the empty field to pick from your 10 most-used tickets of the last 15 days, or type a ticket ID (e.g. CTK-1234) or at least 4 letters to search. The task name shows once it resolves. The importer rows offer the same list when their ticket field is empty.
- **Description:** required.
- **Tag:** only tags from the import whitelist. It's suggested from your TagRules and from the tag last used on that ticket, until you pick one yourself.
- **Billable:** on by default.

**Create** stays disabled, with the reason shown next to it, until the ticket resolves, there's a description, and the time doesn't overlap another entry. The selection opens the card even when it overlaps, so you can fix the time there. Entries are created through the same server path as the day import: always on your own timesheet (even for admins), and for non-admins only within the last 5 business days. After Create, the week reloads and the new entry is focused in the panel. The card is discarded when you cancel it, close the panel, open another day, turn off edit mode, or change week or developer.

### Time zones

Everything in the app is in **US Eastern time (ET)**, daylight saving included: the days, the daily and weekly totals, the calendar, every time shown, the 5-business-day import window, and how CSV rows are matched to days. A week runs Monday 00:00 to Sunday 24:00 ET. CSV times keep their own offset (e.g. `-03:00`), so imported entries land at the right moment.

The calendar can show a **second time zone** to the left of the ET hours, as in Google Calendar:

- **Auto (default):** your computer's zone. If your computer is on ET (or a zone with the same rules), no second column is shown.
- **To change it,** click the zone labels in the calendar's top-left corner (e.g. "GMT-3 · ET"). Pick Auto, None, or a zone from the list (US, Latin America, Europe, Asia, UTC). Your choice is saved for you and follows you to other computers.
- **Hovering a block** shows its time in both zones, e.g. "10:00 AM – 11:30 AM ET (12:00 PM – 1:30 PM GMT-3)".

### Week breakdown

The summary card shows the week's **Billable**, **Non-billable** and **PTO** hours next to the Week Total, and the three always add up to it. PTO is any entry on the `PTO_TICKET` ticket (default `CTK-1644`), whatever its billable flag; the rest are split by their billable flag. Running timers aren't counted until they're stopped. Before them, **Billable rate** is Billable ÷ (Billable + Non-billable), with PTO left out, as a whole percentage. It's green at or above the developer's target and red below it: `BILLABLE_TARGET_ADMIN` (default 60%) if the developer is an admin, `BILLABLE_TARGET` (default 80%) otherwise. The target follows the developer whose week it is, not the person viewing. A week with no billable or non-billable time shows "—".

### Searching

- **Developer list:** type in the search box in the top bar to filter developers by name or email (case- and accent-insensitive). **Esc** or **×** clears it; the search is kept when you come back from a developer's week.
- **Day panel:** type in the panel's search box to filter that day's entries by description, ticket ID, or task name. Editing an entry never hides it mid-edit. The search clears when you open a different day.

### Calendar view

Under the summary card, the **calendar grid** shows each entry as a block placed at its actual time, sized to its duration. Each day header shows that day's total hours, colour-coded. The top bar, summary card and calendar header stay fixed while only the hours scroll; the calendar fills the window up to 8 AM–5 PM ET (never less than about 5 hours, below which the page scrolls). Use it to spot gaps, overlaps, and odd hours, and to compare against your real calendar. It opens at 8 AM ET, and you can scroll inside it for the rest of the day. Billable entries are solid blue, non-billable grey, PTO entries gold-striped (red-striped if a PTO entry is marked billable, to flag it), overlapping entries are outlined red, and hovering shows full details. Click a block to open that day's panel focused on just that entry (the search box shows the focused entry; its **×**, **Show all**, or Esc brings back the rest), or click a day header or empty space in a day column to open the whole day; hovering a day highlights its column and header.

### Importing a whole week

Instead of importing one day at a time, you can import an **entire week** in one pass. On your own week view, click **⬆ Import week** in the top bar, left of Settings. It works just like the day import — same CSV format, same preview, same per-row blocking — with these differences:

- **When the button appears:** you're viewing your **own** week, and the displayed week is the **current week or the previous week**. Anything older or in the future hides the button. This applies to everyone, **including admins** — the week import is a personal convenience for reconciling a recent week, not a bulk tool, so it's held to the two-week bound for all users.
- The preview shows **every row in the displayed week**, **grouped by day** under a collapsible day header (click a day to fold it away; all days start expanded). A collapsed day's rows stay selected and still count. Rows are matched to the week you're viewing; rows outside it are ignored.
- Overlap detection runs across the **whole week's** existing entries and the whole file.
- Up to **50 rows** import at once. If the week has more, all rows still load — the **oldest** beyond 50 are marked *over limit* and deselected (the newest 50 are selected by default). You can untick a newer row and tick an older one to swap it in; ticking past 50 is refused.
- Entries always import to **your own** timesheet.

The original per-day **⬆ Import CSV** button in the day panel is unchanged and still available.

---

## File structure

```
clickup-time-by-developer/
├── Code.gs        # Apps Script backend (ClickUp API, favorites, access control, CSV import)
├── Index.html     # Web app frontend (table, panel, interactions, import modal)
├── README.md
└── CHANGELOG.md
```

---

## Related

- [clickup-time-entries-sheet](https://github.com/your-username/clickup-time-entries-sheet) — flat audit log of all time entries in a Google Sheet

---

## License

MIT
