/* Generated bundle for opening via file:// (Chrome blocks ES modules from file://). */
/* Source: js/data/datasource.js + js/app.js. Rebuild: sh tools/build_bundle.sh */
(function(){
const __ds = (function(){
/*
 * Data layer (isolated from the UI).
 *
 * Every data source implements the same small interface so the UI never knows
 * where alarms or operator actions come from:
 *
 *   source.name                      human readable name
 *   source.label                     text shown in the status bar ("Demo Data")
 *   await source.getCurrentAlarms()  -> Alarm[]   (A1: current active alarms + inactive-unacknowledged)
 *   source.subscribe(listener)       -> unsubscribe function
 *        listener({ type: 'snapshot', alarms, historyEvents?, operatorActions? }) full refresh
 *        listener({ type: 'update', upserts, removed }) incremental push (future OPC UA)
 *   await source.getHistoryEvents(start, end, opts) -> Alarm[]          (A3: OPC UA Part 11 HA)
 *   await source.getOperatorActions(start, end)     -> OperatorAction[] (A4: Event Chronicle / DB)
 *
 * Alarm and OperatorAction are normalized models: times are epoch ms.
 */

const ALARM_FIELDS = [
  'AlarmId', 'EventId', 'SourceName', 'ModuleParameter', 'Description', 'Message', 'AlarmType',
  'Severity', 'ActiveTime', 'Time', 'Transition', 'Active', 'Acked', 'AckTime', 'Shelved', 'Suppressed',
  'OutOfService', 'AutoAcknowledged', 'PlantArea', 'Unit', 'Classification', 'Display', 'HasAlarmHelp',
  'ChangeFromNormal', 'Quality', 'OperatorAreas'
];

const OPERATOR_ACTION_FIELDS = [
  'EventId', 'Time', 'EventType', 'Area', 'Node', 'Unit', 'Module',
  'ModuleDescription', 'Parameter', 'User', 'Change'
];

function priorityFromSeverity(sev) {
  // R7.10: 667-1000 Critical, 334-666 Warning, 1-333 Advisory
  if (sev >= 667) return 'Critical';
  if (sev >= 334) return 'Warning';
  return 'Advisory';
}

function parseBool(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (v == null) return false;
  const s = String(v).trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'YES' || s === 'Y';
}

/* Accepts ISO-8601 strings (with or without zone), epoch ms, Date objects and Excel serial numbers. */
function parseTime(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : v.getTime();
  if (typeof v === 'number') {
    if (v > 1e11) return v;                        // epoch ms
    if (v > 1e9) return v * 1000;                  // epoch s
    // Excel serial date (days since 1899-12-30); Excel stores local wall time -> interpret as local
    const ms = Math.round((v - 25569) * 86400 * 1000);
    const d = new Date(ms);
    return ms + d.getTimezoneOffset() * 60000;
  }
  const s = String(v).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return parseTime(Number(s));
  // "2026-12-21 04:30:15.123" without zone: treat as local time
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/);
  if (m) {
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0), +((m[7] || '0') + '00').slice(0, 3)).getTime();
  }
  const t = Date.parse(s);
  return isNaN(t) ? null : t;
}

const str = (v) => (v == null ? '' : String(v).trim());

function makeGetter(raw) {
  return (k) => {
    if (raw[k] !== undefined) return raw[k];
    const kk = k.toLowerCase();
    for (const key of Object.keys(raw)) if (key.replace(/[\s_]/g, '').toLowerCase() === kk) return raw[key];
    return undefined;
  };
}

function normalizeAlarm(raw, index) {
  const get = makeGetter(raw);
  const severity = Number(get('Severity'));
  const activeTime = parseTime(get('ActiveTime')) ?? parseTime(get('Time'));
  const a = {
    alarmId: str(get('AlarmId')) || str(get('EventId')) || ('ROW-' + index),
    eventId: str(get('EventId')),
    sourceName: str(get('SourceName')),
    moduleParameter: str(get('ModuleParameter')),
    description: str(get('Description')),
    message: str(get('Message')),
    alarmType: str(get('AlarmType')),
    severity: isNaN(severity) ? 0 : severity,
    activeTime,
    time: parseTime(get('Time')) ?? activeTime,
    transition: str(get('Transition')),
    active: parseBool(get('Active')),
    acked: parseBool(get('Acked')),
    ackTime: parseTime(get('AckTime')),
    shelved: parseBool(get('Shelved')),
    suppressed: parseBool(get('Suppressed')),
    outOfService: parseBool(get('OutOfService')),
    autoAcknowledged: parseBool(get('AutoAcknowledged')),
    plantArea: str(get('PlantArea')),
    unit: str(get('Unit')),
    classification: str(get('Classification')),
    display: str(get('Display')),
    hasAlarmHelp: parseBool(get('HasAlarmHelp')),
    changeFromNormal: str(get('ChangeFromNormal')),
    quality: str(get('Quality')),
    operatorAreas: str(get('OperatorAreas')),
  };
  a.priority = priorityFromSeverity(a.severity);
  // R4.17 state from Active / Acked
  a.state = a.active ? (a.acked ? 'activeAck' : 'activeUnack') : (a.acked ? 'inactiveAck' : 'inactiveUnack');
  return a;
}

function normalizeOperatorAction(raw, index) {
  const get = makeGetter(raw);
  return {
    eventId: str(get('EventId')) || ('OP-' + index),
    time: parseTime(get('Time')),
    eventType: str(get('EventType')).toUpperCase(),
    area: str(get('Area')),
    node: str(get('Node')),
    unit: str(get('Unit')),
    module: str(get('Module')),
    moduleDescription: str(get('ModuleDescription')),
    parameter: str(get('Parameter')),
    user: str(get('User')),
    change: str(get('Change')),
  };
}

/* R4.2 / R4.17 / R4.18: live view shows active or waiting-for-acknowledgement alarms;
 * shelved, suppressed, out-of-service and inactive+acknowledged alarms are not shown. */
function isLiveVisible(a) {
  if (a.activeTime == null) return false;
  if (a.shelved || a.suppressed || a.outOfService) return false;
  if (!a.active && a.acked) return false;
  return true;
}

/* R4.6: Activation History view draws only activation events:
 * Transition = Active (including auto-acknowledged activations where AutoAcknowledged=TRUE and Acked=TRUE).
 * Shelved/suppressed/OOS filtering is controlled by opts.hideShelvedSuppressedOos (default true). */
function isHistoryActivation(a, opts = {}) {
  if (a.activeTime == null) return false;
  if (a.transition.toLowerCase() !== 'active') return false;
  if (opts.hideShelvedSuppressedOos !== false && (a.shelved || a.suppressed || a.outOfService)) return false;
  return true;
}

/* R11.3 / R11.4: Control Actions list shows only eligible operator DOWNLOAD and CHANGE events,
 * excluding alarm acknowledgements. */
function isEligibleOperatorAction(op) {
  if (op.time == null) return false;
  return op.eventType === 'DOWNLOAD' || op.eventType === 'CHANGE';
}

/* ------------------------------------------------------------------ */
/* Excel demo data source                                              */
/* ------------------------------------------------------------------ */

const SHEET_ALIASES = {
  live: ['LiveAlarms', 'Live Alarms', '实时报警'],
  history: ['HistoryAlarms', 'History Alarms', '历史报警'],
  actions: ['OperatorActions', 'Operator Actions', '操作员操作'],
};

function findSheet(wb, kind) {
  const names = wb.SheetNames;
  for (const alias of SHEET_ALIASES[kind]) {
    const hit = names.find((n) => n.replace(/\s/g, '').toLowerCase() === alias.replace(/\s/g, '').toLowerCase());
    if (hit) return wb.Sheets[hit];
  }
  return null;
}

class ExcelAlarmSource {
  constructor(opts = {}) {
    this.name = 'Excel demo data';
    this.label = 'Demo Data';
    this.candidates = opts.candidates || [];   // [{ url, kind }] tried in order
    this.pollMs = opts.pollMs ?? 5000;          // re-read the workbook on the 5 s sync (R15.4)
    this.loadedFrom = null;
    this.fileKind = null;
    this.listeners = new Set();
    this.timer = null;
    this.lastSignature = '';
    this.workbook = null;
    this.warnings = [];
    this._historyCache = null;
    this._actionsCache = null;
  }

  async fetchWorkbook() {
    let lastErr = null;
    for (const c of this.candidates) {
      try {
        const res = await fetch(c.url + (c.url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) { lastErr = new Error(c.url + ': HTTP ' + res.status); continue; }
        const buf = await res.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array', cellDates: false });
        this.loadedFrom = c.url;
        this.fileKind = c.kind;
        return wb;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('No data file found');
  }

  /* Load a workbook chosen by the user with the file picker (fallback when no server is used). */
  async loadFromFile(file) {
    const buf = await file.arrayBuffer();
    this.workbook = XLSX.read(buf, { type: 'array', cellDates: false });
    this._historyCache = null;
    this._actionsCache = null;
    this.loadedFrom = file.name;
    this.fileKind = 'picked';
    this.candidates = [];
    const alarms = this.readLive(this.workbook);
    const historyEvents = this.readHistory(this.workbook);
    const operatorActions = this.readOperatorActions(this.workbook);
    this.emit({ type: 'snapshot', alarms, historyEvents, operatorActions });
    return { alarms, historyEvents, operatorActions };
  }

  readLive(wb) {
    const ws = findSheet(wb, 'live');
    if (!ws) throw new Error('Worksheet "LiveAlarms" not found in ' + this.loadedFrom);
    const rows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
    this.warnings = [];
    const alarms = [];
    rows.forEach((r, i) => {
      const a = normalizeAlarm(r, i + 2);
      if (a.activeTime == null) { this.warnings.push('Row ' + (i + 2) + ': ActiveTime missing or invalid, skipped'); return; }
      alarms.push(a);
    });
    return alarms;
  }

  readHistory(wb) {
    if (!wb) return [];
    const ws = findSheet(wb, 'history');
    if (!ws) return [];
    const rows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
    const events = [];
    rows.forEach((r, i) => {
      const a = normalizeAlarm(r, i + 2);
      if (a.activeTime != null) events.push(a);
    });
    return events;
  }

  readOperatorActions(wb) {
    if (!wb) return [];
    const ws = findSheet(wb, 'actions');
    if (!ws) return [];
    const rows = XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
    const actions = [];
    rows.forEach((r, i) => {
      const op = normalizeOperatorAction(r, i + 2);
      if (isEligibleOperatorAction(op)) actions.push(op);
    });
    return actions;
  }

  async getCurrentAlarms() {
    if (!this.workbook || this.candidates.length) {
      this.workbook = await this.fetchWorkbook();
      this._historyCache = null;
      this._actionsCache = null;
    }
    const alarms = this.readLive(this.workbook);
    this.lastSignature = JSON.stringify(alarms);
    return alarms;
  }

  /* A3 / R4.9: query history events by optional [start, end] time range (epoch ms).
   * When start/end are omitted, returns all raw normalized rows from HistoryAlarms. */
  async getHistoryEvents(start, end) {
    if (!this.workbook && this.candidates.length) {
      this.workbook = await this.fetchWorkbook();
      this._historyCache = null;
      this._actionsCache = null;
    }
    if (!this._historyCache) this._historyCache = this.readHistory(this.workbook);
    if (start == null && end == null) return this._historyCache;
    return this._historyCache.filter((a) => (start == null || a.activeTime >= start) && (end == null || a.activeTime <= end));
  }

  /* A4 / R11.2: query eligible operator actions (DOWNLOAD / CHANGE) by optional [start, end] range. */
  async getOperatorActions(start, end) {
    if (!this.workbook && this.candidates.length) {
      this.workbook = await this.fetchWorkbook();
      this._historyCache = null;
      this._actionsCache = null;
    }
    if (!this._actionsCache) this._actionsCache = this.readOperatorActions(this.workbook);
    if (start == null && end == null) return this._actionsCache;
    return this._actionsCache.filter((op) => (start == null || op.time >= start) && (end == null || op.time <= end));
  }

  subscribe(listener) {
    this.listeners.add(listener);
    if (!this.timer && this.candidates.length) {
      this.timer = setInterval(() => this.poll(), this.pollMs);
    }
    return () => { this.listeners.delete(listener); };
  }

  async poll() {
    if (!this.candidates.length) return;
    try {
      const prevKind = this.fileKind;
      const wb = await this.fetchWorkbook();
      const alarms = this.readLive(wb);
      this.workbook = wb;
      this._historyCache = null;
      this._actionsCache = null;
      const sig = JSON.stringify(alarms);
      if (sig !== this.lastSignature || prevKind !== this.fileKind) {
        this.lastSignature = sig;
        const historyEvents = this.readHistory(wb);
        const operatorActions = this.readOperatorActions(wb);
        this.emit({ type: 'snapshot', alarms, historyEvents, operatorActions });
      }
    } catch (e) {
      this.emit({ type: 'error', error: e });
    }
  }

  emit(evt) { for (const l of this.listeners) l(evt); }
}

/* ------------------------------------------------------------------ */
/* Reserved: OPC UA Part 9 (A&C) + Part 11 (HA) + Operator Actions     */
/* ------------------------------------------------------------------ */
/*
 * Placeholder for the future production interfaces (R4.9, R11.2, R14.1, D15-D17, D22).
 * Browsers cannot speak OPC UA directly (R14.17); the expected design is a
 * server-side gateway that:
 *   1. Subscribes to OPC UA Part 9 (Alarms & Conditions) for live alarms
 *      -> getCurrentAlarms() (A1, ConditionRefresh) and subscribe() incremental updates (A2);
 *   2. Queries OPC UA Part 11 (Historical Access, §6.5.2 HistoryRead ReadEventDetails)
 *      -> getHistoryEvents(start, end) (A3);
 *   3. Queries the operator action / Event Chronicle database for DOWNLOAD and CHANGE events
 *      -> getOperatorActions(start, end) (A4).
 */
class OpcUaPushAlarmSource {
  constructor(opts = {}) {
    this.name = 'OPC UA A&C / HA (reserved)';
    this.label = opts.serverName || 'OPC UA';
    this.endpoint = opts.endpoint || null;
    this.historyEndpoint = opts.historyEndpoint || null;
    this.actionEndpoint = opts.actionEndpoint || null;
    this.listeners = new Set();
  }
  async getCurrentAlarms() { throw new Error('OPC UA Part 9 real-time source is reserved and not implemented yet'); }
  subscribe(listener) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  async getHistoryEvents(start, end) { throw new Error('OPC UA Part 11 Historical Access source is reserved (' + start + '..' + end + ')'); }
  async getOperatorActions(start, end) { throw new Error('Operator action event source is reserved (' + start + '..' + end + ')'); }
}
return { ExcelAlarmSource, OpcUaPushAlarmSource, isLiveVisible, isHistoryActivation, isEligibleOperatorAction };
})();
/* Alarm Mosaic replica - live view (MVP). Built from scratch per requirements v2.0. */
const { ExcelAlarmSource, OpcUaPushAlarmSource, isLiveVisible, isHistoryActivation, isEligibleOperatorAction } = __ds;

const $ = (id) => document.getElementById(id);

const INTERVALS = [
  ['1s', 1e3], ['5s', 5e3], ['15s', 15e3], ['30s', 30e3], ['1m', 60e3], ['5m', 300e3],
  ['15m', 900e3], ['30m', 1800e3], ['1h', 3600e3], ['2h', 7200e3], ['4h', 14400e3],
];
const PRIORITIES = ['Critical', 'Warning', 'Advisory'];
const ICON_DIR = 'assets/icons/';
const ICON_FILE = {
  Critical: { activeUnack: 'AlarmIcon_Critical.png', activeAck: 'AlarmIcon_Critical_ActAck.png', inactiveUnack: 'AlarmIcon_Critical_InactUnAck.png' },
  Warning: { activeUnack: 'AlarmIcon_Warning.png', activeAck: 'AlarmIcon_Warning_ActAck.png', inactiveUnack: 'AlarmIcon_Warning_Inact_UnAck.png' },
  Advisory: { activeUnack: 'AlarmIcon_Advisory.png', activeAck: 'AlarmIcon_Advisory_ActAck.png', inactiveUnack: 'AlarmIcon_Advisory_InactUnAck.png' },
};
const CHARS = [
  { key: 'Priority', label: 'Priority', get: (a) => a.priority.toUpperCase() },
  { key: 'Type', label: 'Type', get: (a) => a.alarmType },
  { key: 'PlantArea', label: 'Plant Area', get: (a) => a.plantArea },
  { key: 'Unit', label: 'Unit', get: (a) => a.unit },
  { key: 'Classification', label: 'Classification', get: (a) => a.classification },
  { key: 'Source', label: 'Source', get: (a) => a.sourceName },
  { key: 'Display', label: 'Display', get: (a) => a.display },
];
const COLUMNS = [
  { key: 'Ack', label: 'Ack', width: 38 },
  { key: 'DateTime', label: 'Date/Time', width: 152 },
  { key: 'Unit', label: 'Unit', width: 90 },
  { key: 'ModuleParameter', label: 'Module/Parameter', width: 165 },
  { key: 'Description', label: 'Description', width: 180 },
  { key: 'Type', label: 'Type', width: 66 },
  { key: 'Message', label: 'Message', width: 152 },
  { key: 'Help', label: 'Help', width: 44 },
  { key: 'Priority', label: 'Priority', width: 80 },
];
const CA_COLUMNS = [
  { key: 'DateTime', label: 'Date/Time', width: 152 },
  { key: 'Area', label: 'Area', width: 110 },
  { key: 'Node', label: 'Node', width: 76 },
  { key: 'Unit', label: 'Unit', width: 84 },
  { key: 'Module', label: 'Module', width: 88 },
  { key: 'ModuleDescription', label: 'Module Description', width: 156 },
  { key: 'Parameter', label: 'Parameter', width: 76 },
  { key: 'User', label: 'User', width: 76 },
  { key: 'Change', label: 'Change', width: 160 },
];
const PREFS_KEY = 'alarmMosaic.userPreferences.v1';
const SYS_OVERLAY_KEY = 'alarmMosaic.systemSettingsOverlay.v1';
const OOB_ICON_IDS = Array.from({ length: 72 }, (_, i) => 'oob_' + String(i + 1).padStart(2, '0'));
const EC_NODES = ['Local (Demo Data)', 'EC-SERVER-01 (Demo)', 'EC-SERVER-02 (Demo)'];
const CHAR_DESCRIPTIONS = {
  Priority: 'Include Priorities as a characteristic in the Characteristic Filter region.',
  Type: 'Include Types as a characteristic in the Characteristic Filter region.',
  PlantArea: 'Include Plant Areas as a characteristic in the Characteristic Filter region.',
  Unit: 'Include Units as a characteristic in the Characteristic Filter region.',
  Classification: 'Include Classifications as a characteristic in the Characteristic Filter region.',
  Source: 'Include Sources as a characteristic in the Characteristic Filter region.',
  Display: 'Include Displays as a characteristic in the Characteristic Filter region.',
};
const DEFAULT_SYS_SETTINGS = {
  allowAcknowledge: false,
  blinkUnacknowledged: false,
  priorityIcons: { Critical: 'default', Warning: 'default', Advisory: 'default' },
  alarmListColumns: COLUMNS.map((c) => c.key),
  characteristics: CHARS.map((c) => c.key),
};
const DEFAULT_PREFS = {
  interval: '1m', theme: 'light', charWidth: 230, listsHeight: 260,
  charPinned: true, alarmListPinned: true, colWidths: {}, expanded: { Unit: true },
  // phase 2
  controlActionsPinned: false, caColWidths: {}, caColOrder: null, caListRatio: 0.48,
  // phase 3 (R10.4, R13.5)
  endTime: null, eventChronicleNode: EC_NODES[0],
  alColOrder: null, alColVisible: null, alSysColsSig: null,
};
const MAX_HISTORY_DRAWN = 1000; // R4.5 / R15.2 (Activation History view)
const SYNC_MS = 5000;          // R15.4
const MAX_DRAWN = 500;         // R6.16 / R15.1
const ICON_W = 26, ICON_H = 24;

const state = {
  config: {
    allowAcknowledge: false,
    blinkUnacknowledged: false,
    priorityIcons: { Critical: 'default', Warning: 'default', Advisory: 'default' },
    characteristics: CHARS.map((c) => c.key),
    alarmListColumns: COLUMNS.map((c) => c.key),
    userName: 'OPERATOR',
    demoTimeMode: 'auto',
    demoReferenceTime: '2026-12-21T04:00:00.000Z',
    historyHideShelvedSuppressedOos: true,
  },
  fileConfig: null,
  configFileHash: 'file-default',
  configSource: 'defaults',
  _restoredEndTime: false,
  viewMode: 'live',        // phase 2: 'live' | 'history'
  rawHistory: [],
  historyAlarms: [],       // activation events shown in Activation History view
  operatorActions: [],     // eligible DOWNLOAD / CHANGE events
  actionsByContainer: [],
  actionsInSpan: [],
  selectedActionIds: new Set(),
  selectedEventContainerIdx: null,
  caCorrespMode: null,     // null | 'char' (R8.6/R8.7) | 'overflow' (R6.8)
  caTempShown: false,      // Control Actions shown temporarily after clicking an event count icon
  historyOverLimit: false,
  historyInSpanTotal: 0,
  prefs: loadPrefs(),
  rawAlarms: [],
  liveAlarms: [],
  timeShift: 0,
  intervalMs: 60e3,
  endTime: null,          // right margin of the timeline
  followNow: true,
  nContainers: 1,
  containerW: 40,
  startTime: null,
  spanMs: 0,
  selected: new Set(),    // alarmIds selected by click / list / rectangle / overflow
  charSel: null,          // { key, value } characteristic sub-item selected (highlight)
  filters: {},            // key -> { mode: 'hideSelected'|'hideUnselected', values: Set }
  expanded: {},
  bannerClosed: false,
  drawn: [],              // alarms drawn on the timeline (layout)
  iconEls: new Map(),
  layout: new Map(),      // alarmId -> {x, y, container}
  overflowByContainer: [],
  lastSync: 0,
  dataInfo: null,
  charStats: null,
};

/* ---------------------------------------------------------------- utils */
function loadPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    delete saved.colOrder;
    delete saved.alarmListColumns;
    return { ...DEFAULT_PREFS, ...saved };
  }
  catch (e) { return { ...DEFAULT_PREFS }; }
}
function savePrefs() {
  const p = state.prefs;
  p.interval = INTERVALS.find((i) => i[1] === state.intervalMs)?.[0] || '1m';
  p.theme = document.body.classList.contains('theme-dark') ? 'dark' : 'light';
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (e) { /* ignore */ }
}
const pad = (n, w = 2) => String(n).padStart(w, '0');
function fmtDateTime(t) {
  const d = new Date(t);
  let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return (d.getMonth() + 1) + '/' + d.getDate() + '/' + d.getFullYear() + ' ' + h + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + ' ' + ap;
}
function fmtClock(t, withSec) {
  const d = new Date(t);
  let h = d.getHours(); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return h + ':' + pad(d.getMinutes()) + (withSec ? ':' + pad(d.getSeconds()) : '') + ' ' + ap;
}
function fmtHMS(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
}
function fmtAge(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return s + (s === 1 ? ' second' : ' seconds');
  const m = Math.floor(s / 60);
  if (m < 60) return m + (m === 1 ? ' minute' : ' minutes');
  const h = Math.floor(m / 60);
  if (h < 48) return h + (h === 1 ? ' hour' : ' hours') + (m % 60 ? ' ' + (m % 60) + ' minutes' : '');
  const d = Math.floor(h / 24);
  return d + ' days';
}
function isValidOobIcon(id) {
  return typeof id === 'string' && /^oob_(0[1-9]|[1-6][0-9]|7[0-2])$/.test(id);
}
function getPriorityIconId(priority, iconsObj) {
  const icons = iconsObj || state.config.priorityIcons || {};
  const id = icons[priority];
  return isValidOobIcon(id) ? id : 'default';
}
function priorityIconImgSrc(priority, alarmState, iconsObj) {
  const id = getPriorityIconId(priority, iconsObj);
  if (id !== 'default') return ICON_DIR + 'oob/' + id + '.png';
  const f = ICON_FILE[priority] || ICON_FILE.Critical;
  return ICON_DIR + (f[alarmState] || f.activeUnack);
}
function renderAlarmIconHtml(priority, alarmState, opts = {}) {
  const id = getPriorityIconId(priority, opts.iconsObj);
  const effState = alarmState || 'activeUnack';
  const blinkCls = opts.blink ? ' alarm-blink' : '';
  const sizeCls = opts.size === 16 ? ' size-16' : '';
  if (id === 'default') {
    const src = priorityIconImgSrc(priority, effState, opts.iconsObj);
    return '<img src="' + src + '" alt="" draggable="false"' + (blinkCls ? ' class="' + blinkCls.trim() + '"' : '') + '>';
  }
  const src = ICON_DIR + 'oob/' + id + '.png';
  const checkSvg = effState === 'activeAck'
    ? '<svg class="ack-check" viewBox="0 0 20 20" aria-hidden="true">' +
        '<path d="M5 10.5 L8.5 14 L15.5 6.5" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M5 10.5 L8.5 14 L15.5 6.5" fill="none" stroke="#111111" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>'
    : '';
  return '<span class="custom-alarm-icon state-' + effState + sizeCls + blinkCls + '"><img src="' + src + '" alt="" draggable="false">' + checkSvg + '</span>';
}
function iconSrc(a) {
  // R4.7 / R7.9: in Activation History view icons only mark the occurrence time (active-unacknowledged style)
  if (state.viewMode === 'history') return priorityIconImgSrc(a.priority, 'activeUnack');
  return priorityIconImgSrc(a.priority, a.state);
}
function isHistory() { return state.viewMode === 'history'; }
function historyHideSSO() {
  const q = new URLSearchParams(location.search).get('historyHideSSO');
  if (q === '0' || q === 'false') return false;
  if (q === '1' || q === 'true') return true;
  return state.config.historyHideShelvedSuppressedOos !== false;
}
function nowMs() { return state.referenceNow != null ? state.referenceNow : Date.now() + state.timeShift; }
// wall clock shown in the status bar: demo reference time when the demo clock is fixed
function clockMs() { return state.referenceNow != null ? state.referenceNow : Date.now(); }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* ---------------------------------------------------------------- data */
let source = null;

