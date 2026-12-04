// ============================================================
// ClickUp Time by Developer — Apps Script Web App
// Version: 2.1.0
// ============================================================

// Keep in sync with the header above, UI_VERSION in Index.html and the CHANGELOG.
const APP_VERSION = '2.1.0';

// ── Spreadsheet pointer (not a secret — just a pointer) ──────
const SPREADSHEET_ID = '1xFMDMGj5g7RCEKKvkMCh7npQub00ZyIC87Zg0ojEE4Y'; // Paste your Google Spreadsheet ID here

// ── Config cache (per execution) ─────────────────────────────
let _config = null;

function getConfig() {
  if (_config) return _config;

  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Config');
  if (!sheet) throw new Error('Config sheet not found. Create a sheet named "Config" in your spreadsheet.');

  const rows = sheet.getDataRange().getValues();
  const cfg  = {};
  rows.forEach(([key, value]) => {
    if (key) cfg[String(key).trim()] = String(value).trim();
  });

  const token  = cfg['CLICKUP_API_TOKEN'];
  const teamId = cfg['CLICKUP_TEAM_ID'];

  if (!token)  throw new Error('CLICKUP_API_TOKEN not found in Config sheet.');
  if (!teamId) throw new Error('CLICKUP_TEAM_ID not found in Config sheet.');

  // ADMIN_EMAILS: comma-separated, normalized (lowercase + trim). Optional.
  const adminEmails = (cfg['ADMIN_EMAILS'] || '')
    .split(',')
    .map(function(e) { return String(e).trim().toLowerCase(); })
    .filter(Boolean);

  // TIMEZONE_OFFSET: no longer used (v2.1.0 — the app runs on US Eastern,
  // APP_TIMEZONE). Still read so an old Config sheet doesn't break anything.
  const tzOffset = String(cfg['TIMEZONE_OFFSET'] || '-03:00').trim();

  // PTO_TICKET (v1.24.0): the ticket all PTO time is logged to. Optional;
  // defaults to CTK-1644. Entries on it count as PTO in the week metrics,
  // whatever their billable flag.
  const ptoTicket = String(cfg['PTO_TICKET'] || 'CTK-1644').trim().toUpperCase();

  // BILLABLE_TARGET_ADMIN / BILLABLE_TARGET (v1.25.0): billable-rate targets
  // in %, for developers who are admins (ADMIN_EMAILS) and everyone else.
  // Optional; default 60 and 80. Anything that isn't a number from 0 to 100
  // falls back to the default.
  const pct = function(v, dflt) {
    const n = Number(String(v === undefined ? '' : v).replace('%', '').trim());
    return (String(v || '').trim() !== '' && isFinite(n) && n >= 0 && n <= 100) ? n : dflt;
  };
  const targetAdmin = pct(cfg['BILLABLE_TARGET_ADMIN'], 60);
  const targetOther = pct(cfg['BILLABLE_TARGET'], 80);

  _config = {
    API_TOKEN:         token,
    TEAM_ID:           teamId,
    ADMIN_EMAILS:      adminEmails,
    TIMEZONE_OFFSET:   tzOffset,
    PTO_TICKET:        ptoTicket,
    BILLABLE_TARGET_ADMIN: targetAdmin,
    BILLABLE_TARGET:       targetOther,
    HOURS_TARGET_DAY:  8,
    HOURS_TARGET_WEEK: 40,
  };

  return _config;
}

// ── Timezone / day helpers (v2.1.0: US Eastern, DST included) ──
//
// The whole app runs on America/New_York: "the day" for totals, the calendar,
// CSV row→day matching and the import window. The TIMEZONE_OFFSET Config row
// is no longer used. The offset at a given instant comes from Apps Script's
// own time-zone rules, so daylight saving is handled.

const APP_TIMEZONE = 'America/New_York';

