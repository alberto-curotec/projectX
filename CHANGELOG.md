# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.1.0] — 2026-12-04

### Added
- **Second time zone in the calendar.** A column of hour labels left of the ET hours, as in Google Calendar; the corner reads e.g. "GMT-3 · ET".
  - **Auto by default:** the computer's own zone, and nothing extra when that zone follows ET's rules (e.g. Toronto).
  - **Picker:** click the corner labels for Auto, None, or a list of zones (US, Latin America, Europe, Asia, UTC). Half-hour zones label in half hours.
  - **Saved per person,** keyed by email (`tz2:<email>`) and cached in the browser. It comes back with the viewer context, so it follows people across computers.
  - **Tooltips:** hovering a block shows both zones.
- New server functions: `getSecondZonePref()` / `setSecondZonePref(pref)`.

### Changed
- **The app's main time zone is now US Eastern** (America/New_York, daylight saving included), for everyone, replacing the fixed `TIMEZONE_OFFSET`. It applies to:
  - days, and daily and weekly totals
  - calendar placement and every time shown (calendar, day panel, time editor, New entry card, importers)
  - the 5-business-day import window and CSV row→day matching
  - week boundaries: Monday 00:00 → next Monday 00:00 ET, normalised on the server whatever the browser sends
- **Daylight saving.** Calendar blocks are placed by ET clock time, so the 23- and 25-hour days when the clocks change still line up. Drag maths, time inputs and "midnight" use the real day length.
- **The calendar opens on 8 AM–5 PM ET** (it used to open on 8 AM–6 PM in the configured zone).
- Week labels, day headers and the panel date are read in ET, no longer in the browser's own zone.

### Removed
- `TIMEZONE_OFFSET` is no longer used. It's still read harmlessly if present, and the viewer context returns `timeZone` in place of `tzOffset`.

### Upgrade note
- Both files changed: replace Code.gs **and** Index.html, deploy a new version, and hard-refresh. The corner tag should read v2.1.0.
- **Day totals can shift for late-evening entries.** For example, an entry at 11:30 PM GMT-3 (9:30 PM ET) stays on the same day, but one at 1 AM GMT-3 now counts on the previous ET day.
- You can delete the `TIMEZONE_OFFSET` row from the Config sheet.

## [2.0.0] — 2026-12-04

A new major version for the redesign: the app looks and feels different everywhere. Nothing breaks — the Config sheet, server endpoints and stored data (favorites, tag memory, rules) carry over with no manual step. This release was briefly packaged as 1.31.0 and never deployed under that number.

### Added
- **Light and dark themes.** A **Dark** switch in the header.
  - Until a person chooses, the app follows their computer's setting, and switches live when it changes.
  - A choice is saved per person on the server (`theme:<email>` in script properties, like favorites) and comes back with the viewer context, so it follows them across computers.
  - The choice is also cached in the browser, so the page paints in the right theme before anything loads.
- New server functions: `getThemePref()` / `setThemePref(theme)`. `getViewerContext()` now includes `themePref`.

### Changed
- **New look, built on the Curotec Design System,** following the direction chosen on the design canvas: A's calm layout with B's solid blocks.
  - **Fonts and header:** Plus Jakarta Sans replaces DM Sans / DM Mono. The header shows the Curotec mark and "Time by Developer".
  - **Week summary:** no box. Large numbers with small captions; the billable rate is green or red against the target.
  - **Calendar:**
    - Rounded calendar, with sentence-case day names and pill-shaped hour chips.
    - Billable blocks are solid blue and non-billable blocks grey; PTO is gold-striped.
  - **Day panel:** entries are cards on a subtle background, with a thin stripe for billable (blue) or non-billable (grey), based on the saved state.
  - **Developer list:** cards with soft shadows and gradient initials, and a pill-shaped All / Favorites toggle.
  - **Controls:** buttons, inputs and toggles follow the design system — blue primary action, outlined secondary buttons, a blue focus ring, and the blue→cyan gradient on switches.
- Every colour in the stylesheet now comes from one set of theme variables (light by default, dark under `data-theme="dark"`). A test fails if a hard-coded colour slips back in.

### Upgrade note
- Both files changed: replace Code.gs **and** Index.html, deploy a new version, and hard-refresh. The corner tag should read v2.0.0.
- Everyone starts on their computer's light/dark setting. The Dark switch saves a choice per person.

## [1.30.0] — 2026-12-04

### Added
- **Several staged calendar changes at once.** Editing a second block no longer resets the first. Every block you move or resize keeps its own staged change, with its own ✓ / ✕.
  - **Save bar** above the calendar: "N staged changes · Save all · Discard all". Enter saves all; Esc discards (one change: right away; more: asks first).
  - **Overlaps are checked against where the other blocks are staged to go**, so two blocks can swap places. A block that's only clear once another staged change is saved can't be saved on its own (its ✓ says to use Save all).
  - **Save all** saves one change at a time and keeps going past failures. Failed changes stay staged, marked ⚠, with the reason on hover; re-editing a block clears its error. One reload at the end.
  - A staged block dropped on top of another is drawn on the **right half** of its slot, so the block underneath can still be grabbed (e.g. to finish a swap).
  - **Staged changes survive reloads** (after a single ✓, an import, a panel save or ↻). A stage is dropped only when its entry is gone or its saved times already match.
  - **Asks before discarding:** changing week (‹ › TODAY), going back to the developer list, or turning off ✎ opens an in-app "Discard N changes?" dialog. Closing or reloading the tab shows the browser's leave-page warning.
- **Favorites per person.** Each viewer now has their own favorites, stored under their sign-in email.

### Changed
- Dragging out a New entry no longer discards staged moves; **Create** stays disabled ("Save or discard the N staged calendar changes first") while any are pending, because creating reloads the week.
- Favorites are stored in script properties under `favorites:<email>`, and toggling uses a lock so quick clicks can't lose an update.

### Fixed
- **Everyone saw the deployer's favorites.** The web app runs as the deployer, so "user properties" were one shared store for every visitor.
  - The deployer's existing list moves to his own key automatically; the old copy is left in place as a safety net.
  - Everyone else starts with an empty list.
  - Ticket → tag memory deliberately stays shared team-wide.

### Upgrade note
- Both files changed: replace Code.gs **and** Index.html, deploy a new version, hard-refresh. The corner tag should read v1.30.0.
- Nothing to do for favorites: the deployer's list migrates on his first visit, and nobody else can pick it up.

## [1.29.2] — 2026-12-04

### Changed
- **Frequent tickets load ahead of time.** Selecting yourself as the developer now fetches the list in the background, so it's usually ready before you click a ticket field. Selecting someone else doesn't, since you can only create or import time on your own week.
- **No more silent wait.** If you click before the list arrives, the dropdown opens right away with "Loading your frequent tickets…" and fills in when ready. Only one request runs at a time, even if the prefetch and a click overlap. If the list comes back empty or the request fails, the dropdown closes.

## [1.29.1] — 2026-12-04