function hashText(str) {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}
function sanitizeSysSettings(raw, fallback) {
  const fb = fallback || DEFAULT_SYS_SETTINGS;
  const r = (raw && typeof raw === 'object') ? raw : {};
  const validColKeys = new Set(COLUMNS.map((c) => c.key));
  const validCharKeys = new Set(CHARS.map((c) => c.key));
  const cols = Array.isArray(r.alarmListColumns)
    ? [...new Set(r.alarmListColumns.filter((k) => validColKeys.has(k)))]
    : fb.alarmListColumns.slice();
  const chars = Array.isArray(r.characteristics)
    ? [...new Set(r.characteristics.filter((k) => validCharKeys.has(k)))]
    : fb.characteristics.slice();
  const rawIcons = (r.priorityIcons && typeof r.priorityIcons === 'object') ? r.priorityIcons : {};
  const priorityIcons = {};
  for (const p of PRIORITIES) {
    priorityIcons[p] = isValidOobIcon(rawIcons[p]) ? rawIcons[p] : (rawIcons[p] === 'default' ? 'default' : (fb.priorityIcons?.[p] || 'default'));
  }
  return {
    allowAcknowledge: typeof r.allowAcknowledge === 'boolean' ? r.allowAcknowledge : !!fb.allowAcknowledge,
    blinkUnacknowledged: typeof r.blinkUnacknowledged === 'boolean' ? r.blinkUnacknowledged : !!fb.blinkUnacknowledged,
    priorityIcons,
    alarmListColumns: cols.length ? cols : fb.alarmListColumns.slice(),
    characteristics: chars,
  };
}
function readSysOverlay() {
  try {
    const txt = localStorage.getItem(SYS_OVERLAY_KEY);
    return txt ? JSON.parse(txt) : null;
  } catch (e) { return null; }
}
async function loadConfig() {
  let fileSys = sanitizeSysSettings(DEFAULT_SYS_SETTINGS, DEFAULT_SYS_SETTINGS);
  if (location.protocol === 'file:') {
    state.configFileHash = 'file-default';
    state.fileConfig = fileSys;
    state.configSource = 'file-defaults';
  } else {
    try {
      const r = await fetch('config/system-settings.json', { cache: 'no-store' });
      if (r.ok) {
        const rawText = await r.text();
        state.configFileHash = hashText(rawText.trim());
        const parsed = JSON.parse(rawText);
        // keep non-system demo settings from config file
        for (const k of ['userName', 'demoTimeMode', 'demoReferenceTime', 'historyHideShelvedSuppressedOos']) {
          if (parsed[k] !== undefined) state.config[k] = parsed[k];
        }
        fileSys = sanitizeSysSettings(parsed, DEFAULT_SYS_SETTINGS);
        state.fileConfig = fileSys;
        state.configSource = 'config-file';
      } else {
        state.configFileHash = 'default-fallback';
        state.fileConfig = fileSys;
        state.configSource = 'defaults';
      }
    } catch (e) {
      state.configFileHash = 'default-fallback';
      state.fileConfig = fileSys;
      state.configSource = 'defaults';
    }
  }
  // Apply browser overlay only if its baseConfigHash matches the current config file hash.
  // If config/system-settings.json changed since the overlay was saved, discard the stale overlay.
  const overlay = readSysOverlay();
  if (overlay && overlay.settings && overlay.baseConfigHash === state.configFileHash) {
    const merged = sanitizeSysSettings(overlay.settings, state.fileConfig);
    state.config = { ...state.config, ...merged };
    state.configSource = 'overlay';
  } else {
    if (overlay && overlay.baseConfigHash && overlay.baseConfigHash !== state.configFileHash) {
      try { localStorage.removeItem(SYS_OVERLAY_KEY); } catch (e) {}
      state.configSource = 'config-file-updated';
    }
    state.config = { ...state.config, ...state.fileConfig };
  }
}