// Minutes to add to UTC to get ET wall time at that instant (-300 / -240).
function tzOffsetMinutesAt_(ms) {
  const z = Utilities.formatDate(new Date(Number(ms)), APP_TIMEZONE, 'Z'); // "-0500"
  const m = /^([+-])(\d{2})(\d{2})$/.exec(z);
  if (!m) return 0;
  return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

// A UTC instant (ms) shifted so getUTC* getters return ET wall time.
function shiftedDate_(ms) {
  return new Date(Number(ms) + tzOffsetMinutesAt_(ms) * 60 * 1000);
}

// ET midnight (UTC ms) of the day containing ms.
function zoneDayStartMs_(ms) {
  const DAY = 86400000;
  const z = shiftedDate_(ms).getTime();
  const midWall = z - (((z % DAY) + DAY) % DAY);
  const guess = midWall - tzOffsetMinutesAt_(ms) * 60000;
  return midWall - tzOffsetMinutesAt_(guess) * 60000;
}

// Day-of-week key in the configured zone.
function dayKeyForMs_(ms) {
  const d = shiftedDate_(ms);
  return ['sun','mon','tue','wed','thu','fri','sat'][d.getUTCDay()];
}

// YYYY-MM-DD in the configured zone.
function dayStringForMs_(ms) {
  const d = shiftedDate_(ms);
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const da = String(d.getUTCDate()).padStart(2, '0');
  return y + '-' + mo + '-' + da;
}

// ── Access Control ───────────────────────────────────────────
//
// Deployment MUST be "Execute as: Me" + "Who has access: Anyone within
// [your Workspace domain]" so Session.getActiveUser().getEmail() returns
// the real viewer email. Outside the domain it comes back empty → the
// viewer fails closed (no data). Admins (ADMIN_EMAILS in Config) see
// everyone; everyone else sees only the ClickUp member whose email
// matches their Google login. No match / no email = no access.

// Raw team members (before the Screen-1 shaping in getMembers).
// Shared by resolveViewer_ and getMembers to avoid a second /team call.
let _rawMembers = null;
function getRawMembers_() {
  if (_rawMembers) return _rawMembers;
  const cfg   = getConfig();
  const data  = clickupGet('/team');
  const teams = data.teams || [];
  const team  = teams.find(t => t.id === cfg.TEAM_ID) || teams[0];
  if (!team) throw new Error('Team not found. Check CLICKUP_TEAM_ID in your Config sheet.');
  _rawMembers = (team.members || []).filter(m => Number(m.user.role) !== 4); // exclude guests
  return _rawMembers;
}

// Resolves the current viewer's identity and access level.
// Returns { email, isAdmin, matchedMemberId, state }
//   state: 'admin' | 'scoped' | 'no-email' | 'no-match'
function resolveViewer_() {
  const cfg = getConfig();

  let email = '';
  try { email = (Session.getActiveUser().getEmail() || '').trim().toLowerCase(); }
  catch (e) { email = ''; }

  if (!email) {
    return { email: '', isAdmin: false, matchedMemberId: null, state: 'no-email' };
  }

  // Resolve this viewer's own ClickUp member id (may be null if their Google
  // email isn't a workspace member). Used for self-scoping (own-timesheet
  // checks, import assignee) — independent of admin read/write breadth.
  const ownId = (function() {
    const m = getRawMembers_().find(function(mm) {
      return String(mm.user.email || '').trim().toLowerCase() === email;
    });
    return m ? String(m.user.id) : null;
  })();

  if (cfg.ADMIN_EMAILS.indexOf(email) !== -1) {
    return { email: email, isAdmin: true, matchedMemberId: ownId, state: 'admin' };
  }

  if (ownId) {
    return { email: email, isAdmin: false, matchedMemberId: ownId, state: 'scoped' };
  }

  return { email: email, isAdmin: false, matchedMemberId: null, state: 'no-match' };
}

// Throws unless the viewer is an admin or owns the given entry.
// Ownership is verified server-side by fetching the entry and reading
// entry.user.id — never trusted from the client.
function assertCanAccessEntry_(viewer, entryId) {
  if (viewer.isAdmin) return;
  if (viewer.state !== 'scoped') throw new Error('Access denied.');

  const cfg     = getConfig();
  const current = clickupGet('/team/' + cfg.TEAM_ID + '/time_entries/' + entryId);
  const entry   = current.data || current;
  const ownerId = String((entry.user && entry.user.id) || '');

  if (ownerId !== viewer.matchedMemberId) throw new Error('Access denied.');
}

// Lightweight identity for the client: admin flag, the viewer's own member id,
// and the configured tz offset (so the frontend can compute the day window and
// decide whether to show the day-panel Import button). Never returns others'
// data. Denied viewers get { accessDenied, reason }.
function getViewerContext() {
  const viewer = resolveViewer_();
  if (viewer.state === 'no-email' || viewer.state === 'no-match') {
    return { accessDenied: true, reason: viewer.state };
  }
  return {
    isAdmin:         viewer.isAdmin,
    matchedMemberId: viewer.matchedMemberId, // null for admins
    timeZone:        APP_TIMEZONE,              // v2.1.0 (replaces tzOffset)
    themePref:       getThemePref(),
    secondZonePref:  getSecondZonePref(),      // v2.1.0: '' (auto) | 'none' | zone name           // v2.0.0: 'light' | 'dark' | '' (follow the computer)
  };
}

// ── Theme preference — per person (v2.0.0) ──────────────────
// Like favorites: keyed by the viewer's sign-in email in ScriptProperties,
// because the web app runs as the deployer (UserProperties is shared).
function getThemePref() {
  const email = viewerEmail_();
  if (!email) return '';
  const v = PropertiesService.getScriptProperties().getProperty('theme:' + email);
  return (v === 'light' || v === 'dark') ? v : '';
}

// ── Second time zone — per person (v2.1.0) ────────────────────
// '' = Auto (the viewer's computer zone), 'none', or an IANA zone name.
function getSecondZonePref() {
  const email = viewerEmail_();
  if (!email) return '';
  return PropertiesService.getScriptProperties().getProperty('tz2:' + email) || '';
}

function setSecondZonePref(pref) {
  const email = viewerEmail_();
  if (!email) throw new Error('Saving the time zone needs a signed-in Google account.');
  pref = String(pref || '').trim();
  if (pref && pref !== 'none' && !/^[A-Za-z]+(?:\/[A-Za-z0-9_+\-]+){0,2}$/.test(pref) ) throw new Error('Unknown time zone: ' + pref);
  const props = PropertiesService.getScriptProperties();
  if (pref) props.setProperty('tz2:' + email, pref);
  else props.deleteProperty('tz2:' + email);   // back to Auto
  return getSecondZonePref();
}

function setThemePref(theme) {
  const email = viewerEmail_();
  if (!email) throw new Error('Saving the theme needs a signed-in Google account.');
  const props = PropertiesService.getScriptProperties();
  if (theme === 'light' || theme === 'dark') props.setProperty('theme:' + email, theme);
  else props.deleteProperty('theme:' + email);   // '' = follow the computer again
  return getThemePref();
}

// ── Import guardrail (server-side, authoritative) ────────────
//
// Non-admins may import only for a day within [5 business days ago,
// 5 business days ahead] — weekends skipped when *counting* the window,
// but a weekend-dated target is allowed if it falls inside the span.
// Admins have no restriction. "today" is computed in the configured zone.

function businessDaysBounds_() {
  const nowMs   = Date.now();
  const todayStr = dayStringForMs_(nowMs);

  // Walk N business days from an anchor YYYY-MM-DD, skipping Sat/Sun.
  function walk(fromStr, count, dir) {
    let d = new Date(fromStr + 'T00:00:00Z');
    let remaining = count;
    while (remaining > 0) {
      d = new Date(d.getTime() + dir * 24 * 60 * 60 * 1000);
      const dow = d.getUTCDay();
      if (dow !== 0 && dow !== 6) remaining--;
    }
    return d.toISOString().slice(0, 10);
  }

  // If today is a weekend, anchor counting to it directly (business-day walk
  // will land on weekdays); inclusive window means today itself is allowed.
  const earliest = walk(todayStr, 5, -1);
  const latest   = walk(todayStr, 5, +1);
  return { earliest: earliest, latest: latest, today: todayStr };
}

function assertDayInWindow_(viewer, dayString) {
  if (viewer.isAdmin) return;
  const b = businessDaysBounds_();
  if (dayString < b.earliest || dayString > b.latest) {
    throw new Error('That day is outside the allowed import window (' +
      b.earliest + ' to ' + b.latest + ').');
  }
}

// ── Week import window (v1.17.0) ─────────────────────────────
//
// The week import is gated to the currently-displayed week and the one
// before it. Rather than business-day arithmetic, we compare the displayed
// week's Monday against this week's and last week's Monday. Day-strings are
// already zone-normalized on the client (panelDayString), so this is pure
// YYYY-MM-DD math with no timezone dependence.

// Monday (YYYY-MM-DD) of the week containing the given YYYY-MM-DD.
function mondayOfDayString_(dayString) {
  const d = new Date(dayString + 'T00:00:00Z'); // fixed UTC anchor, no DST drift
  const dow = d.getUTCDay();                     // 0=Sun..6=Sat
  const diff = (dow === 0) ? -6 : 1 - dow;       // back up to Monday
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function addDaysToDayString_(dayString, n) {
  const d = new Date(dayString + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// The seven YYYY-MM-DD day-strings (Mon..Sun) for a given week Monday.
function weekDayStrings_(weekMonday) {
  const out = [];
  for (let i = 0; i < 7; i++) out.push(addDaysToDayString_(weekMonday, i));
  return out;
}

// Reject a week import whose Monday isn't this week's or last week's Monday.
// Admins are NOT exempt: the week import is self-only for everyone, and the
// two-week bound is a data-hygiene guard, not an access rule. Server-side
// enforcement — the disabled button on the client is only a convenience.
function assertWeekInWindow_(weekMonday) {
  const todayStr    = dayStringForMs_(Date.now());
  const thisMonday  = mondayOfDayString_(todayStr);
  const lastMonday  = addDaysToDayString_(thisMonday, -7);
  if (weekMonday !== thisMonday && weekMonday !== lastMonday) {
    throw new Error('The week import is only available for the current week (' +
      thisMonday + ') and the previous week (' + lastMonday + '). ' +
      'The selected week starts ' + weekMonday + '.');
  }
}

// ── Tag whitelist (Config spreadsheet, "Tags" tab, column A) ─
//
// Column A "Tag name" holds the canonical, valid tag names (case-insensitive).
// Column B "Display Name" is ignored. Header row skipped. Used to hard-reject
// unknown tags on CSV import.
let _validTagNames = null;   // lc → canonical (column A whitelist)
let _offeredTagNames = null; // canonical names that have a Display Name (col B)
function getValidTagNames_() {
  if (_validTagNames) return _validTagNames;
  const ss    = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName('Tags');
  if (!sheet) throw new Error('Tags sheet not found. Create a tab named "Tags" with a "Tag name" column.');

  const rows = sheet.getDataRange().getValues();
  const set  = {};
  const offered = {};
  rows.forEach(function(row, i) {
    const name = String(row[0] || '').trim();
    if (!name) return;
    if (i === 0 && name.toLowerCase() === 'tag name') return; // skip header
    set[name.toLowerCase()] = name; // map lc → canonical casing
    const display = String(row[1] || '').trim();
    if (display) offered[name.toLowerCase()] = name; // has a Display Name → offered in dropdown
  });
  _validTagNames = set;
  _offeredTagNames = offered;
  return _validTagNames;
}

// Full accepted whitelist (column A), canonical casing, sorted.
function getImportTagWhitelist() {
  const set = getValidTagNames_();
  return Object.keys(set).map(function(k) { return set[k]; })
    .sort(function(a, b) { return a.localeCompare(b); });
}

// Tags OFFERED in the dropdown (column A rows that also have a Display Name).
function getImportTagOptions() {
  getValidTagNames_(); // populates _offeredTagNames
  return Object.keys(_offeredTagNames).map(function(k) { return _offeredTagNames[k]; })
    .sort(function(a, b) { return a.localeCompare(b); });
}

// ── Tag rules (Config spreadsheet, "TagRules" tab) ───────────
//
// Columns: A "Keyword" | B "Tag name". Case-insensitive substring match on the
// entry description; first matching row (in sheet order) wins. Header skipped.
// Rules are advisory (client-side pre-fill only); the resulting tag is still
// whitelist-checked on import.
let _tagRules = null;
function getTagRules() {
  if (_tagRules) return _tagRules;
  const ss    = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName('TagRules');
  if (!sheet) { _tagRules = []; return _tagRules; } // optional tab

  const rows = sheet.getDataRange().getValues();
  const out  = [];
  rows.forEach(function(row, i) {
    const kw  = String(row[0] || '').trim();
    const tag = String(row[1] || '').trim();
    if (!kw || !tag) return;
    if (i === 0 && kw.toLowerCase() === 'keyword') return; // skip header
    out.push({ keyword: kw, tag: tag }); // order preserved
  });
  _tagRules = out;
  return _tagRules;
}

// ── Event rules (Config spreadsheet, "EventRules" tab) ───────
//
// Columns: A "Title keyword" | B "Ticket" | C "Tag" | D "Billable". Case-
// insensitive substring match on the entry description/title; first matching
// row (in sheet order) wins. Header skipped. Rules are advisory (client-side
// pre-fill for CSV import only): the ticket still resolves via ClickUp and the
// tag is still whitelist-checked on import. Billable is only applied when the
// CSV row carried no billable value. Optional tab.
let _eventRules = null;
function getEventRules() {
  if (_eventRules) return _eventRules;
  const ss    = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName('EventRules');
  if (!sheet) { _eventRules = []; return _eventRules; } // optional tab

  const rows = sheet.getDataRange().getValues();
  const out  = [];
  rows.forEach(function(row, i) {
    const kw  = String(row[0] || '').trim();
    if (!kw) return;
    if (i === 0 && kw.toLowerCase() === 'title keyword') return; // skip header
    const ticket = String(row[1] || '').trim().toUpperCase();
    const tag    = String(row[2] || '').trim();
    // Billable: blank = "no opinion" (leave to CSV); anything else parsed as bool.
    const billRaw = String(row[3] || '').trim().toLowerCase();
    let billable = null;
    if (billRaw) billable = !(billRaw === 'false' || billRaw === 'no' || billRaw === '0');
    out.push({ keyword: kw, ticket: ticket, tag: tag, billable: billable }); // order preserved
  });
  _eventRules = out;
  return _eventRules;
}

// ── Settings panel (admin-only editing of Tags + EventRules) ──
//
// Admin-only. Every endpoint re-checks admin server-side via resolveViewer_ —
// the hidden Settings button on the client is never trusted. Saves rewrite the
// whole target tab and bust the in-instance cache (last-write-wins; brief
// cross-instance staleness is accepted, per design).

function assertAdmin_() {
  const viewer = resolveViewer_();
  if (!viewer.isAdmin) throw new Error('Admin access required.');
  return viewer;
}

// Bust all config caches touched by settings saves so the next read re-fetches.
function bustConfigCaches_() {
  _validTagNames = null;
  _offeredTagNames = null;
  _tagRules = null;
  _eventRules = null;
}

// Read everything the settings modal needs, in one round-trip.
//   tags:       [{ name, display }]  (name read-only; display editable)
//   eventRules: [{ keyword, ticket, tag, billable }]  (billable: true|false|null)
//   tagOptions: canonical names that HAVE a Display Name (for the EventRules tag dropdown)
function getSettingsData() {
  assertAdmin_();
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

  // Tags tab → rows (skip header).
  const tagSheet = ss.getSheetByName('Tags');
  const tags = [];
  if (tagSheet) {
    const rows = tagSheet.getDataRange().getValues();
    rows.forEach(function(row, i) {
      const name = String(row[0] || '').trim();
      if (!name) return;
      if (i === 0 && name.toLowerCase() === 'tag name') return;
      tags.push({ name: name, display: String(row[1] || '').trim() });
    });
  }
  tags.sort(function(a, b) { return a.name.localeCompare(b.name); });

  // EventRules tab → rows (reuse the canonical getter for parsing parity).
  const eventRules = getEventRules().map(function(r) {
    return { keyword: r.keyword, ticket: r.ticket, tag: r.tag, billable: r.billable };
  });

  // Tag dropdown options for EventRules: only tags WITH a Display Name.
  const tagOptions = getImportTagOptions();

  return { tags: tags, eventRules: eventRules, tagOptions: tagOptions };
}

// Sync the Tags tab from ClickUp's time-entry tag namespace (manual only):
//   • new ClickUp tags are added with a blank Display Name;
//   • tags no longer in ClickUp are DROPPED from the sheet;
//   • surviving tags keep their existing Display Name.
// Returns the reconciled tag list (same shape as getSettingsData().tags).
function syncTagsFromClickUp() {
  assertAdmin_();
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName('Tags');
  if (!sheet) sheet = ss.insertSheet('Tags');

  // Existing display names, keyed by lowercased tag name.
  const existing = {};
  const cur = sheet.getDataRange().getValues();
  cur.forEach(function(row, i) {
    const name = String(row[0] || '').trim();
    if (!name) return;
    if (i === 0 && name.toLowerCase() === 'tag name') return;
    existing[name.toLowerCase()] = String(row[1] || '').trim();
  });

  // Current ClickUp tags (same endpoint the importer validates against).
  const live = getWorkspaceTags(); // sorted canonical names

  // Rebuild rows: only tags that still exist in ClickUp, display names preserved.
  const out = [['Tag name', 'Display Name']];
  const result = [];
  live.forEach(function(name) {
    const display = existing[name.toLowerCase()] || '';
    out.push([name, display]);
    result.push({ name: name, display: display });
  });

  sheet.clearContents();
  sheet.getRange(1, 1, out.length, 2).setValues(out);
  bustConfigCaches_();
  return { tags: result };
}

// Save Display Names only. Tag names are read-only and come from sync; this
// writes the whole tab from the submitted rows (name + display), last-write-wins.
// Rows with an empty name are ignored.
function saveTagDisplayNames(rows) {
  assertAdmin_();
  rows = rows || [];
  const out = [['Tag name', 'Display Name']];
  rows.forEach(function(r) {
    const name = String((r && r.name) || '').trim();
    if (!name) return;
    out.push([name, String((r && r.display) || '').trim()]);
  });

  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName('Tags');
  if (!sheet) sheet = ss.insertSheet('Tags');
  sheet.clearContents();
  sheet.getRange(1, 1, out.length, 2).setValues(out);
  bustConfigCaches_();
  return { ok: true, count: out.length - 1 };
}

// Save the whole EventRules tab from the submitted rows, last-write-wins.
//   Each row: { keyword, ticket, tag, billable }  (billable: true|false|null).
// A row with an empty keyword is dropped (keyword is the match key). Billable is
// written as 'yes' | 'no' | '' (blank = no opinion), matching getEventRules parsing.
function saveEventRules(rows) {
  assertAdmin_();
  rows = rows || [];
  const out = [['Title keyword', 'Ticket', 'Tag', 'Billable']];
  rows.forEach(function(r) {
    const kw = String((r && r.keyword) || '').trim();
    if (!kw) return;
    const ticket = String((r && r.ticket) || '').trim().toUpperCase();
    const tag    = String((r && r.tag) || '').trim();
    let bill = '';
    if (r && r.billable === true)  bill = 'yes';
    else if (r && r.billable === false) bill = 'no';
    out.push([kw, ticket, tag, bill]);
  });

  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = ss.getSheetByName('EventRules');
  if (!sheet) sheet = ss.insertSheet('EventRules');
  sheet.clearContents();
  sheet.getRange(1, 1, out.length, 4).setValues(out);
  bustConfigCaches_();
  return { ok: true, count: out.length - 1 };
}

// ── Per-user, per-ticket remembered tag (PropertiesService) ──
//
// Map { "CTK-1234": "meetings/calls", ... } stored per Google account, like
// favorites. Written only on successful CSV import (see importTimeEntries).
function getTicketTagMemory() {
  const raw = PropertiesService.getUserProperties().getProperty('ticketTagMemory');
  return raw ? JSON.parse(raw) : {};
}

function setTicketTagMemory_(map) {
  PropertiesService.getUserProperties().setProperty('ticketTagMemory', JSON.stringify(map || {}));
}

// ── Entry Point ───────────────────────────────────────────────

function doGet() {
  return HtmlService
    .createHtmlOutputFromFile('Index')
    .setTitle('ClickUp — Time by Developer')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ── Frequent tickets (v1.29.0) ────────────────────────────────
// The signed-in viewer's most-used tickets, for the ticket fields of the New
// entry card and the importers (which only ever log time for the viewer).
// Looks at the newest FREQ_MAX_ENTRIES entries from the last FREQ_DAYS days;
// ranks by entry count, ties by most recent use. Cached 10 min per user.
const FREQ_DAYS = 15, FREQ_MAX_ENTRIES = 100, FREQ_TOP = 10;

function getFrequentTickets() {
  const viewer = resolveViewer_();
  if (!viewer.matchedMemberId) return [];
  const cache = CacheService.getUserCache();
  const key = 'freqTickets' + FREQ_TOP + ':' + viewer.matchedMemberId; // size in the key: no stale shorter lists after a change
  const hit = cache.get(key);
  if (hit) { try { return JSON.parse(hit); } catch (e) { /* rebuild */ } }

  const cfg = getConfig();
  const now = Date.now();
  const path = `/team/${cfg.TEAM_ID}/time_entries?start_date=${now - FREQ_DAYS * 86400000}&end_date=${now}&assignee=${viewer.matchedMemberId}`;
  const entries = (clickupGet(path).data || []).map(formatEntry);
  const top = rankFrequentTickets_(entries, FREQ_MAX_ENTRIES, FREQ_TOP);
  cache.put(key, JSON.stringify(top), 600);
  return top;
}

// Pure: entries (formatEntry shape) → [{id, name, count, lastMs}] top N.
function rankFrequentTickets_(entries, maxEntries, topN) {
  const recent = (entries || [])
    .filter(function(e) { return e.customId; })
    .sort(function(a, b) { return Number(b.start) - Number(a.start); })
    .slice(0, maxEntries);
  const byId = {};
  recent.forEach(function(e) {
    const id = String(e.customId).toUpperCase();
    const t = byId[id] || (byId[id] = { id: id, name: e.taskName || '', count: 0, lastMs: 0 });
    t.count++;
    if (Number(e.start) > t.lastMs) { t.lastMs = Number(e.start); t.name = e.taskName || t.name; }
  });
  return Object.keys(byId).map(function(k) { return byId[k]; })
    .sort(function(a, b) { return (b.count - a.count) || (b.lastMs - a.lastMs); })
    .slice(0, topN);
}

// v1.28.1: lets the page check that Code.gs and Index.html were deployed together.
function getAppVersion() {
  return APP_VERSION;
}

// ── Favorites — per person (v1.30.0) ──────────────────────────
// The web app runs as the deployer, so UserProperties is ONE store shared by
// every visitor (before 1.30.0 everyone saw the deployer's list). Favorites are
// now kept in ScriptProperties under the viewer's own sign-in email.
// (Ticket → tag memory deliberately stays shared team-wide.)

function viewerEmail_() {
  try { return (Session.getActiveUser().getEmail() || '').trim().toLowerCase(); }
  catch (e) { return ''; }
}

function favoritesKey_() {
  const email = viewerEmail_();
  return email ? 'favorites:' + email : null;
}

function getFavorites() {
  const key = favoritesKey_();
  if (!key) return [];                       // unidentified viewers get no list
  const props = PropertiesService.getScriptProperties();
  let raw = props.getProperty(key);
  if (raw === null) {
    // One-time migration: the old shared list was the deployer's own. Copy it
    // to the deployer's key; the old copy is left in place as a safety net.
    let owner = '';
    try { owner = (Session.getEffectiveUser().getEmail() || '').trim().toLowerCase(); } catch (e) { owner = ''; }
    const legacy = PropertiesService.getUserProperties().getProperty('favorites');
    if (legacy && owner && key === 'favorites:' + owner) {
      props.setProperty(key, legacy);
      raw = legacy;
    }
  }
  if (!raw) return [];
  try { return JSON.parse(raw); } catch (e) { return []; }
}

function setFavorites(ids) {
  const key = favoritesKey_();
  if (!key) throw new Error('Favorites need a signed-in Google account.');
  PropertiesService.getScriptProperties().setProperty(key, JSON.stringify(ids || []));
  return ids || [];
}

function getTeamId() {
  return getConfig().TEAM_ID;
}

function getWorkspaceTags() {
  const cfg  = getConfig();
  const data = clickupGet('/team/' + cfg.TEAM_ID + '/time_entries/tags');
  return (data.data || [])
    .map(function(t) { return t.name; })
    .filter(Boolean)
    .sort(function(a, b) { return a.localeCompare(b); });
}

function toggleFavorite(userId) {
  // Read-modify-write: lock so two quick clicks (or two tabs) can't lose one.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    let favs = getFavorites();
    if (favs.includes(userId)) {
      favs = favs.filter(id => id !== userId);
    } else {
      favs.push(userId);
    }
    return setFavorites(favs);
  } finally {
    lock.releaseLock();
  }
}

// ── ClickUp API Helpers ───────────────────────────────────────

function clickupGet(path) {
  const cfg = getConfig();
  const url = 'https://api.clickup.com/api/v2' + path;
  const res = UrlFetchApp.fetch(url, {
    method: 'GET',
    headers: { Authorization: cfg.API_TOKEN },
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code !== 200) throw new Error('ClickUp API error ' + code + ': ' + res.getContentText());
  return JSON.parse(res.getContentText());
}

function clickupPut(path, payload) {
  const cfg = getConfig();
  const url = 'https://api.clickup.com/api/v2' + path;
  const res = UrlFetchApp.fetch(url, {
    method: 'PUT',
    headers: { Authorization: cfg.API_TOKEN, 'Content-Type': 'application/json' },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code !== 200) throw new Error('ClickUp API error ' + code + ': ' + res.getContentText());
  return JSON.parse(res.getContentText());
}

function clickupPost(path, payload) {
  const cfg = getConfig();
  const url = 'https://api.clickup.com/api/v2' + path;
  const res = UrlFetchApp.fetch(url, {
    method: 'POST',
    headers: { Authorization: cfg.API_TOKEN, 'Content-Type': 'application/json' },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code !== 200 && code !== 201) throw new Error('ClickUp API error ' + code + ': ' + res.getContentText());
  return JSON.parse(res.getContentText());
}

function clickupDelete(path) {
  const cfg = getConfig();
  const url = 'https://api.clickup.com/api/v2' + path;
  const res = UrlFetchApp.fetch(url, {
    method: 'DELETE',
    headers: { Authorization: cfg.API_TOKEN },
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code !== 200 && code !== 204) throw new Error('ClickUp API error ' + code + ': ' + res.getContentText());
  return true;
}

// ── Screen 1: Developer List ──────────────────────────────────

function getMembers() {
  const favs   = getFavorites();
  const viewer = resolveViewer_();

  // Fail closed: no viewer email, or email not matched to any member.
  if (viewer.state === 'no-email' || viewer.state === 'no-match') {
    return { accessDenied: true, reason: viewer.state };
  }

  let members = getRawMembers_();

  // Non-admins see only their own matched member.
  if (!viewer.isAdmin) {
    members = members.filter(function(m) {
      return String(m.user.id) === viewer.matchedMemberId;
    });
  }

  return members
    .map(m => ({
      id:         String(m.user.id),
      name:       m.user.username || m.user.email,
      email:      m.user.email,
      avatar:     m.user.profilePicture || null,
      initials:   initials(m.user.username || m.user.email),
      isFavorite: favs.includes(String(m.user.id)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function initials(name) {
  const parts = (name || '').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return (name || '?').substring(0, 2).toUpperCase();
}

// ── Screen 2: Developer Time View ────────────────────────────

function getDeveloperWeekData(userId, weekStartMs) {
  const cfg    = getConfig();
  const viewer = resolveViewer_();

  // Non-admins can only ever fetch their own week — ignore the client-supplied id.
  if (!viewer.isAdmin) {
    if (viewer.state !== 'scoped') throw new Error('Access denied.');
    userId = viewer.matchedMemberId;
  }

  // v2.1.0: the week is Monday 00:00 → next Monday 00:00 in ET (a DST week is
  // an hour shorter or longer), whatever the browser sent.
  const startMs   = zoneDayStartMs_(Number(weekStartMs) + 12 * 3600000);
  const weekStart = new Date(startMs);
  const weekEnd   = new Date(zoneDayStartMs_(startMs + 7 * 86400000 + 12 * 3600000) - 1);
  const path    = `/team/${cfg.TEAM_ID}/time_entries?start_date=${weekStart.getTime()}&end_date=${weekEnd.getTime()}&assignee=${userId}`;
  const data    = clickupGet(path);
  const entries = (data.data || []).map(formatEntry);

  // Totals skip running timers (ClickUp reports them with a negative
  // duration), so a running timer no longer pulls the totals down (v1.24.0).
  // metrics splits the same total into billable / non-billable / PTO;
  // the three always add up to byDay.total.
  const byDay   = { mon:0, tue:0, wed:0, thu:0, fri:0, sat:0, sun:0, total:0 };
  const metrics = { billable:0, nonBillable:0, pto:0 };
  entries.forEach(e => {
    if (!(e.durationMs > 0)) return;
    const key = msToDayKey(e.start);
    if (byDay[key] === undefined) return;
    byDay[key]  += e.durationMs;
    byDay.total += e.durationMs;
    if (String(e.customId || '').toUpperCase() === cfg.PTO_TICKET) metrics.pto += e.durationMs;
    else if (e.billable) metrics.billable += e.durationMs;
    else metrics.nonBillable += e.durationMs;
  });

  // Billable-rate target follows the developer whose week this is: admins
  // (by ADMIN_EMAILS) get BILLABLE_TARGET_ADMIN, everyone else BILLABLE_TARGET.
  // getRawMembers_ is already loaded by resolveViewer_, so no extra API call.
  const member = getRawMembers_().find(function(m) { return String(m.user.id) === String(userId); });
  const memberEmail = String((member && member.user.email) || '').trim().toLowerCase();
  const memberIsAdmin = !!memberEmail && cfg.ADMIN_EMAILS.indexOf(memberEmail) !== -1;
  const billableTarget = memberIsAdmin ? cfg.BILLABLE_TARGET_ADMIN : cfg.BILLABLE_TARGET;

  return { byDay, metrics, ptoTicket: cfg.PTO_TICKET, billableTarget, memberIsAdmin, entries,
    targets: { day: cfg.HOURS_TARGET_DAY, week: cfg.HOURS_TARGET_WEEK }, weekStartMs };
}

function formatEntry(e) {
  return {
    id:          e.id,
    taskId:      e.task?.id   || '',
    customId:    e.task?.custom_id || '',
    taskName:    e.task?.name || '(no task)',
    description: e.description || '',
    durationMs:  Number(e.duration),
    start:       Number(e.start),
    end:         Number(e.start) + Number(e.duration),
    billable:    !!e.billable,
    tags:        (e.tags || []).map(t => t.name),
  };
}

function msToDayKey(ms) {
  return dayKeyForMs_(ms);
}

// ── Sync: Update a single time entry ─────────────────────────

function saveEntryChanges(payload) {
  const cfg = getConfig();
  const { entryId, description, billable, tags } = payload;

  assertCanAccessEntry_(resolveViewer_(), entryId);

  const body = {};
  if (description !== undefined) body.description = description;
  if (billable    !== undefined) body.billable    = billable;
  if (tags        !== undefined) {
    body.tags = tags.map(name => ({ name }));
    body.tag_action = 'replace';
  }

  if (Object.keys(body).length > 0) {
    clickupPut(`/team/${cfg.TEAM_ID}/time_entries/${entryId}`, body);
  }

  return { ok: true };
}

// ── Lookup task by custom ID (e.g. CTK-123) ─────────────────

function lookupTaskByCustomId(customId) {
  const cfg = getConfig();
  const url = `/task/${encodeURIComponent(customId)}?custom_task_ids=true&team_id=${cfg.TEAM_ID}`;
  try {
    const data = clickupGet(url);
    if (!data || !data.id) throw new Error('Task not found');
    return {
      taskId:   data.id,
      taskName: data.name || '(unnamed)',
      customId: data.custom_id || customId,
    };
  } catch (e) {
    throw new Error('Could not resolve "' + customId + '": ' + e.message);
  }
}

// Non-throwing resolver for the import preview. Returns
// { customId, found, taskName? }. Used to show the task title next to the
// ticket and to hard-block rows whose ticket can't be resolved.
function resolveTicketForPreview(customId) {
  const id = String(customId || '').trim().toUpperCase();
  if (!/^[A-Z]+-\d+$/.test(id)) return { customId: id, found: false };
  try {
    const r = lookupTaskByCustomId(id);
    return { customId: id, found: true, taskName: r.taskName };
  } catch (e) {
    return { customId: id, found: false };
  }
}

// Workspace-wide task search for the import preview's combo-box. The public
// ClickUp API has no name-search endpoint, so we page Get Filtered Team Tasks
// (100/page) and substring-match task names client-side. Matches where every
// query word appears in the name (case-insensitive). Includes closed/done
// tasks. Bounded by a page cap and a match cap to keep latency sane. Returns
// up to 25 { id (custom_id||id), name }. Non-throwing → [] on error.
function searchTasks(query) {
  return searchTasksDiag(query).results;
}

// ── Cached workspace task index (per user, ~6h) ──────────────
//
// The v2 API has no name-search endpoint, so we scan Get Filtered Team Tasks
// once and cache a lightweight [{id,name}] index. Subsequent searches filter
// the cache in-memory (one fast call, no paging). Cached per user because
// visible tasks depend on access. CacheService caps ~100KB/key, so the index
// is JSON-chunked across numbered keys.

var TASK_INDEX_TTL = 21600;      // 6 hours
var TASK_INDEX_CHUNK = 80000;    // ~80KB per chunk, under the 100KB cap

function taskIndexCacheKeyBase_() {
  var email = '';
  try { email = (Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) {}
  return 'taskIndex:' + (email || 'anon');
}

function readTaskIndex_() {
  var cache = CacheService.getUserCache();
  var base = taskIndexCacheKeyBase_();
  var meta = cache.get(base + ':meta');
  if (!meta) return null;
  var n = Number(meta) || 0;
  if (!n) return null;
  var keys = [];
  for (var i = 0; i < n; i++) keys.push(base + ':' + i);
  var parts = cache.getAll(keys);
  var json = '';
  for (var j = 0; j < n; j++) {
    var piece = parts[base + ':' + j];
    if (piece == null) return null; // a chunk expired → treat as miss
    json += piece;
  }
  try { return JSON.parse(json); } catch (e) { return null; }
}

function writeTaskIndex_(list) {
  var cache = CacheService.getUserCache();
  var base = taskIndexCacheKeyBase_();
  var json = JSON.stringify(list);
  var chunks = [];
  for (var i = 0; i < json.length; i += TASK_INDEX_CHUNK) {
    chunks.push(json.slice(i, i + TASK_INDEX_CHUNK));
  }
  var toPut = {};
  for (var k = 0; k < chunks.length; k++) toPut[base + ':' + k] = chunks[k];
  toPut[base + ':meta'] = String(chunks.length);
  cache.putAll(toPut, TASK_INDEX_TTL);
}

// Build the index by paging open tasks once. Returns [{id, name, sub}].
function buildTaskIndex_(diag) {
  var cfg = getConfig();
  var MAX_PAGES = 30;
  var list = [];
  for (var page = 0; page < MAX_PAGES; page++) {
    var url = '/team/' + cfg.TEAM_ID + '/task' +
              '?page=' + page +
              '&include_closed=false' +
              '&subtasks=true' +
              '&order_by=updated' +
              '&reverse=true';
    var data;
    try { data = clickupGet(url); }
    catch (e) { if (diag) diag.error = 'page ' + page + ': ' + (e && e.message ? e.message : String(e)); break; }
    var tasks = (data && data.tasks) || [];
    if (diag) { diag.pagesFetched++; }
    if (page === 0 && diag) {
      diag.firstPageSample = tasks.slice(0, 5).map(function(t) {
        return (t.custom_id || t.id) + ' | ' + (t.name || '(no name)') + (t.parent ? ' [subtask]' : '');
      });
    }
    if (!tasks.length) break;
    for (var i = 0; i < tasks.length; i++) {
      var t = tasks[i];
      if (!t.name) continue;
      list.push({ id: t.custom_id || t.id, name: t.name, sub: !!t.parent });
    }
    if (tasks.length < 100) break;
  }
  return list;
}

// DIAGNOSTIC + cached search. forceRefresh rebuilds the index.
function searchTasksDiag(query, forceRefresh) {
  var diag = {
    query: String(query || ''),
    pagesFetched: 0,
    tasksScanned: 0,
    subtasksSeen: 0,
    matched: 0,
    error: null,
    firstPageSample: [],
    matchedNames: [],
    isAdmin: false,
    fromCache: false,
    indexSize: 0,
  };
  try { diag.isAdmin = !!resolveViewer_().isAdmin; } catch (e) {}

  try {
    var q = String(query || '').trim().toLowerCase();
    if (!q) return { results: [], diag: diag };
    var words = q.split(/\s+/).filter(Boolean);
    if (!words.length) return { results: [], diag: diag };

    // Use cache unless forced or missing.
    var index = forceRefresh ? null : readTaskIndex_();
    if (index) {
      diag.fromCache = true;
    } else {
      index = buildTaskIndex_(diag);
      if (index.length) writeTaskIndex_(index);
    }

    diag.indexSize = index.length;
    diag.tasksScanned = index.length;

    var MAX_MATCHES = 25;
    var out = [];
    for (var i = 0; i < index.length; i++) {
      var t = index[i];
      if (t.sub) diag.subtasksSeen++;
      var name = t.name.toLowerCase();
      var ok = true;
      for (var w = 0; w < words.length; w++) {
        if (name.indexOf(words[w]) === -1) { ok = false; break; }
      }
      if (ok) {
        out.push({ id: t.id, name: t.name });
        diag.matched++;
        diag.matchedNames.push(t.name);
        if (out.length >= MAX_MATCHES) break;
      }
    }
    return { results: out, diag: diag };
  } catch (e) {
    diag.error = 'outer: ' + (e && e.message ? e.message : String(e));
    return { results: [], diag: diag };
  }
}

// Force a rebuild of the cached index (called by the dropdown's refresh).
function refreshTaskIndex() {
  var diag = { pagesFetched: 0 };
  var list = buildTaskIndex_(diag);
  if (list.length) writeTaskIndex_(list);
  return { ok: true, indexSize: list.length, pages: diag.pagesFetched, error: diag.error || null };
}

// Backwards-compatible alias (older client builds call searchMyTasks).
function searchMyTasks(query) { return searchTasks(query); }

// ── Split time entry ─────────────────────────────────────────
//
// Takes: { entryId, splitMs, newTaskId, newDescription, newBillable, newTags, userId }
//
// 1. Fetches the original entry to get its start & duration
// 2. Reduces the original duration by splitMs
// 3. Creates a new entry on newTaskId with:
//      start = original.start + (original.duration - splitMs)
//      duration = splitMs
// 4. Syncs tags on the new entry

function splitTimeEntry(payload) {
  const cfg = getConfig();
  const { entryId, splitMs, newTaskId, newDescription, newBillable, newTags, userId } = payload;

  const viewer = resolveViewer_();
  if (!viewer.isAdmin && viewer.state !== 'scoped') throw new Error('Access denied.');

  // 1. Fetch original entry
  const current = clickupGet(`/team/${cfg.TEAM_ID}/time_entries/${entryId}`);
  const entry   = current.data || current;
  const origStart    = Number(entry.start);
  const origDuration = Number(entry.duration);

  // Ownership check reuses the fetch above (no extra call).
  if (!viewer.isAdmin) {
    const ownerId = String((entry.user && entry.user.id) || '');
    if (ownerId !== viewer.matchedMemberId) throw new Error('Access denied.');
  }

  // Non-admins can only ever create the split on their own timesheet.
  const assigneeId = viewer.isAdmin ? userId : viewer.matchedMemberId;

  if (splitMs <= 0 || splitMs >= origDuration) {
    throw new Error('Split amount must be between 0 and the full duration (' + origDuration + 'ms).');
  }

  const remainMs  = origDuration - splitMs;
  const newStart  = origStart + remainMs;    // new entry starts where original now ends

  // 2. Reduce original entry duration
  clickupPut(`/team/${cfg.TEAM_ID}/time_entries/${entryId}`, {
    duration: String(remainMs),
  });

  // 3. Create new entry on the target task (tags set inline)
  const createBody = {
    tid:         newTaskId,
    start:       String(newStart),
    duration:    String(splitMs),
    description: newDescription || '',
    billable:    !!newBillable,
    assignee:    assigneeId ? Number(assigneeId) : undefined,
  };
  if (newTags && newTags.length > 0) {
    createBody.tags = newTags.map(name => ({ name }));
    createBody.tag_action = 'replace';
  }
  const newEntry = clickupPost(`/team/${cfg.TEAM_ID}/time_entries`, createBody);

  const newEntryId = newEntry.data?.id || newEntry.id;
  return { ok: true, newEntryId: newEntryId };
}

// ── Delete time entry ───────────────────────────────────────

function deleteTimeEntry(entryId) {
  const cfg = getConfig();
  assertCanAccessEntry_(resolveViewer_(), entryId);
  clickupDelete('/team/' + cfg.TEAM_ID + '/time_entries/' + entryId);
  return { ok: true };
}

// ── Edit an entry's start/end time (v1.22.0) ────────────────
//
// payload = { entryId, startMs, endMs }
// Server-side guarantees (never trust the client):
//   • ownership (admins may edit any entry), checked on a single fetch;
//   • running timers (non-positive duration) can't be edited;
//   • end must be after start;
//   • start and end stay on the entry's original day (configured zone).
// Sends start, end and duration together so ClickUp stores a consistent entry.
function updateTimeEntryTimes(payload) {
  const cfg    = getConfig();
  const viewer = resolveViewer_();
  if (!viewer.isAdmin && viewer.state !== 'scoped') throw new Error('Access denied.');

  const entryId = String((payload && payload.entryId) || '');
  const startMs = Number(payload && payload.startMs);
  const endMs   = Number(payload && payload.endMs);
  if (!entryId) throw new Error('Missing entry.');
  if (!isFinite(startMs) || !isFinite(endMs)) throw new Error('Invalid start/end.');
  if (endMs <= startMs) throw new Error('End time must be after start time.');

  const current = clickupGet('/team/' + cfg.TEAM_ID + '/time_entries/' + entryId);
  const entry   = current.data || current;

  if (!viewer.isAdmin) {
    const ownerId = String((entry.user && entry.user.id) || '');
    if (ownerId !== viewer.matchedMemberId) throw new Error('Access denied.');
  }

  if (!(Number(entry.duration) > 0)) throw new Error('A running timer can\'t be edited. Stop it first.');

  const day = dayStringForMs_(Number(entry.start));
  if (dayStringForMs_(startMs) !== day || dayStringForMs_(endMs - 1) !== day) {
    throw new Error('Start and end must stay on ' + day + '.');
  }

  clickupPut('/team/' + cfg.TEAM_ID + '/time_entries/' + entryId, {
    start:    String(startMs),
    end:      String(endMs),
    duration: String(endMs - startMs),
  });
  return { ok: true };
}

// ── Reassign time entry to a different task ─────────────────

function reassignTimeEntry(entryId, newTaskId) {
  const cfg = getConfig();
  assertCanAccessEntry_(resolveViewer_(), entryId);
  clickupPut('/team/' + cfg.TEAM_ID + '/time_entries/' + entryId, { tid: newTaskId });
  return { ok: true };
}

// ── CSV Import: bulk-create time entries for one day ─────────
//
// payload = {
//   dayString: "YYYY-MM-DD",   // the day panel's date, in configured zone
//   rows: [ { csvRow, title, ticket, startMs, endMs, billable, tag } ]
// }
//
// Server-side guarantees (never trust the client):
//   • Assignee is ALWAYS the viewer's own member id (self-only import).
//   • Non-admins are gated by the 5-business-day window; admins are not.
//   • Every tag must be in the "Tags" whitelist (hard reject per row).
//   • Each row's start day (configured zone) must equal dayString.
//   • Import-what-you-can: one bad row never blocks the others.
//
// Returns { ok, assigneeId, results: [ { csvRow, ok, error?, taskName? } ] }.

function importTimeEntries(payload) {
  const cfg    = getConfig();
  const viewer = resolveViewer_();

  if (viewer.state === 'no-email' || viewer.state === 'no-match') {
    throw new Error('Access denied.');
  }

  // Self-only: entries are always assigned to the viewer's own member id.
  // resolveViewer_ populates this for admins and non-admins alike (null only
  // if the viewer's Google email isn't a workspace member).
  const assigneeId = viewer.matchedMemberId;
  if (!assigneeId) {
    throw new Error('Your account is not a ClickUp member, so entries cannot be assigned to you.');
  }

  const dayString = String((payload && payload.dayString) || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayString)) throw new Error('Invalid import day.');

  // Guardrail (admins exempt).
  assertDayInWindow_(viewer, dayString);

  const validTags = getValidTagNames_(); // lc → canonical
  const rows = (payload && payload.rows) || [];

  // Hard cap: refuse oversized imports outright.
  if (rows.length > 50) {
    throw new Error('Too many rows for one import (' + rows.length + '). The maximum is 50 per day.');
  }

  const results = [];
  const tagMemory = getTicketTagMemory(); // { ticketId: tagName }
  let memoryChanged = false;

  rows.forEach(function(row) {
    const csvRow = row.csvRow;
    try {
      const title  = String(row.title || '').trim();
      const ticket = String(row.ticket || '').trim().toUpperCase();
      const startMs = Number(row.startMs);
      const endMs   = Number(row.endMs);
      const billable = !!row.billable;
      const tag = String(row.tag || '').trim();

      if (!title)  throw new Error('Missing title.');
      if (!ticket) throw new Error('Missing ticket.');
      if (!startMs || !endMs || endMs <= startMs) throw new Error('Invalid start/end.');

      // Row must belong to the target day (configured zone).
      if (dayStringForMs_(startMs) !== dayString) {
        throw new Error('Row is not on ' + dayString + '.');
      }

      // Tag whitelist (hard).
      let canonicalTag = null;
      if (tag) {
        const hit = validTags[tag.toLowerCase()];
        if (!hit) throw new Error('Tag "' + tag + '" is not in the allowed list.');
        canonicalTag = hit;
      }

      // Resolve custom ticket ID → internal task id.
      const resolved = lookupTaskByCustomId(ticket); // throws if not found
      const duration = endMs - startMs;

      const body = {
        tid:         resolved.taskId,
        start:       String(startMs),
        end:         String(endMs),
        duration:    String(duration),
        description: title,
        billable:    billable,
        assignee:    Number(assigneeId),
      };
      if (canonicalTag) {
        body.tags = [{ name: canonicalTag }];
        body.tag_action = 'replace';
      }

      clickupPost('/team/' + cfg.TEAM_ID + '/time_entries', body);

      // Remember the tag used for this ticket (only on success, only if tagged).
      if (canonicalTag) {
        if (tagMemory[ticket] !== canonicalTag) { tagMemory[ticket] = canonicalTag; memoryChanged = true; }
      }

      results.push({ csvRow: csvRow, ok: true, taskName: resolved.taskName });
    } catch (e) {
      results.push({ csvRow: csvRow, ok: false, error: e.message });
    }
  });

  if (memoryChanged) setTicketTagMemory_(tagMemory);

  return { ok: true, assigneeId: assigneeId, results: results };
}

// ── Week import (v1.17.0) ────────────────────────────────────
//
// Imports a whole displayed week in one pass. Mirrors importTimeEntries but:
//   • the payload carries the week's Monday day-string (weekMonday) instead of
//     a single dayString; each row's day is derived from its own start time;
//   • the two-week bound (this week / last week) is checked once, server-side;
//   • a row whose day falls outside the displayed week is failed per-row (into
//     results) rather than aborting the whole import;
//   • the 50-row cap now counts the whole week.
// Self-only, tag whitelist, ticket resolution, and tag memory are unchanged.
function importWeekTimeEntries(payload) {
  const cfg    = getConfig();
  const viewer = resolveViewer_();

  if (viewer.state === 'no-email' || viewer.state === 'no-match') {
    throw new Error('Access denied.');
  }

  const assigneeId = viewer.matchedMemberId;
  if (!assigneeId) {
    throw new Error('Your account is not a ClickUp member, so entries cannot be assigned to you.');
  }

  const weekMonday = String((payload && payload.weekMonday) || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekMonday)) throw new Error('Invalid import week.');

  // Two-week bound (current or previous displayed week). Server-side guard;
  // the disabled client button is only a convenience.
  assertWeekInWindow_(weekMonday);

  // The seven day-strings this import is allowed to write to.
  const allowedDays = {};
  weekDayStrings_(weekMonday).forEach(function(ds) { allowedDays[ds] = true; });

  const validTags = getValidTagNames_(); // lc → canonical
  const rows = (payload && payload.rows) || [];

  // Hard cap: whole-week total (matches the client pre-check).
  if (rows.length > 50) {
    throw new Error('Too many rows for one import (' + rows.length + '). The maximum is 50 per week.');
  }

  const results = [];
  const tagMemory = getTicketTagMemory(); // { ticketId: tagName }
  let memoryChanged = false;

  rows.forEach(function(row) {
    const csvRow = row.csvRow;
    try {
      const title  = String(row.title || '').trim();
      const ticket = String(row.ticket || '').trim().toUpperCase();
      const startMs = Number(row.startMs);
      const endMs   = Number(row.endMs);
      const billable = !!row.billable;
      const tag = String(row.tag || '').trim();

      if (!title)  throw new Error('Missing title.');
      if (!ticket) throw new Error('Missing ticket.');
      if (!startMs || !endMs || endMs <= startMs) throw new Error('Invalid start/end.');

      // Row must belong to the displayed week (configured zone). Out-of-window
      // rows fail here, per-row, instead of aborting the whole import.
      const rowDay = dayStringForMs_(startMs);
      if (!allowedDays[rowDay]) {
        throw new Error('Row is not in the week of ' + weekMonday + ' (falls on ' + rowDay + ').');
      }

      // Tag whitelist (hard).
      let canonicalTag = null;
      if (tag) {
        const hit = validTags[tag.toLowerCase()];
        if (!hit) throw new Error('Tag "' + tag + '" is not in the allowed list.');
        canonicalTag = hit;
      }

      // Resolve custom ticket ID → internal task id.
      const resolved = lookupTaskByCustomId(ticket); // throws if not found
      const duration = endMs - startMs;

      const body = {
        tid:         resolved.taskId,
        start:       String(startMs),
        end:         String(endMs),
        duration:    String(duration),
        description: title,
        billable:    billable,
        assignee:    Number(assigneeId),
      };
      if (canonicalTag) {
        body.tags = [{ name: canonicalTag }];
        body.tag_action = 'replace';
      }

      clickupPost('/team/' + cfg.TEAM_ID + '/time_entries', body);

      if (canonicalTag) {
        if (tagMemory[ticket] !== canonicalTag) { tagMemory[ticket] = canonicalTag; memoryChanged = true; }
      }

      results.push({ csvRow: csvRow, ok: true, taskName: resolved.taskName });
    } catch (e) {
      results.push({ csvRow: csvRow, ok: false, error: e.message });
    }
  });

  if (memoryChanged) setTicketTagMemory_(tagMemory);

  return { ok: true, assigneeId: assigneeId, results: results };
}