### Changed
- **Frequent tickets: 10 instead of 5.** The dropdown is taller (up to 360px) so all 10 fit without scrolling on most screens. The server cache key now includes the list size, so a cached 5-item list isn't served after upgrading.

### Upgrade note
- Both files changed: replace Code.gs **and** Index.html, deploy a new version, hard-refresh. The corner tag should read v1.29.1.

## [1.29.0] — 2026-12-04

### Added
- **Frequent-ticket suggestions.** Focusing an **empty** ticket field opens a dropdown of your 5 most-used tickets, headed "Your frequent tickets · last 15 days". It appears in the New entry card and in the day and week importer rows.
  - **Ranking:** your newest 100 time entries from the last 15 days, counted per ticket, with ties going to the most recently used. Any ticket can appear, PTO included.
  - **Whose entries:** always the signed-in viewer's own, even when an admin is viewing someone else's week, because both places only ever log time for you.
  - **Picking one** fills the field and runs the normal resolve, so the task name, tag suggestion and Create/import checks work as usual. Typing closes the list, and the existing search takes over; clearing the field reopens it. A prefilled importer row doesn't open it.
  - **Server:** new `getFrequentTickets()`, cached for 10 minutes per user (also cached in the page). If it fails or there are no recent entries, nothing opens.

### Upgrade note
- Both files changed: replace Code.gs **and** Index.html, deploy a new version, and hard-refresh. The corner tag should read v1.29.0 in grey.

## [1.28.1] — 2026-12-04

### Added
- **Version tag in the lower-right corner.** Small muted text (e.g. "v1.28.1") on every screen; it doesn't block clicks.
  - On load, the page asks the server for its version (`getAppVersion()`, new in Code.gs). If Code.gs and Index.html differ, the tag turns red and shows both, e.g. "UI v1.28.1 · server v1.28.0", with a tooltip saying to update the older file and deploy a new version.
  - New constants `APP_VERSION` (Code.gs) and `UI_VERSION` (Index.html), kept in sync with the header and this changelog.