async function detectDataSource() {
  const params = new URLSearchParams(location.search);
  const override = params.get('data');
  if (override) return [{ url: override, kind: 'override' }];
  try {
    const r = await fetch('api/datasource', { cache: 'no-store' });
    if (r.ok) {
      const info = await r.json();
      state.dataInfo = info;
      return info.candidates;
    }
  } catch (e) { /* no server (file://) */ }
  return [
    { url: '../demo-data/alarm_demo_data.xlsx', kind: 'demo' },
    { url: 'sample/alarm_demo_data.xlsx', kind: 'sample' },
  ];
}

function restorePersistedEndTime() {
  if (state._restoredEndTime) return;
  state._restoredEndTime = true;
  if (state.prefs.endTime != null && Number.isFinite(state.prefs.endTime)) {
    state.followNow = false;
    state.endTime = Math.min(nowMs(), state.prefs.endTime);
  }
}

function applyAlarms(raw) {
  state.rawAlarms = raw;
  computeClock(raw);
  restorePersistedEndTime();
  state.liveAlarms = raw.filter(isLiveVisible).map((a) => ({ ...a, activeTime: a.activeTime + state.timeShift }));
  state.liveAlarms.sort((a, b) => b.activeTime - a.activeTime || a.alarmId.localeCompare(b.alarmId));
  // drop selections of alarms that no longer exist
  const ids = new Set(state.liveAlarms.map((a) => a.alarmId));
  for (const id of [...state.selected]) if (!ids.has(id)) state.selected.delete(id);
  if (isHistory()) {
    const ids = new Set(state.historyAlarms.map((a) => a.alarmId));
    for (const id of [...state.selected]) if (!ids.has(id)) state.selected.delete(id);
  }
  updateDataIndicator();
}

/* Phase 2: HistoryAlarms -> activation events (R4.6). */
function applyHistory(rawHist) {
  state.rawHistory = rawHist || [];
  const hideSSO = historyHideSSO();
  state.historyAlarms = state.rawHistory
    .filter((a) => isHistoryActivation(a, { hideShelvedSuppressedOos: hideSSO }))
    .map((a) => ({ ...a, activeTime: a.activeTime + state.timeShift, time: a.time + state.timeShift }));
  state.historyAlarms.sort((a, b) => b.activeTime - a.activeTime || a.alarmId.localeCompare(b.alarmId));
}

/* Phase 2: OperatorActions -> eligible DOWNLOAD / CHANGE events (R11.3, R11.4). */
function applyOperatorActions(rawOps) {
  state.operatorActions = (rawOps || [])
    .filter(isEligibleOperatorAction)
    .map((op) => ({ ...op, time: op.time + state.timeShift }));
  state.operatorActions.sort((a, b) => b.time - a.time || a.eventId.localeCompare(b.eventId));
  const ids = new Set(state.operatorActions.map((op) => op.eventId));
  for (const id of [...state.selectedActionIds]) if (!ids.has(id)) state.selectedActionIds.delete(id);
}

async function loadPhase2Data() {
  try {
    const [h, o] = await Promise.all([source.getHistoryEvents(), source.getOperatorActions()]);
    applyHistory(h);
    applyOperatorActions(o);
  } catch (e) { /* history / actions are optional */ }
}

/* Phase 2: view switching (R4.12-R4.15) */
function setViewMode(mode) {
  if (mode !== 'live' && mode !== 'history') return;
  if (state.viewMode === mode) return;
  state.viewMode = mode;
  state.selected.clear();
  state.charSel = null;
  state.selectedActionIds.clear();
  state.selectedEventContainerIdx = null;
  state.caCorrespMode = null;
  if (mode === 'history') {
    // R4.12: keep the current live view time range and container interval
    state.followNow = false;
    state.bannerClosed = false;
  } else {
    state.followNow = true;
    state.endTime = nowMs();
    state.historyOverLimit = false;
    state.historyInSpanTotal = 0;
    if (hasFilters()) state.bannerClosed = false;
  }
  renderAll();
}

/* Demo clock.
 * demoTimeMode (config/system-settings.json, override with ?time=):
 *   'reference' - "current time" is fixed at demoReferenceTime (demo data reference time)
 *   'auto'      - real clock, unless the newest alarm is more than 1 h old (or in the future);
 *                 then all times are shifted so the newest alarm is 10 s before now
 *   'shift'     - always shift as above
 *   'asis'      - real clock, data times unchanged
 * Default: 'reference' when the teammate demo file is loaded and demoReferenceTime is set, otherwise 'auto'.
 * ?ref=<ISO time> overrides demoReferenceTime.
 */
function computeClock(raw) {
  const q = new URLSearchParams(location.search);
  const kind = source ? source.fileKind : null;
  const refStr = q.get('ref') || state.config.demoReferenceTime;
  let mode = q.get('time') || state.config.demoTimeMode || 'auto';
  const pickedName = source && source.loadedFrom ? String(source.loadedFrom) : '';
  const isDemoFile = kind === 'demo' || (kind === 'picked' && /(^|[\\/])alarm_demo_data\.xlsx$/i.test(pickedName));
  if (!q.get('time') && mode === 'auto' && isDemoFile && refStr) mode = 'reference';
  state.timeShift = 0;
  state.clockMode = mode;
  state.referenceNow = null;
  if (mode === 'reference' && refStr) {
    const ref = Date.parse(refStr);
    if (!isNaN(ref)) { state.referenceNow = ref; return; }
  }
  if (mode !== 'asis' && raw.length) {
    const newest = Math.max(...raw.map((a) => a.activeTime));
    const lag = Date.now() - newest;
    if (mode === 'shift' || lag > 3600e3 || lag < -60e3) state.timeShift = Date.now() - newest - 10e3;
  }
}

function updateDataIndicator() {
  const el = $('data-indicator');
  if (!source) return;
  const kind = source.fileKind;
  const txt = kind === 'demo' ? 'Data: demo-data/alarm_demo_data.xlsx'
    : kind === 'sample' ? 'Data: sample file (demo-data not found)'
    : kind === 'picked' ? 'Data: ' + source.loadedFrom
    : kind === 'override' ? 'Data: ' + source.loadedFrom : '';
  el.textContent = txt + (state.timeShift ? ' (times shifted to now)' : state.referenceNow != null ? ' (current time fixed at demo reference time)' : '');
  el.title = source.loadedFrom || '';
}

/* ---------------------------------------------------------------- filtering / highlight */
function passesFilters(a) {
  for (const c of CHARS) {
    const f = state.filters[c.key];
    if (!f) continue;
    const v = c.get(a);
    if (f.mode === 'hideSelected' && f.values.has(v)) return false;
    if (f.mode === 'hideUnselected' && !f.values.has(v)) return false;
  }
  return true;
}
function hasFilters() { return Object.keys(state.filters).length > 0; }
function activeAlarms() { return isHistory() ? state.historyAlarms : state.liveAlarms; }
function visibleAlarms() { return activeAlarms().filter(passesFilters); }
function charOf(key) { return CHARS.find((c) => c.key === key); }
function matchesCharSel(a) {
  if (!state.charSel) return false;
  return charOf(state.charSel.key).get(a) === state.charSel.value;
}
function isHighlighted(a) { return state.selected.has(a.alarmId) || matchesCharSel(a); }

/* ---------------------------------------------------------------- timeline geometry */
function computeGeometry() {
  const plot = $('tl-plot');
  const W = plot.clientWidth;
  const cw = state.containerW;
  const n = Math.max(1, Math.floor(W / cw));
  state.nContainers = n;
  const now = nowMs();
  if (state.followNow || state.endTime == null) state.endTime = now;
  if (state.endTime > now) state.endTime = now;
  state.spanMs = n * state.intervalMs;
  state.startTime = state.endTime - state.spanMs;
  // x offset so containers are right-aligned (right edge = endTime)
  state.plotRight = W;
}

function containerIndex(t) {
  // containers are counted from the right: 0 = newest container [end - interval, end]
  return Math.floor((state.endTime - t) / state.intervalMs);
}
function containerLeft(idxFromRight) {
  return state.plotRight - (idxFromRight + 1) * state.containerW;
}

/* ---------------------------------------------------------------- rendering: timeline */
function renderTimeline() {
  computeGeometry();
  const hist = isHistory();
  $('timeline-pane').classList.toggle('view-history', hist);
  $('tl-watermark').hidden = !hist;
  $('btn-acthist').classList.toggle('active', hist);
  // R12.2: Acknowledge Alarm(s) is available in the live view only
  $('btn-ack').hidden = hist;
  $('sep-ack').hidden = hist;

  const vis = visibleAlarms();
  const end = state.endTime, start = state.startTime;
  const plot = $('tl-plot');
  const H = plot.clientHeight;

  let inSpan, older, newer;
  if (!hist) {
    // ---- phase 1 live view (unchanged) ----
    // alarms at or before the right margin, newest first
    const upToEnd = vis.filter((a) => a.activeTime <= end);
    newer = vis.filter((a) => a.activeTime > end);
    // R6.16: draw at most the newest 500; older ones count into Older Alarms
    const drawable = upToEnd.slice(0, MAX_DRAWN);
    const beyondLimit = upToEnd.slice(MAX_DRAWN);
    inSpan = drawable.filter((a) => a.activeTime > start);
    older = drawable.filter((a) => a.activeTime <= start).concat(beyondLimit);
    state.historyOverLimit = false;
    state.historyInSpanTotal = 0;
  } else {
    // ---- Activation History view: at most 1000 icons in the displayed span (R4.5, R4.11, R15.2) ----
    const prevOver = state.historyOverLimit;
    newer = vis.filter((a) => a.activeTime > end);
    const inSpanAll = vis.filter((a) => a.activeTime > start && a.activeTime <= end);
    state.historyInSpanTotal = inSpanAll.length;
    state.historyOverLimit = inSpanAll.length > MAX_HISTORY_DRAWN;
    if (state.historyOverLimit && !prevOver) state.bannerClosed = false;
    inSpan = inSpanAll.slice(0, MAX_HISTORY_DRAWN);            // newest first
    older = vis.filter((a) => a.activeTime <= start).concat(inSpanAll.slice(MAX_HISTORY_DRAWN));
  }

  // bucket into containers
  const buckets = Array.from({ length: state.nContainers }, () => []);
  for (const a of inSpan) {
    let idx = containerIndex(a.activeTime);
    if (idx < 0) idx = 0;
    if (idx >= state.nContainers) { older.push(a); continue; }
    buckets[idx].push(a);
  }

  // phase 2 (R6.10): operator actions per container, shown as event count icons in #tl-top
  const actBuckets = Array.from({ length: state.nContainers }, () => []);
  const actsInSpan = [];
  for (const op of state.operatorActions) {
    if (op.time > start && op.time <= end) {
      actsInSpan.push(op);
      let idx = containerIndex(op.time);
      if (idx < 0) idx = 0;
      if (idx < state.nContainers) actBuckets[idx].push(op);
    }
  }
  state.actionsByContainer = actBuckets;
  state.actionsInSpan = actsInSpan;
  renderEventCountIcons();

  // background grid + separators
  const frag = document.createDocumentFragment();
  for (let i = 0; i <= state.nContainers; i++) {
    const x = state.plotRight - i * state.containerW;
    if (x < 0) break;
    const s = document.createElement('div'); s.className = 'container-sep'; s.style.left = x + 'px'; frag.appendChild(s);
  }
  for (let y = H - 4 * ICON_H; y > 0; y -= 4 * ICON_H) {
    const g = document.createElement('div'); g.className = 'grid-line'; g.style.top = y + 'px'; frag.appendChild(g);
  }

  // icons
  state.layout.clear();
  state.overflowByContainer = [];
  const slotBottom = 2;
  for (let idx = 0; idx < state.nContainers; idx++) {
    const list = buckets[idx]; // newest first (vis is sorted desc)
    if (!list.length) { state.overflowByContainer.push([]); continue; }
    // R6.6: stack chronologically with oldest at the bottom and newest at the top
    const asc = list.slice().reverse();
    const maxFit = Math.max(1, Math.floor((H - slotBottom) / ICON_H));
    let shown = asc.length, overflow = [];
    if (asc.length > maxFit) {
      const fit = Math.max(0, Math.floor((H - slotBottom - 22) / ICON_H));
      shown = fit;
      overflow = asc.slice(fit);  // newest alarms off the top of the stack
    }
    state.overflowByContainer.push(overflow);
    const left = containerLeft(idx) + Math.floor((state.containerW - ICON_W) / 2);
    for (let k = 0; k < shown; k++) {
      const a = asc[k];
      const y = H - slotBottom - (k + 1) * ICON_H;
      const el = document.createElement('div');
      const shouldBlink = !!state.config.blinkUnacknowledged && !hist && !a.acked;
      el.className = 'alarm-icon' + (shouldBlink ? ' alarm-blink' : '');
      el.dataset.id = a.alarmId;
      el.style.left = left + 'px';
      el.style.top = y + 'px';
      el.innerHTML = renderAlarmIconHtml(a.priority, hist ? 'activeUnack' : a.state, { blink: false });
      frag.appendChild(el);
      state.layout.set(a.alarmId, { x: left, y, idx });
    }
    if (overflow.length) {
      const o = document.createElement('div');
      o.className = 'overflow-icon';
      o.dataset.idx = idx;
      o.style.left = (containerLeft(idx) + 2) + 'px';
      o.style.width = (state.containerW - 4) + 'px';
      o.title = overflow.length + ' more alarm(s)';
      o.innerHTML = '<img src="' + ICON_DIR + 'OverflowNumber.png" alt=""><span>' + overflow.length + '</span>';
      frag.appendChild(o);
    }
  }
  plot.replaceChildren(frag);
  state.drawn = inSpan;

  renderAxis();
  renderSideCount('older', 'Older Alarms', older);
  renderSideCount('newer', 'Newer Alarms', newer);
  renderScrollRow(vis);
  updateSelectionStyles();
  renderStatusBar(vis);
  renderBanner();
  renderAlarmList();   // R10.1: list follows the displayed span (scroll, >|, interval, resize)
  renderControlActionsList();
}

