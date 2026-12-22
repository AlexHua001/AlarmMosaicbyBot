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

export const ALARM_FIELDS = [
  'AlarmId', 'EventId', 'SourceName', 'ModuleParameter', 'Description', 'Message', 'AlarmType',
  'Severity', 'ActiveTime', 'Time', 'Transition', 'Active', 'Acked', 'AckTime', 'Shelved', 'Suppressed',
  'OutOfService', 'AutoAcknowledged', 'PlantArea', 'Unit', 'Classification', 'Display', 'HasAlarmHelp',
  'ChangeFromNormal', 'Quality', 'OperatorAreas'
];

export const OPERATOR_ACTION_FIELDS = [
  'EventId', 'Time', 'EventType', 'Area', 'Node', 'Unit', 'Module',
  'ModuleDescription', 'Parameter', 'User', 'Change'
];

export function priorityFromSeverity(sev) {
  // R7.10: 667-1000 Critical, 334-666 Warning, 1-333 Advisory
  if (sev >= 667) return 'Critical';
  if (sev >= 334) return 'Warning';
  return 'Advisory';
}

export function parseBool(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (v == null) return false;
  const s = String(v).trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'YES' || s === 'Y';
}

/* Accepts ISO-8601 strings (with or without zone), epoch ms, Date objects and Excel serial numbers. */
export function parseTime(v) {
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

export function normalizeAlarm(raw, index) {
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

export function normalizeOperatorAction(raw, index) {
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
export function isLiveVisible(a) {
  if (a.activeTime == null) return false;
  if (a.shelved || a.suppressed || a.outOfService) return false;
  if (!a.active && a.acked) return false;
  return true;
}

/* R4.6: Activation History view draws only activation events:
 * Transition = Active (including auto-acknowledged activations where AutoAcknowledged=TRUE and Acked=TRUE).
 * Shelved/suppressed/OOS filtering is controlled by opts.hideShelvedSuppressedOos (default true). */
export function isHistoryActivation(a, opts = {}) {
  if (a.activeTime == null) return false;
  if (a.transition.toLowerCase() !== 'active') return false;
  if (opts.hideShelvedSuppressedOos !== false && (a.shelved || a.suppressed || a.outOfService)) return false;
  return true;
}

/* R11.3 / R11.4: Control Actions list shows only eligible operator DOWNLOAD and CHANGE events,
 * excluding alarm acknowledgements. */
export function isEligibleOperatorAction(op) {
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

export class ExcelAlarmSource {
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
export class OpcUaPushAlarmSource {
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