### Upgrade note
- Replace **both** Code.gs and Index.html, then Deploy → Manage deployments → New version and hard-refresh. A grey tag means they match; a red one means one file is stale. (If Code.gs is older than 1.28.1 the server check can't run, so only the UI version shows.)

## [1.28.0] — 2026-12-04

### Added
- **Create time entries from the calendar.** In ✎ edit mode on your own week, drag on empty space in a day column to select a time. A plain click still opens the day.
  - **Selection:** it snaps to quarter-hours, is at least 15 minutes, stays within the day, and turns red if it overlaps an entry.
  - **New entry card:** releasing opens a card at the top of the day panel with:
    - editable start/end times
    - a ticket field that searches and resolves like the importer
    - a required description
    - a whitelisted tag, auto-suggested from TagRules and per-ticket memory until you choose one
    - Billable, on by default
  - **When Create is enabled:** only once the time is clear of other entries, the ticket resolves and there's a description. Until then the reason is shown beside the button. Unsaved panel edits also block it.
  - **Saving:** uses the existing `importTimeEntries` endpoint, so the day-import rules apply. Entries go on your own timesheet even for admins, non-admins are limited to the last 5 business days, and tags must be whitelisted. On success the week reloads and the new entry is focused; on failure the card stays with the server's message.

### Changed
- **Move and resize combine on the same block.** Each gesture starts from the block's staged times, so one ✓ / ✕ (Enter / Esc) confirms or discards the whole change. Starting to edit a different block discards the first block's staged change.
- **One overlap rule for calendar edits.** A move or resize that overlaps another entry is now staged rather than snapped back. The block is outlined red and ✓ is disabled, with the reason shown, until it's clear; Enter is refused too. This replaces 1.26.0's refuse-on-drop for moves and 1.23.0's warn-then-second-✓ for resizes.
  - The **day-panel time editor keeps warn + second ✓**, as the one deliberate way to save an overlap.

## [1.27.0] — 2026-12-01

### Changed
- **Daily hours moved into the calendar header; the heatmap table is gone.** Each calendar day header now shows the day name with that day's hours chip underneath, with the same colours and 2 decimals as before and "—" for empty weekend days. Clicking the header or its chip opens that day's panel, and the hover and selected-day highlights work as before.
- **Fixed layout: only the calendar's hours scroll.**
  - **What stays put:** the top bar, the summary card and the calendar header (day names and hours) no longer move.
  - **Calendar height:** the calendar fills the rest of the window, capped at 8am–6pm (10 hours), with spare space left below on tall screens. It never drops below about 5 hours, and on windows too short for that the page scrolls instead.
  - **Scroll position:** it still opens at 8am and keeps its scroll position across re-renders.

### Removed
- **The heatmap table** (`#mainTable`) and its column-alignment code from 1.21.0 (`syncHeatmapToCalendar` and the lead/trail spacer cells). Since the hours now live in the calendar header, there's nothing left to align.

## [1.26.0] — 2026-12-01

### Added
- **Move time entries in the calendar.** In ✎ edit-times mode, drag a block's **body** to move it within its day, keeping its duration. The bottom edge still resizes.
  - **Snapping and limits:** the new start snaps to the clock's quarter-hours (:00 / :15 / :30 / :45), and the block can't leave its day (start ≥ 00:00, end ≤ midnight).
  - **Clicks stay clicks:** a drag only starts after the pointer moves a few pixels, so clicking a block in edit mode still opens it in the day panel. The click that ends a drag doesn't.
  - **Stage, then confirm,** like resize: the block sits at its new position with the new time range and ✓ / ✕ (or Enter / Esc). Nothing is sent until ✓, and dropping back on the original time stages nothing.
  - **Collisions are blocked:** while dragging, a position that would overlap another entry outlines the block in red and the label shows ⛔. Dropping there is refused with a message naming the entry, and the block returns. The check runs again on ✓ in case the week changed since the drop. Running timers count as running until now.
  - **Same guards as resize:** blocked while the day panel has unsaved edits; running timers and entries split across midnight can't be moved; a ClickUp error keeps the staged move with its controls enabled.
  - Saves start and end together through the existing `updateTimeEntryTimes` endpoint, which already requires the entry to stay on its day.

### Notes
- Resizing (and the day-panel time editor) still **warn** on an overlap and allow saving on a second ✓; only moves block it.
- Moving changes the entry's **start** time. The first live check of start-time changes was the panel editor in 1.22.0; check one moved entry in ClickUp.

## [1.25.1] — 2026-12-01

### Changed
- **Billable rate moved to the front of the summary card's figures.** The order is now Billable rate, Billable, Non-billable, PTO, then Week Total.
- **The ⬆ Import week button moved to the top bar,** left of Settings, keeping its blue style. It shows in the same cases as before: your own week, current or previous week only. It now stays in a fixed spot instead of shifting with the summary card. The visibility check also requires the week view, so the button never appears on the developer list.

## [1.25.0] — 2026-12-01

### Added
- **Billable rate in the summary card,** after PTO. It's Billable ÷ (Billable + Non-billable) as a whole percentage, with PTO left out, so time off doesn't lower the rate.
  - **Colour:** green when the rate is at or above the developer's target, red below it. The comparison uses the rounded figure, so the colour always agrees with the number shown.
  - **No data:** "—" with no colour when the week has no billable or non-billable time (e.g. all PTO).
- **Per-developer target.** It follows the developer whose week it is, not the viewer: `BILLABLE_TARGET_ADMIN` if their email is in `ADMIN_EMAILS`, otherwise `BILLABLE_TARGET`. `getDeveloperWeekData` returns `billableTarget` and `memberIsAdmin`, using the member list already loaded for access control (no extra ClickUp call).
- **New optional Config keys `BILLABLE_TARGET_ADMIN` (default 60) and `BILLABLE_TARGET` (default 80).** A trailing % is accepted; anything that isn't a number from 0 to 100 falls back to the default.

### Upgrade note
- No action needed for 60% / 80%. To change either target, add the key to the Config sheet.

## [1.24.1] — 2026-12-01

### Added
- **PTO blocks have their own look in the calendar.** Entries on the PTO ticket (`PTO_TICKET`, default `CTK-1644`) are drawn with **grey diagonal stripes** instead of the billable/non-billable colours. A PTO entry marked **billable** is drawn with **red stripes and a red border** to flag the discrepancy, and its tooltip says "⚠ PTO marked billable". A billable PTO block that also overlaps another entry keeps the red overlap outline too. The summary card's PTO figure is unchanged (grey).

## [1.24.0] — 2026-12-01

### Added
- **Week breakdown in the summary card:** **Billable**, **Non-billable** and **PTO** hours for the displayed week, shown next to the Week Total with 2 decimals. The three always add up to the Week Total.
  - PTO is any entry on the PTO ticket, whatever its billable flag. The other entries are split by their billable flag.
  - The breakdown is calculated server-side in `getDeveloperWeekData` (new `metrics` and `ptoTicket` fields), in the same pass as the day totals, so the figures can't drift from them.
- **New optional Config key `PTO_TICKET`:** the ticket all PTO time is logged to, matched case-insensitively. It defaults to `CTK-1644` when the key is absent, so nothing needs adding to the sheet for the current setup.

### Fixed
- **Running timers no longer reduce the totals.** ClickUp reports a running timer with a negative duration, which was being added into its day cell and the Week Total. Running timers are now skipped when totals are calculated. They still appear in the calendar and the day panel as before.

### Upgrade note
- No action needed if PTO is logged to `CTK-1644`. If it's logged elsewhere, add a `PTO_TICKET` row to the Config sheet.

## [1.23.2] — 2026-11-17

### Fixed
- **Description box collapsed to zero height in the day panel.** Clicking one calendar block and then another (and, separately, clearing a text search after a Refresh, time save or import) revealed entries whose Description box had shrunk to nothing. The panel sized each Description box to its text *after* applying the current filter, and a hidden box measures 0 high, so any row hidden at that moment was stored at `height: 0px`. Boxes are now sized before the filter is applied, and as a safety net a box is re-sized whenever its row is revealed (or if it was ever left at 0 height). Introduced with the day-panel filtering in 1.21.0 / 1.22.1.

## [1.23.1] — 2026-11-06

### Changed
- **Week Total and the heatmap day cells now show 2 decimals** (e.g. 42.50h, 8.25h) instead of 1. Display only; colour thresholds are unchanged.

## [1.23.0] — 2026-11-06

### Added
- **Resize time entries in the calendar.** A ✎ button in the calendar's top-left corner turns on **edit times** mode (off by default; the button turns blue and the calendar gets an accent border). In edit mode, drag a block's **bottom edge** to change its end time.
  - The end snaps to the clock's quarter-hours (:00 / :15 / :30 / :45), with a 15-minute minimum and midnight as the limit. A floating label shows the new end time and duration while dragging.
  - **Stage, then confirm:** after the drag the block is outlined and shows the new end time with ✓ / ✕ (or Enter / Esc). Nothing is sent to ClickUp until ✓. Dropping back on the original end stages nothing, and a new drag replaces an earlier staged change.
  - **Same guards as the day-panel editor:** saving is blocked while the day panel has unsaved edits; an overlap shows a warning and needs a second ✓ (the staged label shows ⚠). Running timers and entries split across midnight have no handle.
  - Saving uses the existing `updateTimeEntryTimes` endpoint (end time only; the start is unchanged), then reloads the week. On an error the staged change stays, with the message in a toast.
  - Edit mode switches off when you change week or developer, and turning it off discards a staged change. The click that ends a drag doesn't open the day panel.

### Changed
- Esc no longer clears a day-panel entry focus while a calendar resize is staged (it cancels the resize instead).

## [1.22.2] — 2026-11-06

### Changed
- **A calendar-block focus now shows in the day-panel search box**, as a label like `📌 CTK-1640 · 10:30 AM` with an accent border, so the search box's **×** clears it (as do Show all and Esc). The label is display-only: the filter stays on that exact entry, so other entries on the same ticket remain hidden. Typing or pasting into the box replaces the label with a normal text search, and Backspace / Delete clears it.

## [1.22.1] — 2026-11-06

### Added
- **Clicking a calendar block focuses the day panel on that exact entry.** The panel opens on the block's day showing only that entry, with a "Showing 1 selected entry · Show all" line. It filters by entry, not text, so other entries on the same ticket stay hidden, and overlapping blocks select exactly the one clicked.
  - The focus clears with **Show all**, **Esc** (outside an input, so the time editor keeps its own Esc), typing in the panel search, opening a different day, or closing the panel. Clicking a block also clears any search text.
  - Clicking a day header, empty space in a day column, or a heatmap cell opens the day unfiltered.
  - The focus survives panel rebuilds of the same day (refresh, saving a time or description, import), so you can edit the focused entry and stay on it. If the focused entry no longer exists after a rebuild, the panel shows all entries.

## [1.22.0] — 2026-11-06

### Added
- **Edit an entry's start and end time from the day panel.** Double-click an entry's time to open an inline editor with browser time pickers for start and end (in the configured `TIMEZONE_OFFSET`), with the duration updating live. ✓ (or Enter) saves; ✕ (or Esc) cancels. Nothing is sent to ClickUp until ✓, and saving unchanged times just closes the editor.
  - End must be after start, and both stay on the entry's day.
  - If any entry in the panel has unsaved description/tag/billable edits, the time save is blocked with a message, because saving reloads the week and would discard them.
  - If the new time overlaps another entry, an inline warning names it; click ✓ again (with the same times) to save anyway. Changing either time resets the confirmation.
  - Running timers aren't editable (the time shows a tooltip explaining why).
  - After saving, the week reloads, so the panel, heatmap and calendar reflect the new time. Errors from ClickUp are shown in the editor and the controls re-enable.
- New endpoint `updateTimeEntryTimes({ entryId, startMs, endMs })`. Server-side it checks ownership (admins may edit any entry, consistent with other edits) on a single fetch, rejects running timers, requires end after start, keeps start and end on the entry's original day, and sends `start`, `end` and `duration` together.

### Upgrade note
- Changing an entry's **start** time uses a ClickUp update that this app hadn't sent before (end-time changes reuse the duration update that Split already relies on). Test it on one of your own entries, and check the result in ClickUp, before relying on it.

## [1.21.1] — 2026-11-06

### Added
- **Calendar day columns open the day panel.** Clicking a calendar day header, or empty space in a day column, now opens that day's panel (previously only the heatmap cells and the time blocks did). Clicking the hour gutter does nothing.
- **Day hover highlight.** Hovering a calendar day tints its whole column (header and body) and the matching heatmap cell. The tint is lighter than the selected-day highlight, so the two stay distinguishable.

## [1.21.0] — 2026-11-06

### Added
- **Developer search** in the top bar (developer list only, left of All / Favorites). Filters both Favorites and Team as you type, matching name and email, case- and accent-insensitive (e.g. "munoz" finds Muñoz). Empty sections hide; "No matches" when nothing fits. **×** or **Esc** clears it. The text is kept when you open a developer and come back with Back.
- **Day-panel search** in the day panel header (Import CSV moved next to ×). Filters entries as you type by description, ticket ID, and task name, case- and accent-insensitive, with an "N of M entries" / "No matches" line. **×** or **Esc** clears it. Rows are hidden, not removed, so unsaved edits on hidden rows are kept, and editing an entry never makes it disappear (the filter only re-runs when the search text changes). The search survives panel rebuilds (refresh, save, import) for the same day; opening a different day, or closing the panel, clears it.

### Changed
- **Week navigation is centered in the top bar.** The header is now three zones (left: logo + Back; center: ‹ date range › TODAY; right: search, view toggle, Settings, Refresh), with equal side columns so the week nav sits in the true center. This separates ‹ from Back to prevent misclicks.
- **Heatmap columns now line up with the calendar.** The heatmap's **Total** column is removed (Week Total in the summary card shows the same figure). A blank lead cell mirrors the calendar's hour gutter and a trailing cell mirrors its scrollbar; both widths are measured from the rendered calendar rather than hardcoded, so alignment holds whatever scrollbar the browser draws. The heatmap uses fixed table layout so the 7 day columns are equal.

### Removed
- `totalCell()` and the `.total-cell` style (no longer used).

## [1.20.0] — 2026-10-16

### Added
- **Calendar view under the heatmap.** A read-only Mon–Sun hour grid shows how the week's ClickUp time entries fill the day, for visual comparison against your real calendar. All 24 hours are loaded at 60px per hour, in the grid's own scroll box, which is sized to show 8am–6pm and opens at 8am. The page still scrolls normally around it.
  - Blocks are proportional to logged time and labelled with the ticket ID and description (ellipsis when long). Blocks 36px or taller (≥ 36 min) add a time-range line. Hover any block for full details: time range, duration, task, description, tag, billable, and an overlap warning.
  - Billable entries are midnight blue and non-billable entries neutral. **Overlapping entries sit side by side with a red outline.** A running timer is drawn to "now" with a dashed border. Entries crossing midnight are split across both days.
  - Clicking a block opens that day's detail panel.
  - The scroll position is kept when the view re-renders (e.g. clicking day cells or refreshing). It only resets to 8am when you switch developer or week.
- The calendar is built from the already-loaded week data, so there are no extra ClickUp calls and the same access scoping applies (admins see anyone, everyone else only themselves). Times use the configured `TIMEZONE_OFFSET`, the same as the heatmap.

## [1.19.0] — 2026-09-04

### Added
- **In-app Settings panel (admin-only).** A ⚙ Settings button appears left of Refresh for admins only; it opens a modal with two tabs that edit the config Sheet directly, so Tags and Event Rules no longer require opening the spreadsheet.
  - **Tags tab:** lists tag names (read-only, sourced from ClickUp) with an editable **Display Name** per row. A **Sync from ClickUp** button pulls the current time-entry tag list, adds new tags with a blank display name, drops tags no longer in ClickUp, and preserves existing display names. Only tags with a display name appear in the import dropdown (unchanged rule). No add/delete/rename by hand — the tag set mirrors ClickUp.
  - **Event Rules tab:** full add / edit / delete of rules (`Title keyword | Ticket | Tag | Billable`). Keyword and ticket are free text; Tag is a dropdown of tags that have a display name (a rule pointing at a now-missing tag is preserved and flagged ⚠); Billable is a dropdown (Billable / Non-billable / No opinion).
- Every settings endpoint (`getSettingsData`, `syncTagsFromClickUp`, `saveTagDisplayNames`, `saveEventRules`) re-checks admin server-side via `assertAdmin_()` — the hidden button is never trusted. Saves rewrite the whole target tab and bust the server-side config cache (`_validTagNames`, `_offeredTagNames`, `_tagRules`, `_eventRules`); last-write-wins.

### Notes
- Cache busting is per running instance, so an edit by one admin may take a short time to appear for a user whose instance is already warm (accepted by design). Tag sync uses the same `/team/{teamId}/time_entries/tags` namespace the importer validates against.


### Added
- **Week import preview is now grouped by day.** Rows sit under a full-width day-group header ("Tuesday, Sep 1") showing an "X of Y selected" tally that updates live. Click a header to **collapse or expand** that day; everything starts expanded. Collapsing is visual only — a collapsed day's rows stay selected and still count toward the footer total and the 50-row cap.

### Changed
- The week preview's per-row **Day** column is removed, replaced by the day-group headers. As a result the week and day previews now have the same column layout, and the cell-update helpers derive their column offset from a single `hasDayCol` flag (currently always false) rather than the import mode — removing the class of off-by-one bug fixed in 1.17.2.
- `updateImportRowClass` now preserves a row's collapsed state, so ticket-resolution write-backs don't un-hide rows inside a collapsed day.

### Notes
- The per-day import is unchanged. Collapse state is kept per-day in `state.csv.collapsedDays` and survives preview re-renders within a session.


### Fixed
- **Week import wrote the resolved task name into the Ticket column and left Task stuck on "resolving…".** The row-cell update helpers (`updateImportRowTask`, `updateImportRowBadge`) addressed the Task, Tag, and Status cells by fixed column index, which is off by one in the week preview because of its extra **Day** column. They now offset the index by the Day column in week mode, so task names, tag enable/disable, and status badges land in the correct cells. The per-day import was never affected (no Day column).
- While fixing this, `updateImportRowBadge` now uses the soft-cap-aware `rowChkDisabled` (matching the render and sync helpers) so a swapped-in over-limit row's checkbox isn't wrongly re-disabled after its ticket resolves.


### Changed
- **Week import no longer rejects a file with more than 50 rows.** Instead of blocking the whole import, all rows load into the preview and the **oldest** rows past the 50-row cap are marked **over limit** — shown but deselected, so the newest 50 are the default selection. A note at the top of the preview says how many were bumped.
- Over-limit rows are a **soft** cap: their checkbox stays enabled, so you can untick a newer row and tick an older one to swap it in. Ticking a row that would exceed 50 is refused with a toast. Select-all never auto-ticks the overflow. A defensive client-side trim keeps the 50 most recent if a selection ever slips past the cap, so the server's hard cap never rejects the whole batch.

### Notes
- The per-day import (still capped at 50 rows per day) and the backend's strict 50-row backstop are unchanged.


### Added
- **Whole-week CSV import.** A new **⬆ Import week** button in the developer card (left of the Week Total) imports an entire week in one pass, alongside — not replacing — the existing per-day **⬆ Import CSV** button. The preview shows every row falling in the displayed week with a new **Day** column, sorted oldest-first, and reuses the day import's whole preview machinery: ticket resolution, tag whitelist, `TagRules`/`EventRules`/per-ticket-memory precedence, billable/non-billable row tint, the total-time-to-import counter, and the select-all header checkbox. Overlap detection runs across the whole week's existing entries and the whole file. Max 50 rows per week.
- The button is shown only when you're viewing your **own** week **and** the displayed week is the current or previous week. This two-week bound is enforced server-side in a new `importWeekTimeEntries` endpoint (`assertWeekInWindow_`) and applies to **everyone, including admins** — unlike the day import's window, admins are **not** exempt, because the week import is a personal convenience rather than a bulk tool. Rows are validated against the displayed week server-side; a row outside it fails per-row rather than aborting the import.

### Notes
- The per-day import path (`importTimeEntries` and its UI) is untouched. The week import is a separate entry point and a separate backend function; the shared preview code branches on a `mode` flag on `state.csv`.



### Added
- **Event rules for CSV import** (new optional **`EventRules`** tab: `Title keyword | Ticket | Tag | Billable`). Recurring events like standups or 1:1s can be auto-assigned a ticket — and optionally a tag and billable flag — by matching a keyword against the (cleaned) title. First matching row wins, in sheet order. Rules fill only what the CSV row left unspecified: an explicit CSV ticket or a `CTK-XXXX` in the title always wins over a rule's ticket; a non-empty CSV tag wins over a rule's tag; and a billable value in the CSV always wins over a rule's billable (a blank `Billable` cell means "no opinion"). Ticket and tag are still resolved and whitelist-checked as usual.

### Changed
- The billable-row tint in the import preview is now midnight blue (was green).

---

### Added
- **Billable/non-billable rows are visually differentiated** in the import preview — billable rows carry a subtle green tint, non-billable rows a neutral tint. The tint updates live when a row's Bill checkbox is toggled, and composes with the existing dimming for blocked/excluded rows.
- **Total time to import** is shown in the footer next to the selection count (e.g. "6 of 9 row(s) selected · 5h 30m to import"), summing only the currently-selected, importable rows.
- **Select-all / deselect-all** checkbox in the preview table header. It toggles only selectable (non-blocked) rows, shows an indeterminate state when the selection is partial, and disables itself when no rows are importable.

---

### Changed
- **CSV import now strips ticket IDs from the description**, matching the GCal→ClickUp extension. A title like `CTK-1234 - Sprint planning` imports with the description `Sprint planning` instead of repeating the ticket ID. Uses the same `cleanTitle()` logic as the extension (removes every `[A-Z]+-\d+` token and trims surrounding whitespace, `|`, `-`, and en-dashes; falls back to the original title if cleaning empties it).

### Added
- **Ticket auto-detected from the title when the CSV ticket column is blank.** If a row has no ticket but its title contains a `CTK-XXXX`, that ID is extracted and used as the ticket before the title is cleaned — so a description-only calendar export still resolves and imports. An explicit CSV ticket column always takes precedence.

---

### Changed
- **Ticket search is now cached for speed.** Search was correct but slow — deep matches meant paging ~20 ClickUp calls (10–20s) on every keystroke-search. The workspace task list is now scanned once and cached per user (~6 hours, chunked across cache keys to fit size limits); every subsequent search filters the cache in-memory and returns near-instantly. Only the first search in a session (or after a refresh) pays the scan cost.
- Added a **↻ refresh** control in the search dropdown to rebuild the cached task list on demand (e.g. after creating a new ticket). The dropdown header shows whether results came from cache or a fresh scan, plus the match count.

### Notes
- Admin search diagnostics now report cache vs. scan, index size, and match count.

---

## [1.13.3] — 2026-07-14

### Changed
- **Ticket search now scans open tasks only and pages deeper.** Diagnostics showed the target tickets sat beyond the old 1,500-task scan cap (buried under recently-updated closed tasks). Search now excludes closed tasks (`include_closed=false`) and raises the scan cap to 30 pages (up to 3,000 tasks), still exiting early once 25 matches are found. This brings long-lived active tickets like maintenance subtasks into range. (The public ClickUp API has no true name-search endpoint, so this remains a scan-and-filter approach; extremely large workspaces may still not reach every task.)

### Added
- **Admin-gated search diagnostics.** The ticket search reports what the server actually scanned (pages, tasks, subtasks, matches, or the real error). The summary is shown as a toast only to admins; the full detail is always logged to the browser console. Replaces the earlier silent `catch` that masked failures.

---

## [1.13.2] — 2026-07-10

### Fixed
- **Ticket search returned nothing.** The search was limited to tasks assigned to you and only fetched the first page, so most tickets (e.g. ones assigned to others) never matched. It now searches **workspace-wide** by paging Get Filtered Team Tasks (the ClickUp API has no direct name-search endpoint), substring-matching every query word against task names, including closed/done tasks. Bounded to 15 pages / 25 matches to stay responsive.
- **Tag dropdown painted behind rows when a row wasn't selected for import.** The tag menu had the same stacking-context trap as the ticket dropdown. It's now portaled to `document.body` while open in all three places it's used (day-panel editor, split panel, and import preview), then returned to its cell on close. Orphaned menus are swept on panel/modal open and close.
- **"resolving…" shown for rows with no ticket.** A blank ticket now shows an empty Task cell (and stays neutral/unblocked-looking, just not importable) instead of a perpetual "resolving…". Only a non-empty, unresolvable ticket shows "not found".

### Backend (Code.gs)
- `searchMyTasks` replaced by workspace-wide `searchTasks(query)` (paged Filtered Team Tasks, `include_closed=true`, ordered by most-recently-updated); `searchMyTasks` kept as an alias.

---

## [1.13.1] — 2026-07-10

### Fixed
- **Ticket search dropdown rendered behind the row beneath it.** Fixed positioning wasn't enough — the dropdown was still trapped inside the dialog's stacking/overflow context. It's now portaled to `document.body` while open (and returned to its cell on close), so it always paints above everything. Orphaned dropdowns are swept on modal close and preview re-render.

---

## [1.13.0] — 2026-07-10

### Added
- **Ticket search in the import preview.** The Ticket field now does double duty: type a `CTK-XXXXX` ID to use it directly, or type 4+ characters of text to live-search your open ClickUp tasks by name (all words must match). Picking a result fills in that task's custom ID (or raw ID if it has no custom ID) and resolves it. Ported from the GCal→ClickUp extension; searches tasks assigned to you (import is self-only), debounced 400ms, capped at 10 results.

### Changed
- **Tag field disabled until the ticket resolves.** A row's tag dropdown is greyed out and non-interactive until its ticket resolves to a real task. This also fixes a rendering glitch where the tag menu could paint behind other rows when no ticket was set.

### Backend (Code.gs)
- New `searchMyTasks(query)`: self-assigned open-task search, word-substring match on task name, returns `{ id, name }` (≤10), non-throwing.

### Frontend (Index.html)
- Ticket combo-box with a per-row search dropdown (fixed-positioned to escape table clipping); result selection sets and resolves the ticket. Tag cell gains a disabled state tied to ticket resolution.

---

## [1.12.6] — 2026-07-10

### Fixed
- **"No time entries for this week." always showed.** The empty-state element was left permanently visible after 1.12.5 (the app has no generic `.hidden` rule, and it was no longer toggled). Removed the element entirely — the always-rendered zero row already conveys an empty week.

---

## [1.12.5] — 2026-07-10

### Fixed
- **Empty weeks now show the day cells.** Previously, a developer with no entries for the week rendered only a "No time entries" message, hiding the clickable day cells — which meant no way to open a day (or the Import CSV button) on a fresh/empty week. The weekly row now always renders (zeros for empty days), so days are always clickable and time can be imported into an otherwise-empty week.

---

## [1.12.4] — 2026-07-10

### Added
- **Screen lock during import.** While entries are being written to ClickUp, the import dialog shows a blocking overlay with a spinner and can't be edited, dismissed, or re-submitted until the import finishes (success or failure).

---

## [1.12.3] — 2026-07-10

### Changed
- Capped the import preview's tag column width (dropdown max 200px, selected tag truncates with an ellipsis) so a long selected tag no longer widens the column.

---

## [1.12.2] — 2026-07-10

### Changed
- Widened the CSV import dialog (`max-width` 920px → 1280px) for more room across the preview columns.

---

## [1.12.1] — 2026-07-10

### Fixed
- **Rows no longer auto-selected on load.** v1.12.0 started every row as `pending` (blocked) during async ticket resolution but never re-enabled the checkbox once a ticket resolved cleanly, so nothing stayed checked. Clean rows are now checked automatically once their ticket resolves; blocked rows (overlap, not-found, bad tag) stay unchecked.
- **Tag dropdown rendered broken for rows below the first.** The dropdown menu was `position: absolute` inside the scrolling preview table, so it was clipped by the table's overflow and painted through the rows beneath it (opacity stacking contexts). The open menu is now positioned `fixed` at the toggle's location, escaping all table clipping and stacking — and flips upward near the bottom of the viewport.

---

## [1.12.0] — 2026-07-10

### Added
- **Task titles in the import preview.** Each row's ticket resolves against ClickUp (lazily, cached per ticket) and shows its task name in a new **Task** column — a visual check that the ticket is correct. Unresolvable tickets show "not found".
- **Tag auto-suggest.** Rows with an empty tag are pre-filled: first by keyword rules, then by the last tag imported for that ticket. Both are editable in the preview.
  - New optional **`TagRules`** tab (`Keyword | Tag name`): case-insensitive substring match on the description, first matching row (sheet order) wins.
  - **Per-ticket tag memory**, stored per user via PropertiesService (like favorites), written only on successful import — the tag a row imports with becomes that ticket's remembered suggestion.
- **Dropdown filtering by Display Name.** The import tag dropdown now offers only `Tags` rows that have a Display Name (column B). Tags without one are still accepted from a CSV (shown amber) but don't clutter the picker.
- **50-row cap** per day's import (client pre-check + server enforcement), rejected with a clear message.

### Changed
- **Overlaps are now hard-blocked.** A row overlapping an existing ClickUp entry, or another row in the file, can no longer be re-checked and imported — its checkbox is disabled. This prevents double-booking the same block of time across tasks. (Reverses the earlier "unchecked but re-checkable" behavior.)
- **Unresolvable tickets are hard-blocked.** A well-formed but nonexistent `CTK-XXXXX` (which previously only failed at import time) is now blocked in the preview, with the ticket field flagged red.
- Editing a ticket in the preview re-resolves it and re-runs overlap detection, but does **not** backfill a tag (auto-suggest is computed once when the preview opens).

### Backend (Code.gs)
- `Tags` reader now tracks Display Name; new `getImportTagOptions` (offered tags) alongside `getImportTagWhitelist` (full accepted list).
- New `getTagRules` (`TagRules` tab), `getTicketTagMemory` / `setTicketTagMemory_` (PropertiesService), and `resolveTicketForPreview` (non-throwing resolver for the preview).
- `importTimeEntries` enforces the 50-row cap and writes per-ticket tag memory on success.

### Frontend (Index.html)
- Preview loads whitelist, offered tags, keyword rules, and tag memory together; auto-suggests tags; resolves tickets async with pending/found/not-found states; centralizes block logic in `rowBlocked`.
- Layout: added Task column; ticket input narrowed to 90px; task cell width-capped with ellipsis.

### Notes
- The diagnostic parse toast ("Parsed N rows, M on …") from 1.11.3 is retained by request.

---

## [1.11.3] — 2026-07-10

### Fixed
- **CSV preview never appeared.** The file parsed and matched rows to the day correctly, but `renderImportPreview` populated the modal body without removing its `hidden` class, so the preview stayed invisible (only the error path un-hid the modal). The preview now shows after rendering.

### Diagnostics
- A temporary toast after parsing reports how many rows were read and how many matched the open day (e.g. "Parsed 14 rows, 14 on 2026-07-09"). Kept for now to aid testing; will be removed once the feature is confirmed stable.

---

## [1.11.2] — 2026-07-10

### Fixed
- **Import CSV button never appeared for admins viewing their own timesheet.** `resolveViewer_` returned `matchedMemberId: null` for admins, so `viewingOwnTimesheet()` could never match and the button stayed hidden. `resolveViewer_` now resolves every viewer's own ClickUp member id (admins included), independent of their admin read/write breadth. This is the id used for self-scoping and the import assignee.

### Backend (Code.gs)
- `resolveViewer_` populates `matchedMemberId` for admins too (from their Google email → ClickUp member match).
- `importTimeEntries` self-assignee logic simplified accordingly (the previous inline fallback lookup is now redundant).

---

## [1.11.1] — 2026-07-10

### Fixed
- **Import CSV modal showed permanently (empty) on every screen.** The modal's `.import-modal.hidden` was overridden by its own `display: flex` because no matching hidden rule existed (the app has no generic `.hidden` utility — only element-specific ones). Added `.import-modal.hidden { display: none }` and `.btn-import.hidden { display: none }` so the modal stays closed until a CSV is chosen and the day-panel import button hides correctly when it shouldn't be shown.

---

## [1.11.0] — 2026-07-10

### Added
- **CSV time import (day-scoped, self-only).** In your own day panel, **⬆ Import CSV** opens an editable preview and bulk-creates time entries on your own timesheet. Only rows matching the open day are imported, so a single weekly export can be used one day at a time.
- **Import preview** with per-row status: overlaps against existing ClickUp entries (same task → "existing", different task → "conflict") and against other rows in the file ("csv overlap") are unchecked by default but re-checkable; title, ticket, tag, and billable are editable inline (times are fixed in the CSV).
- **Tag whitelist.** A new `Tags` tab (column A `Tag name`) defines valid import tags; rows with an unknown tag are hard-blocked until fixed. The preview's tag dropdown is sourced from this list.
- **Import window guardrail.** Non-admins may import only for a day within 5 business days back through 5 business days ahead (weekends skipped when counting); the button is hidden outside that window. Admins have no restriction.
- **`TIMEZONE_OFFSET` config row** (e.g. `-03:00`, default `-03:00`) now defines "the day" consistently across the app.

### Changed
- **Day bucketing now uses `TIMEZONE_OFFSET`** instead of the Apps Script server's timezone. The weekly heatmap and the import day-matching now agree, so late-night entries (e.g. `23:30 -03:00`) land on the correct day cell.

### Security
- Import is **self-only and server-enforced**: the assignee is always the viewer's own ClickUp member id — the client never supplies it. The 5-business-day window, the tag whitelist, and per-row day-matching are all re-validated server-side in `importTimeEntries`; client values are never trusted.
- Import fails closed for viewers with no email / no member match, exactly like the rest of the app.

### Backend (Code.gs)
- `getConfig` parses `TIMEZONE_OFFSET`; new `tzOffsetMinutes_`, `shiftedDate_`, `dayKeyForMs_`, `dayStringForMs_` helpers. `msToDayKey` routes through the configured offset.
- New `getViewerContext` (admin flag, own member id, tz offset for the client), `getValidTagNames_` + `getImportTagWhitelist` (reads the `Tags` tab), `businessDaysBounds_` + `assertDayInWindow_` (guardrail), and `importTimeEntries` (resolve ticket → create, import-what-you-can, per-row success/failure summary).

### Frontend (Index.html)
- Day-panel **Import CSV** button gated by `viewingOwnTimesheet()` + `dayInWindow()`; re-evaluated on panel open, refresh, and when viewer context loads.
- Ported CSV parser from the GCal→ClickUp importer; new import modal with editable preview, overlap detection, whitelist validation, and result badges.
- Tag dropdown builders are now source-aware (`data-source`): entry/split use the live workspace time-entry tags; the import preview uses the `Tags` whitelist.

### Deployment note
- Add the `TIMEZONE_OFFSET` row and the `Tags` tab to your Config spreadsheet before deploying. See README.

### Added
- **Per-user access control.** Non-admin viewers now see only their own time data; admins see everyone. Identity is the viewer's Google login email (`Session.getActiveUser().getEmail()`), matched case-insensitively against ClickUp member emails. Admins are listed in a new `ADMIN_EMAILS` row in the Config sheet (comma-separated).
- **Fail-closed by default.** If the viewer's email can't be determined (e.g. deployed outside the Workspace domain) or doesn't match any ClickUp member, they see a "You don't have access — contact your admin" screen and no data is returned.

### Security
- All filtering and ownership checks are **server-side**. The frontend never receives other users' data.
- Read scope: non-admins calling `getDeveloperWeekData` are forced to their own member id regardless of the id sent by the client.
- Write scope: `saveEntryChanges`, `splitTimeEntry`, `deleteTimeEntry`, and `reassignTimeEntry` verify entry ownership by fetching the entry server-side and comparing `entry.user.id` to the viewer's matched member id. `splitTimeEntry` reuses its existing entry fetch (no extra call) and forces the split's assignee to the viewer for non-admins.

### Backend (Code.gs)
- `getConfig` parses `ADMIN_EMAILS` (normalized lowercase/trim).
- New `getRawMembers_` (shared team fetch, guests excluded), `resolveViewer_` (`admin`/`scoped`/`no-email`/`no-match`), and `assertCanAccessEntry_` helpers.
- `getMembers` returns `{ accessDenied: true, reason }` when the viewer fails closed; otherwise scopes the list to the viewer for non-admins.

### Frontend (Index.html)
- `loadMembers` detects the `accessDenied` sentinel and renders a lock screen via new `renderAccessDenied`.

### Deployment note
- Web app must be deployed **Execute as: Me** + **Who has access: Anyone within [your Workspace domain]** for viewer email resolution to work. See README.

---

## [1.9.1] — 2026-06-30

### Fixed
- **Tags now actually save.** Tag changes reported "✓ Saved" but never reached ClickUp. The old `syncTags` helper used task-tag sub-endpoints (`POST`/`DELETE /time_entries/{id}/tags`) which don't apply to time-entry tags; the calls threw and were silently swallowed by a try/catch. Tags are now written via the time-entry update endpoint with `tag_action: 'replace'` in the same `PUT` as description/billable — atomic, and real failures now surface in the UI instead of being hidden.
- **Split entry tags** had the same root cause. Tags are now set inline in the create `POST` body (with `tag_action: 'replace'`) instead of a swallowed follow-up call.

### Backend (Code.gs)
- `saveEntryChanges` folds tags into the main `PUT` with `tag_action: 'replace'`; removed the `syncTags` helper entirely.
- `splitTimeEntry` sets tags inline on entry creation.

---

## [1.9.0] — 2026-06-30

### Added
- **Reassign time entry to a different task**: New "↪ Reassign" button on each entry row opens an inline panel (same resolve pattern as Split). Type a custom task ID (CTK-XXXXX), Resolve to confirm the task name, then Reassign — moves the entry to the new task via `PUT /time_entries/{id}` with `tid`. Shows the current task ID for reference and refreshes the panel from fresh data on success.

### Backend (Code.gs)
- New `reassignTimeEntry(entryId, newTaskId)` — updates a time entry's task association using the `tid` body field on the existing update endpoint.

---

## [1.8.1] — 2026-06-30

### Fixed
- **Refresh now rebuilds the open day panel.** Previously, clicking Refresh re-fetched the week data and re-rendered the heatmap but left the open day panel's DOM untouched — so an unsaved tag (or description/billable) change appeared to persist through a refresh, even though it was never saved to ClickUp. Refresh now re-opens the active day panel from the freshly fetched data, discarding any unsaved edits and showing the true current values.

---

## [1.8.0] — 2026-06-30

### Added
- **Tags single-select dropdown** in both entry edit rows and the split panel, replacing the free-text tags field. Pick-one behavior: selecting a tag replaces the entry's tag set (substitute to change; no deselect). Built with `data-tag` + event delegation — tag names never enter inline handlers.
- Workspace tags fetched lazily on first panel open, then cached for the session. Developer list and time screen never depend on the tag API.
- Foreign tags (on an entry but not in the workspace list) are kept, shown in amber with a "•" marker, and stay selectable so existing data is never lost.

### Backend (Code.gs)
- New `getWorkspaceTags()` using the dedicated time-entry tags endpoint `GET /team/{teamId}/time_entries/tags`, parsing `data.data[].name`. Single call, no space iteration, no `CLICKUP_SPACE_ID`. (Matches the approach used by the working GCal→ClickUp importer.)

---

## [1.7.0] — 2026-06-30

### Added
- **Delete time entry**: Trash icon (🗑) on each entry row, placed at the opposite end from Save. Click → inline two-step confirmation ("Delete?" pill + "✕" cancel). Three ways to back out: click ✕, click anywhere outside, or 4-second auto-revert. On confirm, deletes via ClickUp and refreshes the week view + day panel.

### Backend (Code.gs)
- New `deleteTimeEntry(entryId)` — deletes a time entry via `DELETE /team/{teamId}/time_entries/{entryId}` using the existing `clickupDelete` helper

---

## [1.6.2] — 2026-06-11

### Added
- Favorite star on the developer summary bar (time screen) — reflects current favorite status and toggles add/remove on click without leaving the screen

---

## [1.6.1] — 2026-06-11

### Changed
- Description field auto-resizes to fit content on render and grows as you type, so multi-line entries are fully visible without scrolling

---

## [1.6.0] — 2026-06-11

### Changed
- **Team list**: Guest users (ClickUp role 4) are now excluded from the developer list
- **Team list**: Members are sorted alphabetically by name (favorites still pinned at top, now alphabetical within their group)
- **Day panel**: Entries are sorted by start time, oldest first
- **Day panel**: Each entry now shows its start time (12-hour format) above the duration on the right

---

## [1.5.1] — 2026-06-10

### Fixed
- Task ID links now include the team ID in the URL path (`/t/{teamId}/{customId}`), matching the ClickUp URL format — previously the link was missing the team ID and returned "page unavailable"

### Added
- New `getTeamId()` backend function; frontend fetches it once at boot and stores in state for building task URLs

---

## [1.5.0] — 2026-06-10

### Changed
- **Clickable task IDs**: Task ID badges in the detail panel are now links that open the ClickUp task in a new tab, with a hover effect for discoverability

---

## [1.4.1] — 2026-06-01

### Fixed
- Fixed custom task ID lookup using the correct ClickUp API endpoint (`/task/{custom_id}?custom_task_ids=true&team_id=...`) — previous version used a non-existent endpoint format

---

## [1.4.0] — 2026-06-01

### Added
- **Custom task IDs**: Entry rows now show the ClickUp custom ID (e.g. `CTK-1234`) instead of the internal numeric ID
- **Split time entry**: Entries ≥ 30 minutes show a ✂ Split button that expands an inline panel
  - Duration dropdown in 15-minute intervals (from 15 min up to duration − 15 min)
  - Task lookup by custom ID with live resolution showing task name for confirmation
  - Description, tags, and billable flag pre-populated from the original entry, fully editable
  - On save: reduces the original entry by the split amount and creates a new entry on the target task
  - Start/end times are adjusted so the new entry occupies the tail end of the original time block
  - Tags synced to the new entry via the ClickUp tags endpoint
  - Panel auto-refreshes after a successful split to show updated durations

### Changed
- `formatEntry` now includes `customId` (from `task.custom_id`) and `end` timestamp
- Entry meta badge displays custom ID when available, falls back to internal task ID

### Backend (Code.gs)
- New function `lookupTaskByCustomId(customId)` — resolves a custom task ID to `{ taskId, taskName, customId }` via the ClickUp task endpoint with `custom_task_ids=true`
- New function `splitTimeEntry(payload)` — orchestrates the split: fetches original entry, PUTs reduced duration, POSTs new entry on target task, syncs tags

---

## [1.1.0] — 2026-05-29

### Changed
- Removed hardcoded `API_TOKEN` and `TEAM_ID` constants from `Code.gs`
- Credentials now read at runtime from a `Config` sheet in a separate Google Spreadsheet
- `SPREADSHEET_ID` remains in `Code.gs` as the only hardcoded value (not a secret — just a pointer)
- Config is cached per execution via `_config` so the spreadsheet is only read once per request, regardless of how many API calls are made
- Error messages now explicitly name which key is missing from the Config sheet (`CLICKUP_API_TOKEN` or `CLICKUP_TEAM_ID`) to make misconfiguration easier to diagnose

### Config sheet format
| Key | Value |
|---|---|
| CLICKUP_API_TOKEN | pk_xxxxxxx |
| CLICKUP_TEAM_ID | xxxxxxx |

---

## [1.1.0] — 2026-05-29

### Changed
- `CLICKUP_API_TOKEN` and `CLICKUP_TEAM_ID` moved out of `Code.gs` and into a `Config` sheet in a separate Google Spreadsheet
- `Code.gs` now only contains `SPREADSHEET_ID` — a non-secret pointer to where config lives
- `getConfig()` reads the Config sheet at runtime and caches the result for the duration of the execution, so the sheet is only hit once per request
- Error messages now tell you exactly which key is missing from the Config sheet if misconfigured
- Updated README setup instructions to reflect the Config sheet approach

---

## [1.0.0] — 2026-05-29

### Added

**Weekly overview table**
- One row per developer, columns Mon–Sun + Total
- Week navigation: Prev / Next / This Week button
- Week range label in header (e.g. "May 26 – Jun 1, 2026")
- Color-coded day cells: green (7–9h), yellow (4–7h or 9–10h), red (<4h or >10h), gray (0h on workday)
- Color-coded weekly total column against 40h target (green 90–110%, yellow 60–90% or 110–125%, red otherwise)
- Weekend cells display hours without color judgment

**Developer detail panel**
- Slide-in right panel on developer row click
- Shows developer avatar (or initials fallback), name, and week range in panel header
- Entries grouped by day with day-total chip (color-coded)
- Per-entry columns: Task ID badge, Task Name, Description (textarea), Tags (comma input), Billable (toggle), Duration
- Save button per row — disabled until a change is made, enabled on any edit
- On save: syncs Description and Billable via PUT, Tags via separate POST/DELETE endpoints
- Inline success (✓ Saved) and error feedback per row
- Panel closes with × button or remains open during week navigation (re-fetches entries for new week)

**Favorites**
- Star button (☆/⭐) on every developer row
- Favorites stored via PropertiesService — per Google account, independent across PMs
- Toggle between **All** view (developers with time OR favorited) and **⭐ Favorites** view (always shows favorited devs, even with 0h)
- Favorites sorted to top of table; remaining developers sorted alphabetically

**Data**
- Fetches all time entries for the team from ClickUp `/team/{id}/time_entries` endpoint
- Developer detail fetches entries filtered by `assignee` for the selected user
- All projects included — no list/project filter

**UI**
- Dark theme with DM Sans + DM Mono typography
- Loading overlay with spinner during week fetch
- Per-panel loading state while developer entries load
- Toast notifications for errors
- Responsive scrollbars, sticky table header, sticky day-group headers in panel