function renderEventCountIcons() {
  const topEl = $('tl-top');
  const frag = document.createDocumentFragment();
  for (let idx = 0; idx < state.nContainers; idx++) {
    const acts = state.actionsByContainer[idx] || [];
    if (!acts.length) continue;   // only shown when count > 0
    const ev = document.createElement('div');
    ev.className = 'event-count-icon';
    if (state.selectedEventContainerIdx === idx && acts.every((a) => state.selectedActionIds.has(a.eventId))) ev.classList.add('active');
    ev.dataset.idx = idx;
    ev.style.left = (containerLeft(idx) + 1) + 'px';
    ev.style.width = (state.containerW - 2) + 'px';
    ev.title = acts.length + ' control action' + (acts.length === 1 ? '' : 's') + ' in this interval';
    ev.innerHTML = '<img src="' + ICON_DIR + 'Icon_TimelineEvents_16x16.png" alt=""><span>' + acts.length + '</span>';
    frag.appendChild(ev);
  }
  topEl.replaceChildren(frag);
}

function renderAxis() {
  const axis = $('tl-axis');
  const frag = document.createDocumentFragment();
  const iv = state.intervalMs;
  // label every container if labels fit, otherwise every k containers
  const labelEvery = state.containerW >= 70 ? 1 : Math.ceil(70 / state.containerW);
  for (let i = 0; i <= state.nContainers; i++) {
    const x = state.plotRight - i * state.containerW;
    if (x < -1) break;
    const t = state.endTime - i * iv;
    const tick = document.createElement('div');
    const major = i % labelEvery === 0;
    tick.className = 'axis-tick' + (major ? ' major' : '');
    tick.style.left = Math.max(0, x - (major ? 1 : 0)) + 'px';
    frag.appendChild(tick);
    // minor ticks between containers
    if (i < state.nContainers) {
      for (let m = 1; m < 5; m++) {
        const mt = document.createElement('div'); mt.className = 'axis-tick';
        mt.style.left = (x - (m * state.containerW) / 5) + 'px'; mt.style.height = '3px';
        frag.appendChild(mt);
      }
    }
    if (major && x > 24 && x < state.plotRight - 10) {
      const l = document.createElement('div'); l.className = 'axis-label';
      l.style.left = x + 'px';
      l.textContent = fmtClock(t, iv < 60e3);
      frag.appendChild(l);
    }
  }
  axis.replaceChildren(frag);
}

function countByPriority(list) {
  const r = {};
  for (const p of PRIORITIES) r[p] = { total: 0, unack: 0 };
  for (const a of list) { r[a.priority].total++; if (!a.acked) r[a.priority].unack++; }
  return r;
}

function renderSideCount(id, title, list) {
  const el = $(id);
  const foot = $(id + '-foot');
  if (!list.length) { el.hidden = true; foot.style.flexBasis = '0px'; return; }
  el.hidden = false;
  foot.style.flexBasis = '118px';
  const c = countByPriority(list);
  const unackTotal = list.filter((a) => !a.acked).length;
  let html = '<h4>' + title + '</h4>';
  for (const p of PRIORITIES) {
    // history icons carry no state information, so the unacknowledged counts are not shown there
    html += '<div class="sc-row"><img src="' + priorityIconImgSrc(p, 'activeUnack') + '" alt=""><span>' + p + ': ' + c[p].total + (isHistory() ? '' : ' [' + c[p].unack + ']') + '</span></div>';
  }
  html += '<div class="sc-total">Total: ' + list.length + (isHistory() ? '' : ' [' + unackTotal + ']') + '</div>';
  el.innerHTML = html;
}

let scrollSyncing = false;
function renderScrollRow(vis) {
  $('scroll-start').textContent = fmtDateTime(state.startTime);
  $('scroll-end').textContent = fmtDateTime(state.endTime);
  const sc = $('tl-scroll');
  let oldest = vis.length ? Math.min(...vis.map((a) => a.activeTime)) : state.startTime;
  if (isHistory()) {
    const hs = state.historyAlarms;
    if (hs.length) oldest = Math.min(oldest, hs[hs.length - 1].activeTime);
    const os = state.operatorActions;
    if (os.length) oldest = Math.min(oldest, os[os.length - 1].time);
  }
  const now = nowMs();
  const historyMs = Math.max(state.spanMs, now - oldest + state.intervalMs);
  const ratio = historyMs / state.spanMs;
  $('tl-scroll-inner').style.width = Math.ceil(sc.clientWidth * ratio) + 'px';
  const maxScroll = sc.scrollWidth - sc.clientWidth;
  const earliestEnd = now - historyMs + state.spanMs;
  const frac = historyMs > state.spanMs ? (state.endTime - earliestEnd) / (historyMs - state.spanMs) : 1;
  scrollSyncing = true;
  sc.scrollLeft = Math.round(Math.max(0, Math.min(1, frac)) * maxScroll);
  scrollSyncing = false;
  sc.dataset.history = historyMs;
  sc.dataset.oldestEnd = earliestEnd;
}

function renderStatusBar(vis) {
  const unack = vis.filter((a) => !a.acked).length;
  $('sb-total').textContent = 'Total Alarms: ' + vis.length;
  $('sb-unack').textContent = isHistory() ? 'Unacknowledged: [--]' : 'Unacknowledged: [' + unack + ']';
  $('sb-span').textContent = 'Time Span: ' + fmtHMS(state.spanMs);
  $('sb-interval').textContent = 'Container Time Interval: ' + fmtHMS(state.intervalMs);
  const ecNode = state.prefs.eventChronicleNode || EC_NODES[0];
  $('sb-server').textContent = 'Connected to ' + (ecNode === EC_NODES[0] ? (source ? source.label : 'Demo Data') : ecNode);
  $('sb-user').textContent = 'User name: ' + (state.config.userName || 'OPERATOR');
  $('sb-clock').textContent = fmtDateTime(clockMs());
}

function renderBanner() {
  const b = $('banner');
  const hist = isHistory();
  const filtered = hasFilters();
  const show = (hist || filtered) && !state.bannerClosed;   // R12.3
  b.hidden = !show;
  // phase 2 history segments
  $('banner-hist-text').hidden = !hist;
  $('banner-return').hidden = !hist;
  $('banner-sep').hidden = !(hist && filtered);
  $('banner-text').hidden = !filtered;
  $('banner-clear').hidden = !filtered;
  if (hist) {
    let html = 'This is not an updating view.';
    if (state.historyOverLimit) {
      // R4.11 / R12.6
      html += ' <span class="banner-limit-warn">The maximum number of alarms (1,000) is presented (' + state.historyInSpanTotal + ' in the time span shown).</span>';
    }
    $('banner-hist-text').innerHTML = html;
  }
  if (filtered) {
    const parts = [];
    for (const c of CHARS) {
      const f = state.filters[c.key];
      if (!f) continue;
      parts.push(c.label + ': ' + (f.mode === 'hideSelected' ? 'Hide Selected' : 'Hide Unselected') + ' (' + [...f.values].join(', ') + ')');
    }
    $('banner-text').textContent = 'Alarms are currently filtered. ' + parts.join('; ');
  }
  $('btn-removefilter').disabled = !filtered;
}

/* ---------------------------------------------------------------- rendering: alarm list */
function sysColsSig() {
  return (Array.isArray(state.config.alarmListColumns) ? state.config.alarmListColumns : COLUMNS.map((c) => c.key)).join(',');
}
/* System settings decide which columns may be shown (uysa decision): the user's show/hide
 * adjustments only apply within the columns allowed by system settings. */
function getSystemColumnKeys() {
  const valid = new Set(COLUMNS.map((c) => c.key));
  const sysKeys = (Array.isArray(state.config.alarmListColumns) && state.config.alarmListColumns.length
    ? state.config.alarmListColumns
    : COLUMNS.map((c) => c.key)).filter((k) => valid.has(k));
  return sysKeys.length ? sysKeys : COLUMNS.map((c) => c.key);
}
function getVisibleColumnKeys() {
  const sysKeys = getSystemColumnKeys();
  const allowed = new Set(sysKeys);
  if (Array.isArray(state.prefs.alColVisible) && state.prefs.alColVisible.length && state.prefs.alSysColsSig === sysColsSig()) {
    const userKeys = state.prefs.alColVisible.filter((k) => allowed.has(k));
    if (userKeys.length) return userKeys;
  }
  return sysKeys.length ? sysKeys : COLUMNS.map((c) => c.key);
}
function getOrderedColumns() {
  const byKey = new Map(COLUMNS.map((c) => [c.key, c]));
  const visKeys = getVisibleColumnKeys();
  const visSet = new Set(visKeys);
  const order = Array.isArray(state.prefs.alColOrder) && state.prefs.alColOrder.length
    ? state.prefs.alColOrder.filter((k) => visSet.has(k))
    : [];
  const ordered = order.slice();
  const missing = visKeys.filter((k) => !ordered.includes(k));
  if (ordered.length) {
    // uysa decision: every column that reappears (re-allowed by system settings, restored because a
    // system settings change cleared the user's hide, or re-shown by the user) is inserted at its
    // default-order position: after the last currently displayed column that precedes it in the
    // default order, or at the front if there is none. Several at once are inserted in default order.
    const defIdx = (k) => COLUMNS.findIndex((c) => c.key === k);
    for (const k of missing.slice().sort((a, b) => defIdx(a) - defIdx(b))) {
      let pos = -1;
      ordered.forEach((o, i) => { if (defIdx(o) < defIdx(k)) pos = i; });
      ordered.splice(pos + 1, 0, k);
    }
  } else {
    for (const k of missing) ordered.push(k);
  }
  return ordered.map((k) => byKey.get(k)).filter(Boolean);
}

/* Full column order = displayed columns in their current order, then columns hidden by the user
 * placed by the same default-order rule, so hiding never loses the user's order of the other columns. */
function fullColumnOrder() {
  const disp = getOrderedColumns().map((c) => c.key);
  const allowed = getSystemColumnKeys();
  const dispSet = new Set(disp);
  const hidden = allowed.filter((k) => !dispSet.has(k));
  const defIdx = (k) => COLUMNS.findIndex((c) => c.key === k);
  const full = disp.slice();
  if (!full.length) return allowed.slice();
  for (const k of hidden.sort((a, b) => defIdx(a) - defIdx(b))) {
    let pos = -1;
    full.forEach((o, i) => { if (defIdx(o) < defIdx(k)) pos = i; });
    full.splice(pos + 1, 0, k);
  }
  return full;
}

/* Detect a change of the system settings column list between loads (uysa decision):
 * keep the user's adjusted order, clear nothing else here, and remember which system-allowed
 * columns were not allowed before so getOrderedColumns() can insert them at their default position. */
