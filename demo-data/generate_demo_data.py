#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generate the Alarm Mosaic demo Excel data.

Output : /workspace/alarmmosaic/demo-data/alarm_demo_data.xlsx
         sheets: LiveAlarms, HistoryAlarms, OperatorActions
Usage  : python3 generate_demo_data.py [--out PATH] [--stats PATH]
Deterministic (fixed random seed), so re-running gives the same file.
"""
import argparse
import json
import os
import random
from datetime import datetime, timedelta, timezone

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

HERE = os.path.dirname(os.path.abspath(__file__))
REF = datetime(2026, 12, 21, 4, 0, 0, tzinfo=timezone.utc)  # demo reference time = "now"
SEED = 20261221
OLDER_DAYS = 3  # extra history before the main span, for history scrolling

ALARM_COLS = [
    "AlarmId", "EventId", "SourceName", "ModuleParameter", "Description", "Message",
    "AlarmType", "Severity", "ActiveTime", "Time", "Transition", "Active", "Acked",
    "AckTime", "Shelved", "Suppressed", "OutOfService", "AutoAcknowledged", "PlantArea",
    "Unit", "Classification", "Display", "HasAlarmHelp", "ChangeFromNormal", "Quality",
    "OperatorAreas",
]
ACTION_COLS = ["EventId", "Time", "EventType", "Area", "Node", "Unit", "Module",
               "ModuleDescription", "Parameter", "User", "Change"]

rng = random.Random(SEED)


def T(minutes_before, extra_seconds=0.0):
    """Time = REF - minutes_before minutes + extra_seconds."""
    return REF - timedelta(minutes=minutes_before) + timedelta(seconds=extra_seconds)


def iso(dt):
    if dt is None:
        return None
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def rt(base, lo, hi):
    """base + random seconds in [lo, hi], millisecond precision."""
    return base + timedelta(milliseconds=int(rng.uniform(lo, hi) * 1000))


# ---------------------------------------------------------------- plant model
# unit -> (PlantArea, Display)
UNITS = {
    "HTR-4410": ("HEATER_AREA", "HTR4410_OVERVIEW"),
    "BOILER-1": ("HEATER_AREA", "BOILER1_OVERVIEW"),
    "RX-2100": ("REACTION_AREA", "RX2100_REACTOR"),
    "RX-2200": ("REACTION_AREA", "RX2200_REACTOR"),
    "DIST-3100": ("SEPARATION_AREA", "DIST3100_COLUMN"),
    "DIST-3200": ("SEPARATION_AREA", "DIST3200_COLUMN"),
    "TK-1100": ("TANK_FARM", "TK1100_TANKFARM"),
    "LOAD-1200": ("TANK_FARM", "LOAD1200_LOADING"),
    "UTIL-AIR": ("UTILITIES", "UTIL_AIR_N2"),
    "UTIL-CW": ("UTILITIES", "UTIL_COOLING_WATER"),
    "WW-5100": ("WASTEWATER", "WW5100_TREATMENT"),
}
AREA_UNITS = {}
for u, (a, _) in UNITS.items():
    AREA_UNITS.setdefault(a, []).append(u)

# (prefix, kind, description)
KINDS = [
    ("TI", "T", "{u} Temperature"),
    ("TIC", "T", "{u} Temperature Control"),
    ("PI", "P", "{u} Pressure"),
    ("PIC", "P", "{u} Pressure Control"),
    ("FI", "F", "{u} Flow"),
    ("FIC", "F", "{u} Flow Control"),
    ("LI", "L", "{u} Level"),
    ("LIC", "L", "{u} Level Control"),
    ("AI", "A", "{u} Analyzer"),
    ("PDI", "D", "{u} Differential Pressure"),
    ("SI", "S", "{u} Speed"),
    ("VI", "V", "{u} Vibration"),
]
KIND_UNITS = {
    "T": list(UNITS), "P": list(UNITS), "F": list(UNITS), "L": list(UNITS),
    "A": ["RX-2100", "RX-2200", "DIST-3100", "WW-5100", "BOILER-1"],
    "D": ["DIST-3100", "DIST-3200", "BOILER-1", "UTIL-AIR"],
    "S": ["RX-2100", "RX-2200", "UTIL-CW"],
    "V": ["RX-2100", "RX-2200", "UTIL-CW", "UTIL-AIR"],
}
VALVE_UNITS = list(UNITS)
PUMP_UNITS = ["TK-1100", "LOAD-1200", "UTIL-CW", "WW-5100", "DIST-3100", "BOILER-1"]

ANALOG_ALARMS = {
    # type: (param, message, cfn fmt, weight)
    "HI HI": ("HI_HI_ALM", "High High Alarm", "{v} {eu} above HH limit", 2),
    "HI": ("HI_ALM", "High Alarm", "{v} {eu} above H limit", 5),
    "LO": ("LO_ALM", "Low Alarm", "{v} {eu} below L limit", 5),
    "LO LO": ("LO_LO_ALM", "Low Low Alarm", "{v} {eu} below LL limit", 2),
    "DEV HI": ("DV_HI_ALM", "High Deviation Alarm", "{v} {eu} deviation from SP", 1),
    "DEV LO": ("DV_LO_ALM", "Low Deviation Alarm", "{v} {eu} deviation from SP", 1),
}
EU = {"T": "degC", "P": "barg", "F": "m3/h", "L": "%", "A": "pH", "D": "kPa",
      "S": "rpm", "V": "mm/s"}


def dev_value(kind):
    if kind == "T":
        return f"{rng.uniform(1.5, 25):.1f}"
    if kind == "L":
        return f"{rng.uniform(2, 30):.1f}"
    if kind == "A":
        return f"{rng.uniform(0.2, 1.5):.2f}"
    return f"{rng.uniform(0.3, 12):.2f}"


class TagFactory:
    def __init__(self):
        self.modules = []  # dicts
        self.n = 0

    def add(self, module, unit, desc, kind, source=None):
        area, disp = UNITS[unit]
        m = dict(module=module, unit=unit, desc=desc, kind=kind,
                 source=source or module, area=area, display=disp)
        self.modules.append(m)
        return m

    def build(self):
        num = 1000
        for prefix, kind, desc in KINDS:
            for unit in KIND_UNITS[kind]:
                for _ in range(rng.randint(2, 4) + (2 if unit in ("HTR-4410", "BOILER-1") else 0)):
                    num += rng.randint(3, 17)
                    suffix = rng.choice(["", "A", "B"])
                    self.add(f"{prefix}-{num}{suffix}", unit, desc.format(u=unit), kind)
        for unit in VALVE_UNITS:
            for _ in range(4 if unit in ("HTR-4410", "BOILER-1") else 2):
                num += rng.randint(3, 17)
                self.add(f"XV-{num}", unit, f"{unit} On/Off Valve", "XV")
        for unit in PUMP_UNITS:
            num += rng.randint(3, 17)
            self.add(f"P-{num}A", unit, f"{unit} Pump A", "PUMP")
            self.add(f"M-{num}", unit, f"{unit} Agitator Motor", "MOTOR")
        for unit in ["RX-2100", "RX-2200", "DIST-3100", "HTR-4410"]:
            for _rep in range(2):
                num += rng.randint(3, 17)
                mod = f"ILK-{num}"
                self.add(mod, unit, f"{unit} Safety Interlock Logic", "SIS", source="SIS Logic")
        for unit in ["HTR-4410", "BOILER-1", "UTIL-AIR"]:
            num += rng.randint(3, 17)
            self.add(f"CIOC-{num}", unit, f"{unit} Remote I/O Node", "HW", source="Hardware")
        return self.modules


MODULES = TagFactory().build()
BY_KIND = {}
for m in MODULES:
    BY_KIND.setdefault(m["kind"], []).append(m)


def classification(m, atype):
    if m["kind"] == "SIS":
        return "Safety"
    if m["unit"] == "WW-5100" or m["kind"] == "A":
        return "Environmental" if rng.random() < 0.8 else "Process"
    if m["kind"] == "HW":
        return "System"
    if m["kind"] in ("PUMP", "MOTOR", "XV") or atype in ("DISC", "CMD DO", "COMM"):
        return "Equipment" if rng.random() < 0.7 else "Process"
    return rng.choices(["Process", "Safety", "Environmental"], [85, 8, 7])[0]


def severity_for(m, atype):
    if m["kind"] == "SIS":
        return rng.randint(850, 1000)
    if atype in ("HI HI", "LO LO"):
        return rng.choice([rng.randint(667, 950), rng.randint(667, 800), rng.randint(560, 666)])
    if atype in ("HI", "LO"):
        return rng.choice([rng.randint(334, 666), rng.randint(400, 600), rng.randint(200, 333)])
    if atype in ("DEV HI", "DEV LO"):
        return rng.randint(250, 560)
    if atype == "BAD PV":
        return rng.randint(334, 700)
    if atype in ("TRIP",):
        return rng.randint(667, 900)
    if atype in ("DISC", "CMD DO"):
        return rng.randint(300, 666)
    if atype in ("COMM", "FAILED"):
        return rng.randint(600, 900)
    return rng.randint(100, 600)


def alarm_def(m, atype=None):
    """Pick an alarm type for module m and return definition fields."""
    k = m["kind"]
    if k == "XV":
        atype = atype or rng.choice(["DISC", "CMD DO"])
        if atype == "DISC":
            param, msg = "DISC_ALM", "Discrete Alarm"
        else:
            param, msg = "CMD_DO_ALM", "Command Disagree Alarm"
        cfn = rng.choice(["OPEN", "CLOSED", "TRAVEL"])
    elif k in ("PUMP", "MOTOR"):
        atype = atype or rng.choice(["TRIP", "DISC", "CMD DO"])
        param = {"TRIP": "TRIP_ALM", "DISC": "RUN_ALM", "CMD DO": "CMD_DO_ALM"}[atype]
        msg = {"TRIP": "Trip Alarm", "DISC": "Stopped Alarm", "CMD DO": "Command Disagree Alarm"}[atype]
        cfn = {"TRIP": "TRIPPED", "DISC": "STOPPED", "CMD DO": "STOPPED"}[atype]
    elif k == "SIS":
        atype = atype or rng.choice(["DISC", "TRIP"])
        param, msg = ("ILK_ALM", "Interlock Trip Alarm")
        cfn = "TRIPPED"
    elif k == "HW":
        atype = atype or rng.choice(["COMM", "FAILED"])
        param = "COMM_ALM" if atype == "COMM" else "FAILED_ALM"
        msg = "Communication Failure" if atype == "COMM" else "Device Failure"
        cfn = "BAD"
    else:
        if atype is None:
            choices = list(ANALOG_ALARMS) + ["BAD PV"]
            weights = [ANALOG_ALARMS[c][3] for c in ANALOG_ALARMS] + [1]
            if k not in ("T", "P", "F", "L"):
                choices, weights = choices[:-2] + ["BAD PV"], weights[:-2] + [1]
            atype = rng.choices(choices, weights)[0]
        if atype == "BAD PV":
            param, msg, cfn = "BAD_PV_ALM", "Bad PV Alarm", "BAD"
        else:
            param, msg, fmt, _ = ANALOG_ALARMS[atype]
            cfn = fmt.format(v=dev_value(k), eu=EU[k])
    d = dict(
        SourceName=m["source"], ModuleParameter=f"{m['module']}/{param}",
        Description=m["desc"], Message=msg, AlarmType=atype,
        Severity=severity_for(m, atype), PlantArea=m["area"], Unit=m["unit"],
        Classification=classification(m, atype), Display=m["display"],
        ChangeFromNormal=cfn, module=m["module"],
    )
    return d


# ---------------------------------------------------------------- alarm model
alarms = []  # each: dict(def..., events=[...], flags...)
used_keys = set()  # ModuleParameters currently used by a live alarm
intervals = {}  # ModuleParameter -> list of (start, end or None) of all occurrences


def new_alarm(d, active_time, scenario, shelved=False, suppressed=False, oos=False,
              auto=False, live=True, quality=None):
    a = dict(d)
    a.update(active_time=active_time, scenario=scenario, shelved=shelved,
             suppressed=suppressed, oos=oos, auto=auto, live=live,
             quality=quality or ("Bad" if d["AlarmType"] == "BAD PV" else "Good"),
             events=[])
    alarms.append(a)
    intervals.setdefault(d["ModuleParameter"], []).append([active_time, None])
    return a


def pick_module(kinds=None, unit=None, area=None):
    pool = MODULES if kinds is None else [m for k in kinds for m in BY_KIND.get(k, [])]
    if unit:
        pool = [m for m in pool if m["unit"] == unit]
    if area:
        pool = [m for m in pool if m["area"] == area]
    return rng.choice(pool)


def unique_def(kinds=None, unit=None, area=None, atype=None):
    for _ in range(500):
        m = pick_module(kinds, unit, area)
        d = alarm_def(m, atype)
        key = d["ModuleParameter"]
        if key not in used_keys and key not in intervals:
            used_keys.add(key)
            return d
    raise RuntimeError("ran out of unique alarm definitions")


def free_closed_def(t_start, kinds=None, unit=None, area=None, atype=None, tries=3000):
    """Definition for a closed occurrence starting at t_start: its ModuleParameter must not be
    used by a live alarm and must not overlap any other occurrence."""
    fallback = None
    for _ in range(tries):
        d = alarm_def(pick_module(kinds, unit, area), atype)
        key = d["ModuleParameter"]
        if key in used_keys:
            continue
        ivs = intervals.get(key, [])
        if any(e is None or e >= t_start for _, e in ivs):
            fallback = fallback or d
            continue
        return d
    return fallback or alarm_def(pick_module(kinds, unit, area), atype)


def close_interval(a):
    key = a["ModuleParameter"]
    end = max(e[1] for e in a["events"])
    for iv in intervals.get(key, []):
        if iv[0] == a["active_time"] and iv[1] is None:
            iv[1] = end
            return


# --- 1. flood: fuel gas header trip to fired heater HTR-4410, 40..37 min before REF
FLOOD_START = T(40)
flood_specs = (
    [("HTR-4410", ["P"], "LO LO")] * 3 + [("HTR-4410", ["P"], "LO")] * 3 +
    [("HTR-4410", ["F"], "LO LO")] * 4 + [("HTR-4410", ["F"], "LO")] * 4 +
    [("HTR-4410", ["T"], "LO")] * 8 + [("HTR-4410", ["T"], "LO LO")] * 3 +
    [("HTR-4410", ["T"], "DEV LO")] * 3 +
    [("HTR-4410", ["XV"], "DISC")] * 4 + [("HTR-4410", ["SIS"], "TRIP")] * 2 +
    [("BOILER-1", ["P"], "LO")] * 3 + [("BOILER-1", ["F"], "LO")] * 3 +
    [("BOILER-1", ["T"], "LO")] * 3 + [("BOILER-1", ["L"], "HI")] * 2 +
    [("RX-2100", ["T"], "LO")] * 3 + [("RX-2100", ["T"], "DEV LO")] * 2 +
    [("DIST-3100", ["T"], "LO")] * 3 + [("DIST-3100", ["P"], "LO")] * 2 +
    [("HTR-4410", ["T"], "BAD PV")] * 1
)
flood_offsets = sorted(rng.uniform(0, 180) for _ in flood_specs)  # within 3 minutes
flood_offsets[0] = 0.4
for i, ((unit, kinds, atype), off) in enumerate(zip(flood_specs, flood_offsets)):
    d = unique_def(kinds=kinds, unit=unit, atype=atype)
    t = FLOOD_START + timedelta(milliseconds=int(off * 1000))
    r = rng.random()
    if r < 0.55:
        outcome = "active_unacked"
    elif r < 0.85:
        outcome = "active_acked"
    else:
        outcome = "inactive_unacked"
    a = new_alarm(d, t, "flood")
    a["outcome"] = outcome

# --- 2. overflow clusters: dense minutes (container interval 1 min by default)
OVERFLOW_MINUTES = [25, 95]  # minutes before REF
for om in OVERFLOW_MINUTES:
    base = T(om).replace(second=0, microsecond=0)
    for _ in range(rng.randint(32, 36)):
        d = unique_def()
        t = rt(base, 1, 58.9)
        a = new_alarm(d, t, f"overflow_{om}min")
        a["outcome"] = rng.choices(["active_unacked", "active_acked", "inactive_unacked"],
                                   [45, 35, 20])[0]

# --- 3. background live alarms spread over the last 4 hours (plus a few older)
N_BG = 520
for i in range(N_BG):
    d = unique_def()
    # older alarms slightly more likely to be further back
    mins = rng.uniform(0.2, 238)
    t = T(mins)
    a = new_alarm(d, t, "background")
    a["outcome"] = rng.choices(["active_unacked", "active_acked", "inactive_unacked"],
                               [38, 40, 22])[0]
# a few long-standing alarms older than 4 h, still in the live snapshot
for mins in [252, 268, 301, 335, 390]:
    d = unique_def()
    a = new_alarm(d, T(mins, rng.uniform(0, 50)), "long_standing")
    a["outcome"] = rng.choice(["active_acked", "active_acked", "active_unacked"])

# --- 4. hidden alarms (shelved / suppressed / out of service), D20
hidden_plan = ([("shelved",)] * 8 + [("suppressed",)] * 6 + [("oos",)] * 5 +
               [("shelved", "suppressed")])
for flags in hidden_plan:
    d = unique_def()
    a = new_alarm(d, T(rng.uniform(1, 200)), "hidden",
                  shelved="shelved" in flags, suppressed="suppressed" in flags,
                  oos="oos" in flags)
    a["outcome"] = rng.choices(["active_unacked", "active_acked", "inactive_unacked"],
                               [4, 4, 2])[0]

# --- 5. auto-acknowledged alarms that are still live (active + acked)
for _ in range(14):
    d = unique_def()
    a = new_alarm(d, T(rng.uniform(0.5, 220)), "auto_ack_live", auto=True)
    a["outcome"] = "active_acked_auto"

# --- boundary severities: force exact values on visible background alarms
bg_visible = [a for a in alarms if a["scenario"] == "background"]
rng.shuffle(bg_visible)
for a, sev in zip(bg_visible[:12], [1, 333, 333, 334, 334, 666, 666, 667, 667, 1000, 500, 800]):
    a["Severity"] = sev
    a["boundary"] = sev

# --- empty suggested fields
for a in rng.sample(bg_visible[12:], 60):
    a["Description"] = None
for a in rng.sample(bg_visible[12:], 40):
    a["ChangeFromNormal"] = None
for a in rng.sample(bg_visible[12:], 25):
    a["quality"] = None
# quality uncertain
for a in rng.sample([x for x in bg_visible[12:] if x["quality"] == "Good"], 30):
    a["quality"] = "Uncertain"
# operator areas: own area, sometimes own area + neighbour; some empty
AREA_NEIGHBOUR = {"HEATER_AREA": "UTILITIES", "UTILITIES": "HEATER_AREA",
                  "REACTION_AREA": "SEPARATION_AREA", "SEPARATION_AREA": "REACTION_AREA",
                  "TANK_FARM": "UTILITIES", "WASTEWATER": "UTILITIES"}
for a in alarms:
    r = rng.random()
    if r < 0.06:
        a["opareas"] = None
    elif r < 0.18:
        a["opareas"] = f"{a['PlantArea']};{AREA_NEIGHBOUR[a['PlantArea']]}"
    else:
        a["opareas"] = a["PlantArea"]
for a in alarms:
    a["help"] = rng.random() < 0.6

# ---------------------------------------------------------------- live lifecycle
def build_live_events(a):
    t0 = a["active_time"]
    ev = [("Active", t0)]
    outcome = a["outcome"]
    ack_t = rtn_t = None
    if a["auto"]:
        ack_t = t0  # acknowledged automatically at activation
    age = (REF - t0).total_seconds()
    if outcome == "active_acked":
        ack_t = t0 + timedelta(milliseconds=int(rng.uniform(5, max(6, min(age * 0.8, 1500))) * 1000))
        if ack_t >= REF:
            ack_t = REF - timedelta(seconds=1)
        ev.append(("Acknowledged", ack_t))
    elif outcome == "active_acked_auto":
        pass  # ACT/ACK represented by the Active event itself
    elif outcome == "inactive_unacked":
        rtn_t = t0 + timedelta(milliseconds=int(rng.uniform(20, max(21, min(age * 0.9, 3600))) * 1000))
        if rtn_t >= REF:
            rtn_t = REF - timedelta(seconds=1)
        ev.append(("ReturnToNormal", rtn_t))
    a["events"] = ev
    a["ack_time"] = ack_t
    a["rtn_time"] = rtn_t
    if rtn_t is not None:
        a["state"] = (False, False)
    elif ack_t is not None:
        a["state"] = (True, True)
    else:
        a["state"] = (True, False)


for a in alarms:
    build_live_events(a)

# ---------------------------------------------------------------- closed history alarms
def build_closed(a, end_limit):
    """Full lifecycle that ended (inactive + acked) before end_limit."""
    t0 = a["active_time"]
    dur = (end_limit - t0).total_seconds()
    ev = [("Active", t0)]
    ack_t = None
    if a["auto"]:
        ack_t = t0
        rtn_t = t0 + timedelta(seconds=rng.uniform(30, max(31, min(dur * 0.9, 5400))))
        ev.append(("ReturnToNormal", rtn_t))
    else:
        pattern = rng.choices(["ack_then_rtn", "rtn_then_ack"], [7, 3])[0]
        t1 = t0 + timedelta(seconds=rng.uniform(5, max(6, min(dur * 0.45, 2400))))
        t2 = t1 + timedelta(seconds=rng.uniform(5, max(6, min(dur * 0.45, 3000))))
        if t2 >= end_limit:
            t2 = end_limit - timedelta(seconds=1)
        if pattern == "ack_then_rtn":
            ack_t = t1
            ev += [("Acknowledged", t1), ("ReturnToNormal", t2)]
        else:
            ack_t = t2
            ev += [("ReturnToNormal", t1), ("Acknowledged", t2)]
    a["events"] = ev
    a["ack_time"] = ack_t
    a["state"] = (False, True)


MAIN_START = REF - timedelta(hours=4)
# older multi-day history (for scrolling back), including a second, older flood
OLD_START = REF - timedelta(days=OLDER_DAYS)
old_total_min = (MAIN_START - OLD_START).total_seconds() / 60
for i in range(560):
    t = MAIN_START - timedelta(minutes=rng.uniform(1, old_total_min - 5))
    d = free_closed_def(t)
    a = new_alarm(d, t, "history_older", live=False, auto=rng.random() < 0.06)
    build_closed(a, MAIN_START + timedelta(hours=3))
    close_interval(a)
# second flood ~ 1.5 days before REF: reactor RX-2200 cooling water loss
FLOOD2_START = REF - timedelta(hours=37)
for i in range(45):
    t = FLOOD2_START + timedelta(seconds=rng.uniform(0, 240))
    d = free_closed_def(t, unit=rng.choice(["RX-2200", "UTIL-CW"]))
    a = new_alarm(d, t, "flood2_older", live=False)
    build_closed(a, FLOOD2_START + timedelta(hours=3))
    close_interval(a)

# older history: closed alarms may finish after MAIN_START; fine as long as before REF
for a in alarms:
    if not a["live"]:
        last = max(e[1] for e in a["events"])
        assert last < REF, (a["scenario"], last)


# closed alarms inside the main span
for i in range(330):
    t = T(rng.uniform(3, 240))
    d = free_closed_def(t)
    a = new_alarm(d, t, "history_closed", live=False, auto=rng.random() < 0.06)
    build_closed(a, REF - timedelta(seconds=2))
    close_interval(a)
# closed alarms from the flood (related equipment recovered)
for i in range(12):
    t = FLOOD_START + timedelta(seconds=rng.uniform(0, 180))
    d = free_closed_def(t, unit=rng.choice(["HTR-4410", "BOILER-1"]))
    a = new_alarm(d, t, "flood_closed", live=False)
    build_closed(a, REF - timedelta(seconds=2))
    close_interval(a)

# attributes for history-only alarms
for a in alarms:
    a.setdefault("help", rng.random() < 0.6)
    if "opareas" not in a:
        r = rng.random()
        if r < 0.06:
            a["opareas"] = None
        elif r < 0.18:
            a["opareas"] = f"{a['PlantArea']};{AREA_NEIGHBOUR[a['PlantArea']]}"
        else:
            a["opareas"] = a["PlantArea"]
    if a["quality"] == "Good" and rng.random() < 0.04:
        a["quality"] = "Uncertain"

# ---------------------------------------------------------------- ids
alarms.sort(key=lambda a: (a["active_time"], a["ModuleParameter"]))
for i, a in enumerate(alarms, 1):
    a["AlarmId"] = f"ALM-{i:05d}"

hist_events = []
for a in alarms:
    for tr, t in a["events"]:
        hist_events.append((t, a, tr))
hist_events.sort(key=lambda x: (x[0], x[1]["AlarmId"]))
for i, (t, a, tr) in enumerate(hist_events, 1):
    a.setdefault("evid", {})[(tr, t)] = f"EVT-{i:06d}"


def state_after(a, idx):
    """State (Active, Acked) after event idx in a['events'] (events already in time order)."""
    active, acked = True, bool(a["auto"])
    for j in range(idx + 1):
        tr = a["events"][j][0]
        if tr == "Acknowledged":
            acked = True
        elif tr == "ReturnToNormal":
            active = False
    return active, acked


def alarm_row(a, tr, t, active, acked, event_id):
    return {
        "AlarmId": a["AlarmId"], "EventId": event_id, "SourceName": a["SourceName"],
        "ModuleParameter": a["ModuleParameter"], "Description": a["Description"],
        "Message": a["Message"], "AlarmType": a["AlarmType"], "Severity": a["Severity"],
        "ActiveTime": iso(a["active_time"]), "Time": iso(t), "Transition": tr,
        "Active": active, "Acked": acked,
        "AckTime": iso(a["ack_time"]) if (acked and a["ack_time"] is not None) else None,
        "Shelved": a["shelved"], "Suppressed": a["suppressed"], "OutOfService": a["oos"],
        "AutoAcknowledged": a["auto"], "PlantArea": a["PlantArea"], "Unit": a["Unit"],
        "Classification": a["Classification"], "Display": a["Display"],
        "HasAlarmHelp": a["help"], "ChangeFromNormal": a["ChangeFromNormal"],
        "Quality": a["quality"], "OperatorAreas": a["opareas"],
    }


live_rows = []
for a in alarms:
    if not a["live"]:
        continue
    a["events"].sort(key=lambda e: e[1])
    tr, t = a["events"][-1]
    active, acked = a["state"]
    row = alarm_row(a, tr, t, active, acked, a["evid"][(tr, t)])
    row["_scenario"] = a["scenario"]
    live_rows.append(row)
live_rows.sort(key=lambda r: r["ActiveTime"], reverse=True)  # newest first

hist_rows = []
for t, a, tr in hist_events:
    a["events"].sort(key=lambda e: e[1])
    idx = [e for e in a["events"]].index((tr, t))
    active, acked = state_after(a, idx)
    row = alarm_row(a, tr, t, active, acked, a["evid"][(tr, t)])
    row["_scenario"] = a["scenario"]
    hist_rows.append(row)

# ---------------------------------------------------------------- operator actions
USERS = ["JSMITH", "MWANG", "LCHEN", "RPATEL", "KIMURA", "DBROWN"]
NODES = ["WS-CR01", "WS-CR02", "WS-CR03"]
ctrl_modules = [m for m in MODULES if m["kind"] in ("T", "P", "F", "L", "A", "XV", "PUMP", "MOTOR")]


def change_action():
    m = rng.choice(ctrl_modules)
    k = m["kind"]
    if k in ("XV",):
        param = rng.choice(["MODE", "SP_D", "SP_D"])
        if param == "MODE":
            ch = rng.choice(["AUTO -> MAN", "MAN -> AUTO", "CAS -> AUTO"])
        else:
            a_, b_ = rng.sample(["OPEN", "CLOSED"], 2)
            ch = f"{a_} -> {b_}"
    elif k in ("PUMP", "MOTOR"):
        param = rng.choice(["SP_D", "MODE"])
        if param == "MODE":
            ch = rng.choice(["AUTO -> MAN", "MAN -> AUTO"])
        else:
            a_, b_ = rng.sample(["RUN", "STOP"], 2)
            ch = f"{a_} -> {b_}"
    else:
        param = rng.choice(["SP", "SP", "SP", "MODE", "OUT", "GAIN", "RESET"])
        if param == "MODE":
            ch = rng.choice(["AUTO -> MAN", "MAN -> AUTO", "AUTO -> CAS", "CAS -> AUTO", "IMAN -> MAN"])
        elif param == "SP":
            if k == "T":
                x = rng.randint(40, 380)
                y = x + rng.choice([-10, -5, -2, 2, 5, 10])
                ch = f"{x} -> {y} degC"
            elif k == "L":
                x = rng.randint(20, 80)
                y = max(5, min(95, x + rng.choice([-10, -5, 5, 10])))
                ch = f"{x} -> {y} %"
            elif k == "F":
                x = round(rng.uniform(5, 120), 1)
                y = round(x + rng.choice([-5, -2.5, 2, 2.5, 5]), 1)
                ch = f"{x} -> {y} m3/h"
            elif k == "P":
                x = round(rng.uniform(1, 20), 1)
                y = round(x + rng.choice([-1, -0.5, 0.5, 1]), 1)
                ch = f"{x} -> {y} barg"
            else:
                x = round(rng.uniform(5, 9), 2)
                y = round(x + rng.choice([-0.3, -0.1, 0.1, 0.3]), 2)
                ch = f"{x} -> {y} pH"
        elif param == "OUT":
            x = rng.randint(0, 100)
            y = max(0, min(100, x + rng.choice([-15, -10, -5, 5, 10, 15])))
            ch = f"{x} -> {y} %"
        elif param == "GAIN":
            x = round(rng.uniform(0.2, 3), 2)
            y = round(x + rng.choice([-0.2, -0.1, 0.1, 0.2]), 2)
            ch = f"{x} -> {y}"
        else:
            x = rng.randint(5, 120)
            y = x + rng.choice([-10, -5, 5, 10])
            ch = f"{x} -> {y} s"
    return m, param, ch


def download_action():
    m = rng.choice(ctrl_modules)
    return m, "MCOMMAND", "Download"


actions = []


def add_action(t, etype, m=None, param=None, change=None, user=None, scenario="background"):
    if m is None:
        if etype == "DOWNLOAD":
            m, param, change = download_action()
        else:
            m, param, change = change_action()
    actions.append(dict(Time=t, EventType=etype, Area=m["area"], Node=rng.choice(NODES),
                        Unit=m["unit"], Module=m["module"], ModuleDescription=m["desc"],
                        Parameter=param, User=user or rng.choice(USERS), Change=change,
                        _scenario=scenario))


heater = [m for m in MODULES if m["unit"] == "HTR-4410" and m["kind"] in ("T", "F", "P")]
# operator response to the flood: cluster right after flood start
for i in range(16):
    t = FLOOD_START + timedelta(seconds=rng.uniform(60, 420))
    m = rng.choice(heater)
    if i < 3:
        add_action(t, "DOWNLOAD", scenario="flood_response")
    elif i % 2 == 0:
        add_action(t, "CHANGE", m, "MODE", rng.choice(["AUTO -> MAN", "CAS -> MAN"]), scenario="flood_response")
    else:
        x = rng.randint(20, 80)
        add_action(t, "CHANGE", m, "OUT", f"{x} -> {max(0, min(100, x + rng.choice([-20, -10, 10, 20])))} %",
                   scenario="flood_response")
# shift handover / batch start clusters
for center, n, label in [(T(150), 11, "cluster_150min"), (T(75), 9, "cluster_75min"),
                         (T(12), 10, "cluster_12min")]:
    for _ in range(n):
        add_action(rt(center, 0, 55), rng.choices(["CHANGE", "DOWNLOAD"], [8, 2])[0], scenario=label)
# background actions over main span
for _ in range(150):
    add_action(T(rng.uniform(0.3, 240)), rng.choices(["CHANGE", "DOWNLOAD"], [85, 15])[0])
# older actions for multi-day history
for _ in range(220):
    add_action(MAIN_START - timedelta(minutes=rng.uniform(0, old_total_min)),
               rng.choices(["CHANGE", "DOWNLOAD"], [85, 15])[0], scenario="older")
for _ in range(10):
    add_action(FLOOD2_START + timedelta(seconds=rng.uniform(30, 500)),
               rng.choices(["CHANGE", "DOWNLOAD"], [8, 2])[0], scenario="flood2_response")

for a in rng.sample(actions, 12):
    a["Node"] = None
for a in rng.sample(actions, 15):
    a["ModuleDescription"] = None

actions = [a for a in actions if a["Time"] < REF]
actions.sort(key=lambda a: a["Time"])
for i, a in enumerate(actions, 1):
    a["EventId"] = f"OPA-{i:05d}"
action_rows = [{c: (iso(a[c]) if c == "Time" else a[c]) for c in ACTION_COLS} for a in actions]


# ---------------------------------------------------------------- write workbook
def write_sheet(wb, name, cols, rows):
    ws = wb.create_sheet(name)
    ws.append(cols)
    for r in rows:
        ws.append([r[c] for c in cols])
    for c in ws[1]:
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor="305496")
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    for i, col in enumerate(cols, 1):
        width = max(len(col), *(len(str(r[col])) for r in rows if r[col] is not None)) + 2
        ws.column_dimensions[get_column_letter(i)].width = min(width, 45)
    return ws


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(HERE, "alarm_demo_data.xlsx"))
    ap.add_argument("--dump", default=None, help="optional JSON dump incl. scenario tags")
    args = ap.parse_args()
    wb = Workbook()
    wb.remove(wb.active)
    write_sheet(wb, "LiveAlarms", ALARM_COLS, live_rows)
    write_sheet(wb, "HistoryAlarms", ALARM_COLS, hist_rows)
    write_sheet(wb, "OperatorActions", ACTION_COLS, action_rows)
    wb.properties.title = "Alarm Mosaic demo data"
    wb.properties.creator = "Alarm Mosaic data & test"
    wb.save(args.out)
    print(f"wrote {args.out}: LiveAlarms={len(live_rows)} HistoryAlarms={len(hist_rows)} "
          f"OperatorActions={len(action_rows)}")
    if args.dump:
        dump = {
            "live": [{**{k: v for k, v in r.items()}} for r in live_rows],
            "hist_scn": [r["_scenario"] for r in hist_rows],
            "actions": [{**a, "Time": iso(a["Time"])} for a in actions],
        }
        with open(args.dump, "w") as f:
            json.dump(dump, f, default=str)


if __name__ == "__main__":
    main()