function reconcileSystemColumns() {
  const p = state.prefs;
  const cur = sysColsSig();
  state.colReallowed = [];
  const prev = typeof p.alSysSeenSig === 'string' ? p.alSysSeenSig
    : (typeof p.alSysColsSig === 'string' ? p.alSysColsSig : null);
  if (prev !== null && prev !== cur) {
    // system column list changed: user show/hide overrides are cleared; reappearing columns are
    // inserted by the default-order rule in getOrderedColumns(). Persist the resulting order.
    if (Array.isArray(p.alColOrder) && p.alColOrder.length) {
      p.alColOrder = getOrderedColumns().map((c) => c.key);
    }
    // drop the cleared user show/hide overrides so they cannot come back if the system list
    // later returns to the list they were saved against
    p.alColVisible = null;
    p.alSysColsSig = null;
  }
  if (p.alSysSeenSig !== cur) { p.alSysSeenSig = cur; savePrefs(); }
}

function showAlarmColumnsMenu(x, y) {
  const visKeys = getVisibleColumnKeys();
  const visSet = new Set(visKeys);
  const items = [
    { label: 'Alarm List Columns (Show / Hide)', disabled: true },
    '-',
  ];
  // only columns allowed by system settings are listed; a column hidden by system settings cannot be re-shown by the user
  const allowedMenu = new Set(getSystemColumnKeys());
  for (const c of COLUMNS.filter((c) => allowedMenu.has(c.key))) {
    const shown = visSet.has(c.key);
    const isLast = shown && visSet.size <= 1;
    items.push({
      label: (shown ? '✓ ' : '   ') + c.label,
      disabled: isLast,
      action: () => {
        const allowedNow = new Set(getSystemColumnKeys());
        if (!allowedNow.has(c.key)) return;
        const next = new Set(getVisibleColumnKeys().filter((k) => allowedNow.has(k)));
        const hadOrder = Array.isArray(state.prefs.alColOrder) && state.prefs.alColOrder.length;
        const fullBefore = hadOrder ? fullColumnOrder() : null;
        if (next.has(c.key)) {
          if (next.size <= 1) return;
          next.delete(c.key);
        } else {
          next.add(c.key);
        }
        state.prefs.alColVisible = COLUMNS.map((col) => col.key).filter((k) => next.has(k) && allowedNow.has(k));
        // keep the full order (including user-hidden columns) so a re-shown column returns by the default-order rule
        if (hadOrder) state.prefs.alColOrder = fullBefore;
        state.prefs.alSysColsSig = sysColsSig();
        savePrefs();
        renderAlarmListHead();
        renderAlarmList();
      },
    });
  }
  items.push('-');
  items.push({
    label: 'Reset Columns to System Default',
    action: () => {
      state.prefs.alColOrder = null;
      state.prefs.alColVisible = null;
      state.prefs.alSysColsSig = null;
      savePrefs();
      renderAlarmListHead();
      renderAlarmList();
    },
  });
  showMenu(items, x, y);
}

function renderAlarmListHead() {
  const head = $('alarmlist-head');
  const cols = getOrderedColumns();
  head.innerHTML = cols.map((c) => {
    const w = state.prefs.colWidths[c.key] || c.width;
    return '<th class="draggable" draggable="true" data-key="' + c.key + '" title="Drag to reorder; right-click to show/hide columns" style="width:' + w + 'px;min-width:' + w + 'px;max-width:' + w + 'px">' + c.label + '<span class="col-resizer"></span></th>';
  }).join('');
  head.querySelectorAll('.col-resizer').forEach((r) => {
    r.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const th = r.parentElement; const key = th.dataset.key;
      th.draggable = false;
      const x0 = e.clientX; const w0 = th.offsetWidth;
      const move = (ev) => {
        const w = Math.max(30, w0 + ev.clientX - x0);
        state.prefs.colWidths[key] = w;
        renderAlarmListHead(); renderAlarmList();
      };
      const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); savePrefs(); };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    });
  });

  let dragKey = null;
  head.querySelectorAll('th').forEach((th) => {
    th.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      showAlarmColumnsMenu(e.clientX, e.clientY);
    });
    th.addEventListener('dragstart', (e) => {
      dragKey = th.dataset.key;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragKey);
    });
    th.addEventListener('dragover', (e) => {
      if (!dragKey || th.dataset.key === dragKey) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      th.classList.add('col-drag-over');
    });
    th.addEventListener('dragleave', () => th.classList.remove('col-drag-over'));
    th.addEventListener('drop', (e) => {
      e.preventDefault();
      th.classList.remove('col-drag-over');
      const targetKey = th.dataset.key;
      if (!dragKey || !targetKey || dragKey === targetKey) return;
      const keys = getOrderedColumns().map((c) => c.key);
      const from = keys.indexOf(dragKey), to = keys.indexOf(targetKey);
      if (from < 0 || to < 0) return;
      keys.splice(from, 1);
      keys.splice(to, 0, dragKey);
      state.prefs.alColOrder = keys;
      savePrefs();
      renderAlarmListHead();
      renderAlarmList();
    });
    th.addEventListener('dragend', () => {
      dragKey = null;
      head.querySelectorAll('th.col-drag-over').forEach((el) => el.classList.remove('col-drag-over'));
    });
  });
}

function renderAlarmList() {
  const cols = getOrderedColumns();
  // R10.1 (uysa decision): only alarms drawn on the timeline in the currently displayed span,
  // including alarms hidden behind overflow icons; Older/Newer Alarms are excluded.
  const drawnIds = new Set(state.drawn.map((a) => a.alarmId));
  const rows = visibleAlarms().filter((a) => drawnIds.has(a.alarmId)); // newest first (R10.2)
  // drop selections of alarms that left the displayed span (keep list/timeline selection consistent)
  for (const id of [...state.selected]) if (!drawnIds.has(id)) state.selected.delete(id);
  const body = $('alarmlist-body');
  const html = rows.map((a) => {
    const tds = cols.map((c) => {
      const w = state.prefs.colWidths[c.key] || c.width;
      const st = ' style="width:' + w + 'px;min-width:' + w + 'px;max-width:' + w + 'px"';
      switch (c.key) {
        case 'Ack': {
          const hist = isHistory();
          const shouldBlink = !!state.config.blinkUnacknowledged && !hist && !a.acked;
          return '<td class="ack"' + st + ' title="Acknowledge (not available)">' +
            renderAlarmIconHtml(a.priority, hist ? 'activeUnack' : a.state, { size: 16, blink: shouldBlink }) +
          '</td>';
        }
        case 'Priority': return '<td' + st + '>' + a.priority.toUpperCase() + '</td>';
        case 'DateTime': return '<td' + st + '>' + fmtDateTime(a.activeTime) + '</td>';
        case 'Unit': return '<td' + st + '>' + escapeHtml(a.unit) + '</td>';
        case 'ModuleParameter': return '<td' + st + '>' + escapeHtml(a.moduleParameter) + '</td>';
        case 'Description': return '<td' + st + '>' + escapeHtml(a.description) + '</td>';
        case 'Type': return '<td' + st + '>' + escapeHtml(a.alarmType) + '</td>';
        case 'Message': return '<td' + st + '>' + escapeHtml(a.message) + '</td>';
        case 'Help': return '<td class="help"' + st + '>' + (a.hasAlarmHelp ? '<img src="' + ICON_DIR + 'HelpIcon.png" alt="Alarm Help" title="Alarm Help" data-help="' + escapeHtml(a.alarmId) + '">' : '') + '</td>';
      }
      return '<td' + st + '></td>';
    }).join('');
    return '<tr data-id="' + escapeHtml(a.alarmId) + '">' + tds + '</tr>';
  }).join('');
  body.innerHTML = html;
  updateSelectionStyles();
}

/* ---------------------------------------------------------------- rendering: Control Actions list (phase 2, R11) */
function getOrderedCaColumns() {
  const byKey = new Map(CA_COLUMNS.map((c) => [c.key, c]));
  const saved = Array.isArray(state.prefs.caColOrder) ? state.prefs.caColOrder : null;
  if (saved && saved.length) {
    const ordered = saved.map((k) => byKey.get(k)).filter(Boolean);
    for (const c of CA_COLUMNS) if (!ordered.includes(c)) ordered.push(c);
    return ordered;
  }
  return CA_COLUMNS.slice();
}

function renderControlActionsHead() {
  const head = $('calist-head');
  const cols = getOrderedCaColumns();
  head.innerHTML = cols.map((c) => {
    const w = state.prefs.caColWidths[c.key] || c.width;
    return '<th class="draggable" draggable="true" data-key="' + c.key + '" style="width:' + w + 'px;min-width:' + w + 'px;max-width:' + w + 'px">' + c.label + '<span class="col-resizer"></span></th>';
  }).join('');

  head.querySelectorAll('.col-resizer').forEach((r) => {
    r.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const th = r.parentElement; const key = th.dataset.key;
      th.draggable = false;
      const x0 = e.clientX, w0 = th.offsetWidth;
      const move = (ev) => {
        const w = Math.max(30, w0 + ev.clientX - x0);
        state.prefs.caColWidths[key] = w;
        renderControlActionsHead(); renderControlActionsList();
      };
      const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); savePrefs(); };
      document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    });
  });

  let dragKey = null;
  head.querySelectorAll('th').forEach((th) => {
    th.addEventListener('dragstart', (e) => {
      dragKey = th.dataset.key;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragKey);
    });
    th.addEventListener('dragover', (e) => {
      if (!dragKey || th.dataset.key === dragKey) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      th.classList.add('col-drag-over');
    });
    th.addEventListener('dragleave', () => th.classList.remove('col-drag-over'));
    th.addEventListener('drop', (e) => {
      e.preventDefault();
      th.classList.remove('col-drag-over');
      const targetKey = th.dataset.key;
      if (!dragKey || !targetKey || dragKey === targetKey) return;
      const keys = getOrderedCaColumns().map((c) => c.key);
      const from = keys.indexOf(dragKey), to = keys.indexOf(targetKey);
      if (from < 0 || to < 0) return;
      keys.splice(from, 1);
      keys.splice(to, 0, dragKey);
      state.prefs.caColOrder = keys;
      savePrefs();
      renderControlActionsHead();
      renderControlActionsList();
    });
    th.addEventListener('dragend', () => {
      dragKey = null;
      head.querySelectorAll('th.col-drag-over').forEach((el) => el.classList.remove('col-drag-over'));
    });
  });
}

function caCellValue(op, key) {
  switch (key) {
    case 'DateTime': return fmtDateTime(op.time);
    case 'Area': return op.area;
    case 'Node': return op.node;
    case 'Unit': return op.unit;
    case 'Module': return op.module;
    case 'ModuleDescription': return op.moduleDescription;
    case 'Parameter': return op.parameter;
    case 'User': return op.user;
    case 'Change': return op.change;
  }
  return '';
}

/* Rule A (demo-stage convention for R8.6, R8.7, R6.8):
 * An operator action corresponds to an alarm when action.module (non-empty) equals
 * the module part of alarm.moduleParameter before '/' or alarm.sourceName.
 * No time window and no fallback to Unit matching. */
function alarmModuleSet(alarms) {
  const mods = new Set();
  for (const a of alarms) {
    const mp = (a.moduleParameter || '').split('/')[0].trim();
    if (mp) mods.add(mp);
    const src = (a.sourceName || '').trim();
    if (src) mods.add(src);
  }
  return mods;
}

function computeCorrespondingActionIds() {
  let alarms = [];
  if (state.caCorrespMode === 'char' && state.charSel) {
    alarms = visibleAlarms().filter(matchesCharSel);
  } else if (state.caCorrespMode === 'overflow' && state.selected.size) {
    alarms = [...state.selected].map(alarmById).filter(Boolean);
  }
  if (!alarms.length) return new Set();
  const mods = alarmModuleSet(alarms);
  const ids = new Set();
  for (const op of state.actionsInSpan) {
    const m = (op.module || '').trim();
    if (m && mods.has(m)) ids.add(op.eventId);
  }
  return ids;
}

function clearCaCorresp() {
  if (state.caCorrespMode) {
    state.caCorrespMode = null;
    renderControlActionsList();
  }
}

function renderControlActionsList() {
  let hlIds = state.selectedActionIds;
  let groupAtTop = false;
  if (state.caCorrespMode === 'char') {
    if (!state.charSel) state.caCorrespMode = null;
    else { hlIds = computeCorrespondingActionIds(); groupAtTop = true; }
  } else if (state.caCorrespMode === 'overflow') {
    if (!state.selected.size) state.caCorrespMode = null;
    else { hlIds = computeCorrespondingActionIds(); groupAtTop = true; }
  }
  // R8.7: group highlighted events at the top (newest first), remaining events below (newest first)
  let rows = state.actionsInSpan;
  if (groupAtTop && hlIds.size > 0) {
    const hlRows = [], otherRows = [];
    for (const op of rows) (hlIds.has(op.eventId) ? hlRows : otherRows).push(op);
    rows = hlRows.concat(otherRows);
  }
  const cols = getOrderedCaColumns();
  const html = rows.map((op) => {
    const tds = cols.map((c) => {
      const w = state.prefs.caColWidths[c.key] || c.width;
      return '<td style="width:' + w + 'px;min-width:' + w + 'px;max-width:' + w + 'px">' + escapeHtml(caCellValue(op, c.key)) + '</td>';
    }).join('');
    return '<tr data-id="' + escapeHtml(op.eventId) + '"' + (hlIds.has(op.eventId) ? ' class="hl"' : '') + '>' + tds + '</tr>';
  }).join('');
  $('calist-body').innerHTML = html;
}

function scrollControlActionsToFirstHighlighted() {
  const sc = $('calist-scroll');
  const tr = $('calist-body').querySelector('tr.hl');
  if (!tr || !sc) return;
  const thead = $('calist').querySelector('thead');
  sc.scrollTop = Math.max(0, tr.offsetTop - (thead ? thead.offsetHeight : 0));
}

/* ---------------------------------------------------------------- rendering: characteristics */
function computeCharStats() {
  // R8.5: every sub-item with an active alarm count >= 1; based on the alarms shown (after filters)
  const vis = visibleAlarms();
  const stats = {};
  for (const c of CHARS) {
    const m = new Map();
    for (const a of vis) { const v = c.get(a) || ''; m.set(v, (m.get(v) || 0) + 1); }
    const items = [...m.entries()].map(([value, count]) => ({ value, count }));
    items.sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
    stats[c.key] = items;
  }
  state.charStats = stats;
}

function renderCharacteristics() {
  if (!state.charStats) computeCharStats();
  const body = $('char-body');
  const scrollTop = body.scrollTop;
  const visibleChars = CHARS.filter((c) => state.config.characteristics.includes(c.key));
  const expandedCount = visibleChars.filter((c) => state.expanded[c.key] && (state.charStats[c.key] || []).length > 0).length;
  const bodyH = body.clientHeight || 500;
  const headTotalH = visibleChars.length * 25 + 12;
  const availTotal = Math.max(160, bodyH - headTotalH);
  const perChart = expandedCount > 0 ? Math.max(150, Math.floor(availTotal / expandedCount)) : 0;

  const frag = document.createDocumentFragment();
  for (const c of visibleChars) {
    const items = state.charStats[c.key] || [];
    const expanded = !!state.expanded[c.key];
    const g = document.createElement('div'); g.className = 'char-group';
    const head = document.createElement('div');
    head.className = 'char-head' + (expanded ? ' expanded' : '');
    head.dataset.key = c.key;
    head.innerHTML = '<span class="char-arrow"></span><span>' + c.label + '</span><span class="char-count">(' + items.length + ')</span>';
    g.appendChild(head);
    if (expanded && items.length) {
      const wrap = document.createElement('div'); wrap.className = 'char-items';
      const total = items.reduce((s, i) => s + i.count, 0);
      items.forEach((it, i) => {
        const hh = Math.max(4, Math.round((it.count / Math.max(1, total)) * perChart));
        const row = document.createElement('div');
        const sel = state.charSel && state.charSel.key === c.key && state.charSel.value === it.value;
        row.className = 'char-item alt' + (i % 2) + (sel ? ' selected' : '');
        row.dataset.key = c.key; row.dataset.value = it.value;
        const showText = hh >= 16;
        row.innerHTML = '<div class="char-bar" style="height:' + hh + 'px"><span>' + (showText ? it.count : '') + '</span></div>' +
          '<div class="char-label" style="height:' + hh + 'px"><span>' + (showText ? escapeHtml(it.value) : '') + '</span></div>';
        wrap.appendChild(row);
      });
      g.appendChild(wrap);
    }
    frag.appendChild(g);
  }
  body.replaceChildren(frag);
  body.scrollTop = scrollTop;
}

/* ---------------------------------------------------------------- selection styles */
function updateSelectionStyles() {
  $('tl-plot').querySelectorAll('.alarm-icon').forEach((el) => {
    const a = alarmById(el.dataset.id);
    el.classList.toggle('selected', !!a && state.selected.has(a.alarmId));
    el.classList.toggle('hl', !!a && !state.selected.has(a.alarmId) && matchesCharSel(a));
  });
  $('alarmlist-body').querySelectorAll('tr').forEach((tr) => {
    const a = alarmById(tr.dataset.id);
    tr.classList.toggle('selected', !!a && state.selected.has(a.alarmId));
    tr.classList.toggle('hl', !!a && !state.selected.has(a.alarmId) && matchesCharSel(a));
  });
  const single = state.selected.size === 1;
  $('btn-alarmhelp').disabled = !single;
  ['btn-faceplate', 'btn-control', 'btn-detail'].forEach((id) => { $(id).dataset.reserved = single ? '1' : '0'; });
}
function alarmById(id) { return activeAlarms().find((a) => a.alarmId === id); }

function scrollListTo(id) {
  const tr = $('alarmlist-body').querySelector('tr[data-id="' + CSS.escape(id) + '"]');
  if (tr) tr.scrollIntoView({ block: 'nearest' });
}
function scrollListToNewestHighlighted() {
  const rows = [...$('alarmlist-body').querySelectorAll('tr')];
  const tr = rows.find((r) => { const a = alarmById(r.dataset.id); return a && isHighlighted(a); });
  if (tr) tr.scrollIntoView({ block: 'start' });
}

/* ---------------------------------------------------------------- full render */
function renderAll(opts = {}) {
  renderTimeline();
  renderAlarmList();
  if (opts.stats !== false) computeCharStats();
  renderCharacteristics();
  renderIntervals();
}

function renderIntervals() {
  const box = $('intervals');
  if (!box.children.length) {
    box.innerHTML = INTERVALS.map(([l, ms]) => '<button class="interval-btn" data-ms="' + ms + '" title="Container time interval ' + l + '">' + l + '</button>').join('');
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.interval-btn');
      if (b) setInterval_(Number(b.dataset.ms));
    });
  }
  box.querySelectorAll('.interval-btn').forEach((b) => b.classList.toggle('active', Number(b.dataset.ms) === state.intervalMs));
}
function setInterval_(ms) {
  state.intervalMs = ms;
  savePrefs();
  renderAll({ stats: false });
}

/* ---------------------------------------------------------------- tooltip */
const tip = $('tooltip');
function showTip(html, x, y) {
  tip.innerHTML = html; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let left = x + 14, top = y + 16;
  if (left + r.width > window.innerWidth - 4) left = x - r.width - 8;
  if (top + r.height > window.innerHeight - 4) top = y - r.height - 8;
  tip.style.left = left + 'px'; tip.style.top = top + 'px';
}
function hideTip() { tip.hidden = true; }
function alarmTipHtml(a) {
  return '<div>' + escapeHtml(a.moduleParameter) + '</div>' +
    '<div>Change From Normal Value ' + escapeHtml(a.changeFromNormal) + '</div>' +
    '<div>' + fmtDateTime(a.activeTime) + '</div>' +
    '<div>Age: ' + fmtAge(nowMs() - a.activeTime) + '</div>';
}

/* ---------------------------------------------------------------- context menu */
const menu = $('ctxmenu');
function showMenu(items, x, y) {
  menu.innerHTML = items.map((it, i) => it === '-' ? '<div class="msep"></div>' :
    '<div class="mi' + (it.disabled ? ' disabled' : '') + '" data-i="' + i + '">' + escapeHtml(it.label) + '</div>').join('');
  menu.hidden = false;
  const r = menu.getBoundingClientRect();
  menu.style.left = Math.min(x, window.innerWidth - r.width - 2) + 'px';
  menu.style.top = Math.min(y, window.innerHeight - r.height - 2) + 'px';
  menu.querySelectorAll('.mi').forEach((el) => {
    el.addEventListener('click', () => {
      const it = items[Number(el.dataset.i)];
      if (it.disabled) return;
      hideMenu();
      it.action && it.action();
    });
  });
}
function hideMenu() { menu.hidden = true; }

function openAlarmHelp(a) {
  const q = a ? '?alarm=' + encodeURIComponent(a.alarmId) + '&mp=' + encodeURIComponent(a.moduleParameter) +
    '&desc=' + encodeURIComponent(a.description) + '&unit=' + encodeURIComponent(a.unit) + '&type=' + encodeURIComponent(a.alarmType) +
    '&priority=' + encodeURIComponent(a.priority) + '&msg=' + encodeURIComponent(a.message) : '';
  window.open('alarm-help.html' + q, 'AlarmHelp', 'width=900,height=640');
}

function alarmContextMenu(a, x, y) {
  if (!state.selected.has(a.alarmId)) { state.selected = new Set([a.alarmId]); state.charSel = null; updateSelectionStyles(); renderCharacteristics(); }
  const hist = isHistory();
  if (state.selected.size > 1) {
    if (hist) { hideMenu(); return; }   // R4.10: no Acknowledge in Activation History view
    // R9.8 / R9.10: only Acknowledge Alarm(s), shown disabled
    showMenu([{ label: 'Acknowledge Alarm(s)', disabled: true }], x, y);
    return;
  }
  const ackItems = hist ? [] : [
    { label: 'Acknowledge Alarm(s)', disabled: true },          // D11
    '-',
  ];
  showMenu([
    ...ackItems,
    { label: 'Control Display...', disabled: true },            // D7 reserved
    { label: 'Faceplate Display...', disabled: true },          // D7 reserved
    { label: 'Alarm Help...', action: () => openAlarmHelp(a) }, // D12
    { label: 'Detail Display...', disabled: true },             // D7 reserved
    // Hardware Condition Summary not offered (D13)
  ], x, y);
}

/* ---------------------------------------------------------------- timeline mouse interaction */
function setupTimelineEvents() {
  const plot = $('tl-plot');
  const timeline = $('timeline');
  let drag = null;

  // phase 2, R6.10: click an event count icon -> highlight those events in Control Actions and
  // bring at least one of them to the top. If Control Actions is hidden it is shown temporarily
  // (the pinned preference is not changed).
  $('tl-top').addEventListener('click', (e) => {
    const evEl = e.target.closest('.event-count-icon');
    if (!evEl) return;
    hideMenu();
    const idx = Number(evEl.dataset.idx);
    const acts = state.actionsByContainer[idx] || [];
    if (!acts.length) return;
    state.caCorrespMode = null;
    state.selectedActionIds = new Set(acts.map((a) => a.eventId));
    state.selectedEventContainerIdx = idx;
    if (!isCaVisible()) { state.caTempShown = true; updateListLayout(); renderTimeline(); }
    else { renderEventCountIcons(); renderControlActionsList(); }
    scrollControlActionsToFirstHighlighted();
  });

  plot.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    hideMenu();
    const icon = e.target.closest('.alarm-icon');
    const ov = e.target.closest('.overflow-icon');
    if (icon || ov) return;
    const r = timeline.getBoundingClientRect();
    drag = { x0: e.clientX - r.left, y0: e.clientY - r.top, moved: false, ctrl: e.ctrlKey };
  });
  window.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const r = timeline.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (Math.abs(x - drag.x0) + Math.abs(y - drag.y0) > 4) drag.moved = true;
    if (drag.moved) {
      const rb = $('rubber'); rb.hidden = false;
      rb.style.left = Math.min(x, drag.x0) + 'px'; rb.style.top = Math.min(y, drag.y0) + 'px';
      rb.style.width = Math.abs(x - drag.x0) + 'px'; rb.style.height = Math.abs(y - drag.y0) + 'px';
    }
  });
  window.addEventListener('mouseup', (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    $('rubber').hidden = true;
    if (d.moved) {
      // rectangle selection (R9.2)
      const r = timeline.getBoundingClientRect();
      const x1 = Math.min(d.x0, e.clientX - r.left), x2 = Math.max(d.x0, e.clientX - r.left);
      const y1 = Math.min(d.y0, e.clientY - r.top), y2 = Math.max(d.y0, e.clientY - r.top);
      const pr = plot.getBoundingClientRect(); const offY = pr.top - r.top;
      const ids = [];
      plot.querySelectorAll('.alarm-icon').forEach((el) => {
        const ix = el.offsetLeft, iy = el.offsetTop + offY;
        if (ix + ICON_W >= x1 && ix <= x2 && iy + ICON_H >= y1 && iy <= y2) ids.push(el.dataset.id);
      });
      state.selected = d.ctrl ? new Set([...state.selected, ...ids]) : new Set(ids);
      state.charSel = null;
      clearCaCorresp();
      updateSelectionStyles(); renderCharacteristics();
    } else {
      // click on empty chart deselects (R9.3)
      state.selected.clear(); state.charSel = null;
      clearCaCorresp();
      updateSelectionStyles(); renderCharacteristics();
    }
  });

  plot.addEventListener('click', (e) => {
    const icon = e.target.closest('.alarm-icon');
    if (icon) {
      const id = icon.dataset.id;
      if (e.ctrlKey) { if (state.selected.has(id)) state.selected.delete(id); else state.selected.add(id); }
      else state.selected = new Set([id]);   // R9.1 single selection
      state.charSel = null;
      clearCaCorresp();
      updateSelectionStyles(); renderCharacteristics();
      scrollListTo(id);
      return;
    }
    const ov = e.target.closest('.overflow-icon');
    if (ov && e.detail === 1) {
      setTimeout(() => {
        if (ov.dataset.dbl) { delete ov.dataset.dbl; return; }
        const list = state.overflowByContainer[Number(ov.dataset.idx)] || [];
        state.selected = new Set(list.map((a) => a.alarmId));   // R6.8
        state.charSel = null;
        state.caCorrespMode = list.length ? 'overflow' : null;
        state.selectedActionIds.clear();
        state.selectedEventContainerIdx = null;
        if (list.length && !isCaVisible()) {
          state.caTempShown = true;
          updateListLayout();
          renderTimeline();
        } else {
          renderEventCountIcons();
          renderControlActionsList();
        }
        updateSelectionStyles(); renderCharacteristics();
        if (list.length) scrollListTo(list[list.length - 1].alarmId);
        $('calist-scroll').scrollTop = 0;
      }, 220);
    }
  });
  plot.addEventListener('dblclick', (e) => {
    const ov = e.target.closest('.overflow-icon');
    if (!ov) return;
    ov.dataset.dbl = '1';
    // R6.9: decrease container time interval
    const i = INTERVALS.findIndex(([, ms]) => ms === state.intervalMs);
    if (i > 0) setInterval_(INTERVALS[i - 1][1]);
  });

  plot.addEventListener('contextmenu', (e) => {
    e.preventDefault(); hideTip();
    const icon = e.target.closest('.alarm-icon');
    if (icon) alarmContextMenu(alarmById(icon.dataset.id), e.clientX, e.clientY);
    else hideMenu();
  });

  let hoverEl = null;
  plot.addEventListener('mousemove', (e) => {
    const icon = e.target.closest('.alarm-icon');
    if (icon) {
      hoverEl = icon;
      const a = alarmById(icon.dataset.id);
      if (a) showTip(alarmTipHtml(a), e.clientX, e.clientY);
    } else if (hoverEl) { hoverEl = null; hideTip(); }
  });
  plot.addEventListener('mouseleave', () => { hoverEl = null; hideTip(); });

  // horizontal scroll bar (R6.11) + persist End date/time user preference (R13.5)
  let scrollSaveTimer = null;
  $('tl-scroll').addEventListener('scroll', () => {
    if (scrollSyncing) return;
    const sc = $('tl-scroll');
    const maxScroll = sc.scrollWidth - sc.clientWidth;
    if (maxScroll <= 0) return;
    const frac = sc.scrollLeft / maxScroll;
    const historyMs = Number(sc.dataset.history), earliestEnd = Number(sc.dataset.oldestEnd);
    const now = nowMs();
    if (frac >= 0.999) { if (!isHistory()) state.followNow = true; state.endTime = now; }
    else { state.followNow = false; state.endTime = earliestEnd + frac * (historyMs - state.spanMs); }
    renderTimeline();
    clearTimeout(scrollSaveTimer);
    scrollSaveTimer = setTimeout(() => {
      state.prefs.endTime = state.followNow ? null : state.endTime;
      savePrefs();
    }, 150);
  });
}

/* ---------------------------------------------------------------- alarm list events */
function setupListEvents() {
  const body = $('alarmlist-body');
  body.addEventListener('click', (e) => {
    const help = e.target.closest('[data-help]');
    if (help) { openAlarmHelp(alarmById(help.dataset.help)); return; }
    const tr = e.target.closest('tr');
    if (!tr) return;
    const id = tr.dataset.id;
    if (e.ctrlKey) { if (state.selected.has(id)) state.selected.delete(id); else state.selected.add(id); }
    else state.selected = new Set([id]);
    state.charSel = null;
    clearCaCorresp();
    updateSelectionStyles(); renderCharacteristics();
  });
  body.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const tr = e.target.closest('tr');
    if (tr) alarmContextMenu(alarmById(tr.dataset.id), e.clientX, e.clientY);
  });
}

/* ---------------------------------------------------------------- Control Actions list events (phase 2) */
function setupControlActionsEvents() {
  $('calist-body').addEventListener('click', (e) => {
    const tr = e.target.closest('tr');
    if (!tr) return;
    const id = tr.dataset.id;
    state.caCorrespMode = null;
    state.selectedEventContainerIdx = null;
    if (e.ctrlKey) { if (state.selectedActionIds.has(id)) state.selectedActionIds.delete(id); else state.selectedActionIds.add(id); }
    else state.selectedActionIds = new Set([id]);
    renderEventCountIcons();
    renderControlActionsList();
  });
}

/* ---------------------------------------------------------------- characteristic events */
function setupCharEvents() {
  const body = $('char-body');
  body.addEventListener('click', (e) => {
    const head = e.target.closest('.char-head');
    if (head) { const k = head.dataset.key; state.expanded[k] = !state.expanded[k]; state.prefs.expanded = state.expanded; savePrefs(); renderCharacteristics(); return; }
    const item = e.target.closest('.char-item');
    if (item) {
      const key = item.dataset.key, value = item.dataset.value;
      if (state.charSel && state.charSel.key === key && state.charSel.value === value) {
        state.charSel = null;
        state.caCorrespMode = null;
      } else {
        state.charSel = { key, value };
        state.caCorrespMode = 'char';
        state.selectedActionIds.clear();
        state.selectedEventContainerIdx = null;
        if (!isCaVisible()) { state.caTempShown = true; updateListLayout(); }
      }
      state.selected.clear();            // highlight, not icon selection
      renderCharacteristics();
      renderTimeline(); renderAlarmList();
      if (state.charSel) {
        scrollListToNewestHighlighted();   // R8.7
        $('calist-scroll').scrollTop = 0;  // highlighted events grouped at top
      }
    }
  });
  body.addEventListener('contextmenu', (e) => {
    e.preventDefault(); hideTip();
    const item = e.target.closest('.char-item');
    const head = e.target.closest('.char-head');
    if (item) {
      const key = item.dataset.key, value = item.dataset.value;
      const items = [
        { label: 'Hide Selected', action: () => applyFilter(key, 'hideSelected', value) },
        { label: 'Hide Unselected', action: () => applyFilter(key, 'hideUnselected', value) },
      ];
      if (!isHistory()) items.push('-', { label: 'Acknowledge Alarms', disabled: true });   // R8.9 / D11
      if (key === 'Display') items.push({ label: 'Control Display...', disabled: true }); // R8.10 / D7
      showMenu(items, e.clientX, e.clientY);
    } else if (head) {
      showMenu([{ label: 'Show All', action: () => { delete state.filters[head.dataset.key]; afterFilterChange(); } }], e.clientX, e.clientY);
    }
  });
  body.addEventListener('mousemove', (e) => {
    const item = e.target.closest('.char-item');
    if (item) showTip('<div>' + escapeHtml(item.dataset.value) + ': ' + escapeHtml(item.querySelector('.char-bar') ? countOf(item) : '') + '</div>', e.clientX, e.clientY);
    else hideTip();
  });
  body.addEventListener('mouseleave', hideTip);
}
function countOf(item) {
  const s = (state.charStats[item.dataset.key] || []).find((i) => i.value === item.dataset.value);
  return s ? s.count : '';
}
function applyFilter(key, mode, value) {
  const f = state.filters[key];
  if (mode === 'hideSelected') {
    if (f && f.mode === 'hideSelected') f.values.add(value);
    else state.filters[key] = { mode, values: new Set([value]) };
  } else {
    state.filters[key] = { mode, values: new Set([value]) };
  }
  afterFilterChange();
}
function afterFilterChange() {
  state.bannerClosed = false;
  if (state.charSel) {
    const still = visibleAlarms().some(matchesCharSel);
    if (!still) state.charSel = null;
  }
  renderAll();
}
function clearAllFilters() { state.filters = {}; state.bannerClosed = false; renderAll(); }

/* ---------------------------------------------------------------- toolbar / layout */
function isCaVisible() { return !!state.prefs.controlActionsPinned || state.caTempShown; }

/* Phase 2 layout of the Alarm List / Control Actions region. When Control Actions is hidden the
 * Alarm List layout is exactly the phase 1 layout (no inline flex styles). */
function updateListLayout() {
  const alVis = !!state.prefs.alarmListPinned;
  const caVis = isCaVisible();
  $('alarmlist-pane').hidden = !alVis;
  $('alarmlist-tab').hidden = alVis;
  $('calist-pane').hidden = !caVis;
  $('calist-tab').hidden = caVis;
  $('list-split').hidden = !(alVis && caVis);
  const anyList = alVis || caVis;
  $('lists').style.display = anyList ? '' : 'none';
  $('hsplit').style.display = anyList ? '' : 'none';
  if (alVis && caVis) {
    const ratio = Math.max(0.2, Math.min(0.8, state.prefs.caListRatio ?? 0.48));
    $('alarmlist-pane').style.flex = (1 - ratio) + ' 1 0';
    $('calist-pane').style.flex = ratio + ' 1 0';
  } else {
    $('alarmlist-pane').style.flex = '';
    $('calist-pane').style.flex = '';
  }
}

function applyPrefsToLayout() {
  const p = state.prefs;
  document.body.classList.toggle('theme-dark', p.theme === 'dark');
  document.body.classList.toggle('theme-light', p.theme !== 'dark');
  $('char-pane').style.width = p.charWidth + 'px';
  $('lists').style.flexBasis = p.listsHeight + 'px';
  setPinned('char', p.charPinned);
  setPinned('alarmlist', p.alarmListPinned);
  setPinned('calist', !!p.controlActionsPinned);
  const iv = INTERVALS.find(([l]) => l === p.interval);
  state.intervalMs = iv ? iv[1] : 60e3;
  state.expanded = { ...(p.expanded || {}) };
}
function setPinned(which, pinned) {
  if (which === 'char') {
    state.prefs.charPinned = pinned;
    $('char-pane').hidden = !pinned; $('vsplit').hidden = !pinned; $('char-tab').hidden = pinned;
  } else if (which === 'calist') {
    state.prefs.controlActionsPinned = pinned;
    state.caTempShown = false;
    updateListLayout();
  } else {
    state.prefs.alarmListPinned = pinned;
    updateListLayout();
  }
}

function setupToolbar() {
  $('btn-now').addEventListener('click', () => {
    if (!isHistory()) state.followNow = true;
    state.endTime = nowMs();
    state.prefs.endTime = null;
    savePrefs();
    renderTimeline();
  });
  $('btn-alarmhelp').addEventListener('click', () => { if (state.selected.size === 1) openAlarmHelp(alarmById([...state.selected][0])); });
  $('btn-removefilter').addEventListener('click', clearAllFilters);
  $('banner-clear').addEventListener('click', clearAllFilters);
  $('banner-close').addEventListener('click', () => { state.bannerClosed = true; renderBanner(); });
  $('banner-return').addEventListener('click', () => setViewMode('live'));
  $('btn-acthist').addEventListener('click', () => setViewMode(isHistory() ? 'live' : 'history'));
  $('btn-theme').addEventListener('click', () => {
    const dark = document.body.classList.toggle('theme-dark');
    document.body.classList.toggle('theme-light', !dark);
    savePrefs();
  });
  $('btn-resetprefs').addEventListener('click', () => {
    try { localStorage.removeItem(PREFS_KEY); } catch (e) {}
    state.prefs = { ...DEFAULT_PREFS, colWidths: {}, caColWidths: {}, expanded: { Unit: true } };
    state.caTempShown = false;
    state._restoredEndTime = true;
    applyPrefsToLayout();
    if (!isHistory()) state.followNow = true;
    state.endTime = nowMs();
    renderIntervals();
    renderAlarmListHead();
    renderControlActionsHead();
    renderAll();
    savePrefs();
  });
  $('btn-settings').addEventListener('click', openSettingsDialog);
  $('sb-server').addEventListener('click', openEcDialog);
  $('char-pin').addEventListener('click', () => { setPinned('char', false); savePrefs(); renderAll({ stats: false }); });
  $('char-tab').addEventListener('click', () => { setPinned('char', true); savePrefs(); renderAll({ stats: false }); });
  $('alarmlist-pin').addEventListener('click', () => { setPinned('alarmlist', false); savePrefs(); renderAll({ stats: false }); });
  $('alarmlist-tab').addEventListener('click', () => { setPinned('alarmlist', true); savePrefs(); renderAll({ stats: false }); });
  $('calist-pin').addEventListener('click', () => { setPinned('calist', false); savePrefs(); renderAll({ stats: false }); });
  $('calist-tab').addEventListener('click', () => { setPinned('calist', true); savePrefs(); renderAll({ stats: false }); });
  $('btn-open').addEventListener('click', () => $('file-input').click());
  $('file-input').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const res = await source.loadFromFile(f);
      applyAlarms(res.alarms);
      applyHistory(res.historyEvents);
      applyOperatorActions(res.operatorActions);
      hideMessage(); renderAll();
    }
    catch (err) { showMessage('Could not read the Excel file', String(err.message || err)); }
  });

  // splitters (R5.2)
  $('vsplit').addEventListener('mousedown', (e) => {
    e.preventDefault();
    const x0 = e.clientX, w0 = $('char-pane').offsetWidth;
    const move = (ev) => { const w = Math.max(120, Math.min(600, w0 + ev.clientX - x0)); $('char-pane').style.width = w + 'px'; state.prefs.charWidth = w; renderTimeline(); renderCharacteristics(); };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); savePrefs(); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  });
  $('hsplit').addEventListener('mousedown', (e) => {
    e.preventDefault();
    const y0 = e.clientY, h0 = $('lists').offsetHeight;
    const move = (ev) => { const h = Math.max(60, Math.min(window.innerHeight - 250, h0 - (ev.clientY - y0))); $('lists').style.flexBasis = h + 'px'; state.prefs.listsHeight = h; renderTimeline(); };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); savePrefs(); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  });

  document.addEventListener('mousedown', (e) => { if (!e.target.closest('#ctxmenu')) hideMenu(); });
  $('list-split').addEventListener('mousedown', (e) => {
    e.preventDefault();
    const totalH = $('lists').clientHeight;
    const y0 = e.clientY;
    const caH0 = $('calist-pane').offsetHeight;
    const move = (ev) => {
      if (totalH <= 0) return;
      const caH = Math.max(50, Math.min(totalH - 60, caH0 - (ev.clientY - y0)));
      state.prefs.caListRatio = caH / totalH;
      updateListLayout();
    };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); savePrefs(); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideMenu(); state.selected.clear(); state.charSel = null; updateSelectionStyles(); renderCharacteristics();
      if (state.selectedActionIds.size || state.caCorrespMode) { state.caCorrespMode = null; state.selectedActionIds.clear(); state.selectedEventContainerIdx = null; renderEventCountIcons(); renderControlActionsList(); }
    }
  });
  window.addEventListener('resize', () => { renderTimeline(); renderCharacteristics(); });
}

function showMessage(title, text, extraHtml) {
  const m = $('message');
  m.innerHTML = '<h3>' + escapeHtml(title) + '</h3><div>' + escapeHtml(text) + '</div>' + (extraHtml || '') + '<button id="msg-close">Close</button>';
  m.hidden = false;
  $('msg-close').onclick = hideMessage;
}
function hideMessage() { $('message').hidden = true; }

/* ---------------------------------------------------------------- sync loop (R15.4: every 5 s) */
function syncTick() {
  state.lastSync = Date.now();
  if (isHistory()) return;   // R4.5: Activation History view is a static view
  renderAll();
}

/* ---------------------------------------------------------------- start */
async function main() {
  await loadConfig();
  reconcileSystemColumns();
  applyPrefsToLayout();
  renderIntervals();
  renderAlarmListHead();
  renderControlActionsHead();
  setupToolbar(); setupTimelineEvents(); setupListEvents(); setupControlActionsEvents(); setupCharEvents(); setupPhase3Dialogs();

  const candidates = location.protocol === 'file:' ? [] : await detectDataSource();
  source = new ExcelAlarmSource({ candidates, pollMs: SYNC_MS });
  if (location.protocol === 'file:') {
    showMessage('Local file mode (file://)',
      'Chrome blocks automatic file loading from file://. Click "Open Excel..." in the top-right toolbar to choose alarm_demo_data.xlsx, or start the app with start.sh (or start.bat) and open http://localhost:8080/.');
  } else {
    try {
      const alarms = await source.getCurrentAlarms();
      applyAlarms(alarms);
      await loadPhase2Data();
    } catch (e) {
      showMessage('No alarm data could be loaded',
        'Start the application with start.sh (or start.bat) and open it through http://localhost, or use "Open Excel..." to choose an Excel demo data file.',
        '<div style="margin-top:6px;color:gray">' + escapeHtml(String(e.message || e)) + '</div>');
    }
  }
  source.subscribe((evt) => {
    if (evt.type === 'snapshot') {
      applyAlarms(evt.alarms);
      if (evt.historyEvents) applyHistory(evt.historyEvents);
      if (evt.operatorActions) applyOperatorActions(evt.operatorActions);
      if (!isHistory()) renderAll();
    }
    else if (evt.type === 'update') {
      // reserved for future OPC UA push: merge upserts / removals into the snapshot
      const map = new Map(state.rawAlarms.map((a) => [a.alarmId, a]));
      for (const id of evt.removed || []) map.delete(id);
      for (const a of evt.upserts || []) map.set(a.alarmId, a);
      applyAlarms([...map.values()]); if (!isHistory()) renderAll();
    }
  });
  renderAll();
  setInterval(syncTick, SYNC_MS);
  setInterval(() => { $('sb-clock').textContent = fmtDateTime(clockMs()); }, 1000);

  // debug/testing hook
  window.__am = { state, renderAll, setViewMode, openSettingsDialog, openEcDialog, source: () => source };
}

/* ---------------------------------------------------------------- Phase 3: Application Settings & Event Chronicle dialogs */
let settingsDraft = null;
let iconPickerPriority = null;
let iconPickerSelected = 'default';

function getEditableSysSettings() {
  const ov = readSysOverlay();
  if (ov && ov.settings && ov.baseConfigHash === state.configFileHash) {
    return sanitizeSysSettings(ov.settings, state.fileConfig || DEFAULT_SYS_SETTINGS);
  }
  return sanitizeSysSettings(state.config, DEFAULT_SYS_SETTINGS);
}

function renderSettingsPriorityRows() {
  const tbody = $('set-priority-rows');
  const labels = {
    Critical: 'CRITICAL (667–1000)',
    Warning: 'WARNING (334–666)',
    Advisory: 'ADVISORY (1–333)',
  };
  tbody.innerHTML = PRIORITIES.map((p) => {
    const id = getPriorityIconId(p, settingsDraft.priorityIcons);
    return '<tr data-priority="' + p + '">' +
      '<td>' + labels[p] + '</td>' +
      '<td>' + renderAlarmIconHtml(p, 'activeUnack', { iconsObj: settingsDraft.priorityIcons }) + '</td>' +
      '<td>' + renderAlarmIconHtml(p, 'activeAck', { iconsObj: settingsDraft.priorityIcons }) + '</td>' +
      '<td>' + renderAlarmIconHtml(p, 'inactiveUnack', { iconsObj: settingsDraft.priorityIcons }) + '</td>' +
      '<td>' +
        '<button type="button" class="dlg-btn" data-pick="' + p + '">Change Icon...</button>' +
        (id !== 'default' ? ' <button type="button" class="dlg-btn" data-reset-icon="' + p + '" title="Reset to default icon">Default</button>' : '') +
      '</td>' +
    '</tr>';
  }).join('');
  tbody.querySelectorAll('tr').forEach((tr) => {
    tr.addEventListener('click', (e) => {
      if (e.target.closest('[data-reset-icon]')) return;
      openIconPicker(tr.dataset.priority);
    });
  });
  tbody.querySelectorAll('[data-reset-icon]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      settingsDraft.priorityIcons[btn.dataset.resetIcon] = 'default';
      renderSettingsPriorityRows();
    });
  });
}

function renderSettingsColumnsGrid() {
  const grid = $('set-columns-grid');
  const sel = new Set(settingsDraft.alarmListColumns);
  grid.innerHTML = COLUMNS.map((c) =>
    '<label class="set-check"><input type="checkbox" data-col="' + c.key + '"' + (sel.has(c.key) ? ' checked' : '') + '><span>' + c.label + '</span></label>'
  ).join('');
  $('set-columns-warn').hidden = true;
  grid.querySelectorAll('input[data-col]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const checked = [...grid.querySelectorAll('input[data-col]:checked')].map((i) => i.dataset.col);
      if (checked.length === 0) {
        cb.checked = true;
        $('set-columns-warn').hidden = false;
        return;
      }
      $('set-columns-warn').hidden = true;
      settingsDraft.alarmListColumns = checked;
    });
  });
}

function renderSettingsCharsList() {
  const list = $('set-chars-list');
  const sel = new Set(settingsDraft.characteristics);
  list.innerHTML = CHARS.map((c) =>
    '<div>' +
      '<label class="set-check"><input type="checkbox" data-char="' + c.key + '"' + (sel.has(c.key) ? ' checked' : '') + '><span><strong>' + (c.key === 'Display' ? 'Displays' : c.label) + '</strong></span></label>' +
      '<div class="set-char-desc">' + (CHAR_DESCRIPTIONS[c.key] || '') + '</div>' +
    '</div>'
  ).join('');
  list.querySelectorAll('input[data-char]').forEach((cb) => {
    cb.addEventListener('change', () => {
      settingsDraft.characteristics = [...list.querySelectorAll('input[data-char]:checked')].map((i) => i.dataset.char);
    });
  });
}

function updateSettingsSourceNote() {
  const isFile = location.protocol === 'file:';
  $('settings-restore').textContent = isFile ? 'Restore Built-in Defaults' : 'Restore from Config File';
  const ov = readSysOverlay();
  const hasOverlay = !!(ov && ov.settings && ov.baseConfigHash === state.configFileHash);
  let note = '';
  if (isFile) {
    note = hasOverlay ? 'Browser overlay over built-in defaults (file://)' : 'Built-in defaults (file://)';
  } else if (hasOverlay) {
    note = 'Browser overlay active (reload applies changes)';
  } else {
    note = 'Source: config/system-settings.json';
  }
  $('settings-source-note').textContent = note;
}

function switchSettingsTab(tabName) {
  document.querySelectorAll('#settings-modal .modal-tab').forEach((t) => {
    const active = t.dataset.tab === tabName;
    t.classList.toggle('active', active);
    t.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  $('tab-alarms').hidden = tabName !== 'alarms';
  $('tab-characteristics').hidden = tabName !== 'characteristics';
}

function openSettingsDialog() {
  settingsDraft = getEditableSysSettings();
  $('set-allow-ack').checked = !!settingsDraft.allowAcknowledge;
  $('set-blink').checked = !!settingsDraft.blinkUnacknowledged;
  renderSettingsPriorityRows();
  renderSettingsColumnsGrid();
  renderSettingsCharsList();
  updateSettingsSourceNote();
  switchSettingsTab('alarms');
  $('settings-modal').hidden = false;
}

function closeSettingsDialog() {
  $('settings-modal').hidden = true;
}

function showReloadNotice(msg) {
  $('reload-notice-text').textContent = msg;
  $('reload-notice').hidden = false;
}

function renderPickerPreview() {
  const fakeIcons = { ...settingsDraft.priorityIcons, [iconPickerPriority]: iconPickerSelected };
  $('picker-preview').innerHTML =
    '<div class="picker-preview-item">' + renderAlarmIconHtml(iconPickerPriority, 'activeUnack', { iconsObj: fakeIcons }) + '<span>Act UnAck</span></div>' +
    '<div class="picker-preview-item">' + renderAlarmIconHtml(iconPickerPriority, 'activeAck', { iconsObj: fakeIcons }) + '<span>Act Ack</span></div>' +
    '<div class="picker-preview-item">' + renderAlarmIconHtml(iconPickerPriority, 'inactiveUnack', { iconsObj: fakeIcons }) + '<span>Inact UnAck</span></div>';
}

function openIconPicker(priority) {
  iconPickerPriority = priority;
  iconPickerSelected = getPriorityIconId(priority, settingsDraft.priorityIcons);
  $('icon-picker-title').textContent = 'Alarm Priority Icon Selection — ' + priority.toUpperCase();
  const defBtn = $('picker-default-btn');
  defBtn.innerHTML = '<img src="' + ICON_DIR + ICON_FILE[priority].activeUnack + '" alt="" width="20" height="20"><span>Default (R7.5)</span>';
  defBtn.classList.toggle('selected', iconPickerSelected === 'default');
  const grid = $('picker-grid');
  grid.innerHTML = OOB_ICON_IDS.map((id) =>
    '<button type="button" class="picker-cell' + (iconPickerSelected === id ? ' selected' : '') + '" data-icon="' + id + '" title="' + id + '"><img src="' + ICON_DIR + 'oob/' + id + '.png" alt=""></button>'
  ).join('');
  grid.querySelectorAll('.picker-cell').forEach((cell) => {
    cell.addEventListener('click', () => {
      iconPickerSelected = cell.dataset.icon;
      defBtn.classList.remove('selected');
      grid.querySelectorAll('.picker-cell').forEach((c) => c.classList.toggle('selected', c === cell));
      renderPickerPreview();
    });
  });
  renderPickerPreview();
  $('icon-picker-modal').hidden = false;
}

function closeIconPicker() {
  $('icon-picker-modal').hidden = true;
}

function openEcDialog() {
  const sel = $('ec-node-select');
  sel.innerHTML = EC_NODES.map((n) => '<option value="' + escapeHtml(n) + '">' + escapeHtml(n) + '</option>').join('');
  sel.value = state.prefs.eventChronicleNode || EC_NODES[0];
  $('ec-save-default').checked = true;
  $('ec-modal').hidden = false;
}

function closeEcDialog() {
  $('ec-modal').hidden = true;
}

function setupPhase3Dialogs() {
  document.querySelectorAll('#settings-modal .modal-tab').forEach((t) => {
    t.addEventListener('click', () => switchSettingsTab(t.dataset.tab));
  });
  $('settings-close').addEventListener('click', closeSettingsDialog);
  $('settings-cancel').addEventListener('click', closeSettingsDialog);
  $('settings-modal').addEventListener('mousedown', (e) => { if (e.target === $('settings-modal')) closeSettingsDialog(); });

  $('settings-ok').addEventListener('click', () => {
    settingsDraft.allowAcknowledge = $('set-allow-ack').checked;
    settingsDraft.blinkUnacknowledged = $('set-blink').checked;
    const clean = sanitizeSysSettings(settingsDraft, state.fileConfig || DEFAULT_SYS_SETTINGS);
    try {
      localStorage.setItem(SYS_OVERLAY_KEY, JSON.stringify({
        baseConfigHash: state.configFileHash,
        settings: clean,
        savedAt: new Date().toISOString(),
      }));
    } catch (e) { /* ignore */ }
    closeSettingsDialog();
    showReloadNotice('Application Settings saved. Reload the application for the changes to take effect.');
  });

  $('settings-restore').addEventListener('click', () => {
    try { localStorage.removeItem(SYS_OVERLAY_KEY); } catch (e) {}
    settingsDraft = sanitizeSysSettings(state.fileConfig || DEFAULT_SYS_SETTINGS, DEFAULT_SYS_SETTINGS);
    $('set-allow-ack').checked = !!settingsDraft.allowAcknowledge;
    $('set-blink').checked = !!settingsDraft.blinkUnacknowledged;
    renderSettingsPriorityRows();
    renderSettingsColumnsGrid();
    renderSettingsCharsList();
    updateSettingsSourceNote();
    showReloadNotice(location.protocol === 'file:'
      ? 'Restored built-in defaults. Reload the application for the changes to take effect.'
      : 'Restored settings from config/system-settings.json. Reload the application for the changes to take effect.');
  });

  $('picker-default-btn').addEventListener('click', () => {
    iconPickerSelected = 'default';
    $('picker-default-btn').classList.add('selected');
    $('picker-grid').querySelectorAll('.picker-cell').forEach((c) => c.classList.remove('selected'));
    renderPickerPreview();
  });
  $('icon-picker-close').addEventListener('click', closeIconPicker);
  $('icon-picker-cancel').addEventListener('click', closeIconPicker);
  $('icon-picker-modal').addEventListener('mousedown', (e) => { if (e.target === $('icon-picker-modal')) closeIconPicker(); });
  $('icon-picker-ok').addEventListener('click', () => {
    if (iconPickerPriority) {
      settingsDraft.priorityIcons[iconPickerPriority] = iconPickerSelected;
      renderSettingsPriorityRows();
    }
    closeIconPicker();
  });

  $('ec-close').addEventListener('click', closeEcDialog);
  $('ec-cancel').addEventListener('click', closeEcDialog);
  $('ec-modal').addEventListener('mousedown', (e) => { if (e.target === $('ec-modal')) closeEcDialog(); });
  $('ec-ok').addEventListener('click', () => {
    state.prefs.eventChronicleNode = $('ec-node-select').value || EC_NODES[0];
    if ($('ec-save-default').checked) savePrefs();
    renderStatusBar(visibleAlarms());
    closeEcDialog();
  });

  $('reload-now-btn').addEventListener('click', () => location.reload());
  $('reload-later-btn').addEventListener('click', () => { $('reload-notice').hidden = true; });
}

main();
})();
