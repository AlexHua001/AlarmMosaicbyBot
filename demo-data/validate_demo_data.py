#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Validate /workspace/alarmmosaic/demo-data/alarm_demo_data.xlsx and print scenario counts.
Usage: python3 validate_demo_data.py [xlsx] [--ref 2026-12-21T04:00:00.000Z]
"""
import json
import os
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta

from openpyxl import load_workbook

HERE = os.path.dirname(os.path.abspath(__file__))
ALARM_COLS = [
    "AlarmId", "EventId", "SourceName", "ModuleParameter", "Description", "Message",
    "AlarmType", "Severity", "ActiveTime", "Time", "Transition", "Active", "Acked",
    "AckTime", "Shelved", "Suppressed", "OutOfService", "AutoAcknowledged", "PlantArea",
    "Unit", "Classification", "Display", "HasAlarmHelp", "ChangeFromNormal", "Quality",
    "OperatorAreas",
]
ACTION_COLS = ["EventId", "Time", "EventType", "Area", "Node", "Unit", "Module",
               "ModuleDescription", "Parameter", "User", "Change"]
ISO = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$")
BOOL_COLS = ["Active", "Acked", "Shelved", "Suppressed", "OutOfService", "AutoAcknowledged", "HasAlarmHelp"]
REQUIRED = ["AlarmId", "EventId", "SourceName", "ModuleParameter", "Message", "AlarmType",
            "Severity", "ActiveTime", "Time", "Transition", "Active", "Acked", "Shelved",
            "Suppressed", "OutOfService", "PlantArea", "Unit", "Classification", "Display"]
SUGGESTED = ["Description", "AckTime", "AutoAcknowledged", "HasAlarmHelp", "ChangeFromNormal",
             "Quality", "OperatorAreas"]
CJK = re.compile(r"[\u3000-\u9fff\uff00-\uffef]")

errors, notes = [], []


def err(msg):
    errors.append(msg)


def parse(s):
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%S.%fZ")


def prio(sev):
    return "Critical" if sev >= 667 else "Warning" if sev >= 334 else "Advisory"


def state(r):
    if r["Active"] and not r["Acked"]:
        return "Active unacked"
    if r["Active"] and r["Acked"]:
        return "Active acked"
    if not r["Active"] and not r["Acked"]:
        return "Inactive unacked"
    return "Inactive acked"


def hidden(r):
    return bool(r["Shelved"] or r["Suppressed"] or r["OutOfService"])


def read(wb, name):
    ws = wb[name]
    rows = list(ws.iter_rows(values_only=True))
    return list(rows[0]), [dict(zip(rows[0], r)) for r in rows[1:]]


def check_alarm_sheet(name, hdr, rows):
    if hdr != ALARM_COLS:
        err(f"{name}: headers differ: {hdr}")
    ids = Counter(r["EventId"] for r in rows)
    for k, v in ids.items():
        if v > 1:
            err(f"{name}: duplicate EventId {k}")
    for i, r in enumerate(rows, 2):
        tag = f"{name} row {i}"
        for c in REQUIRED:
            if r[c] is None or r[c] == "":
                err(f"{tag}: required {c} empty")
        for c in ["ActiveTime", "Time"] + (["AckTime"] if r["AckTime"] is not None else []):
            if not isinstance(r[c], str) or not ISO.match(r[c]):
                err(f"{tag}: {c} not ISO ms UTC: {r[c]!r}")
        for c in BOOL_COLS:
            if r[c] is not None and not isinstance(r[c], bool):
                err(f"{tag}: {c} not boolean: {r[c]!r}")
        s = r["Severity"]
        if not isinstance(s, int) or isinstance(s, bool) or not 1 <= s <= 1000:
            err(f"{tag}: Severity invalid {s!r}")
        if r["Transition"] not in ("Active", "Acknowledged", "ReturnToNormal"):
            err(f"{tag}: Transition invalid {r['Transition']!r}")
        if r["Quality"] not in (None, "Good", "Bad", "Uncertain"):
            err(f"{tag}: Quality invalid {r['Quality']!r}")
        for c, v in r.items():
            if isinstance(v, str) and CJK.search(v):
                err(f"{tag}: non-English text in {c}: {v!r}")
        if ISO.match(str(r["ActiveTime"])) and ISO.match(str(r["Time"])):
            if parse(r["Time"]) < parse(r["ActiveTime"]):
                err(f"{tag}: Time before ActiveTime")
        if r["Acked"] and r["AckTime"] is None:
            err(f"{tag}: Acked TRUE but AckTime empty")
        if not r["Acked"] and r["AckTime"] is not None:
            err(f"{tag}: Acked FALSE but AckTime set")
        if r["AckTime"] is not None and ISO.match(str(r["AckTime"])):
            if parse(r["AckTime"]) < parse(r["ActiveTime"]):
                err(f"{tag}: AckTime before ActiveTime")


def main():
    path = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else os.path.join(HERE, "alarm_demo_data.xlsx")
    ref = datetime(2026, 12, 21, 4, 0, 0)
    wb = load_workbook(path)
    if wb.sheetnames != ["LiveAlarms", "HistoryAlarms", "OperatorActions"]:
        err(f"sheet names: {wb.sheetnames}")
    lh, live = read(wb, "LiveAlarms")
    hh, hist = read(wb, "HistoryAlarms")
    oh, ops = read(wb, "OperatorActions")
    check_alarm_sheet("LiveAlarms", lh, live)
    check_alarm_sheet("HistoryAlarms", hh, hist)

    # ---- LiveAlarms rules
    la = Counter(r["AlarmId"] for r in live)
    for k, v in la.items():
        if v > 1:
            err(f"LiveAlarms: AlarmId {k} appears {v} times (snapshot must have one row per alarm)")
    mp = Counter(r["ModuleParameter"] for r in live)
    dup_mp = [k for k, v in mp.items() if v > 1]
    if dup_mp:
        err(f"LiveAlarms: ModuleParameter repeated: {dup_mp[:5]}")
    for r in live:
        st = state(r)
        if st == "Inactive acked":
            err(f"LiveAlarms {r['AlarmId']}: inactive+acked must not be in live snapshot")
        exp = {"Active unacked": "Active", "Active acked": "Acknowledged", "Inactive unacked": "ReturnToNormal"}[st] if st != "Inactive acked" else None
        if st == "Active acked" and r["AutoAcknowledged"]:
            exp = "Active"
        if exp and r["Transition"] != exp:
            err(f"LiveAlarms {r['AlarmId']}: Transition {r['Transition']} inconsistent with state {st}")
        if parse(r["Time"]) >= ref:
            err(f"LiveAlarms {r['AlarmId']}: event at/after reference time")

    # ---- History rules
    by_alarm = defaultdict(list)
    for r in hist:
        by_alarm[r["AlarmId"]].append(r)
    static = ["SourceName", "ModuleParameter", "Description", "Message", "AlarmType", "Severity",
              "ActiveTime", "Shelved", "Suppressed", "OutOfService", "AutoAcknowledged", "PlantArea",
              "Unit", "Classification", "Display", "HasAlarmHelp", "ChangeFromNormal", "Quality",
              "OperatorAreas"]
    seq_ok = Counter()
    for aid, evs in by_alarm.items():
        evs.sort(key=lambda r: r["Time"])
        seq = tuple(e["Transition"] for e in evs)
        auto = evs[0]["AutoAcknowledged"]
        valid = {("Active",), ("Active", "Acknowledged"), ("Active", "ReturnToNormal"),
                 ("Active", "Acknowledged", "ReturnToNormal"), ("Active", "ReturnToNormal", "Acknowledged")}
        if auto:
            valid = {("Active",), ("Active", "ReturnToNormal")}
            if any(e["Transition"] == "Acknowledged" for e in evs):
                err(f"History {aid}: auto-ack alarm has separate Acknowledged event")
        if seq not in valid:
            err(f"History {aid}: invalid event sequence {seq}")
        seq_ok[seq] += 1
        if seq[0] != "Active":
            err(f"History {aid}: first event not Active")
        if evs[0]["Time"] != evs[0]["ActiveTime"]:
            err(f"History {aid}: Active event Time != ActiveTime")
        for c in static:
            if len({str(e[c]) for e in evs}) > 1:
                err(f"History {aid}: {c} differs between events")
        # state consistency with transition
        for e in evs:
            if e["Transition"] == "Active":
                if not e["Active"] or e["Acked"] != bool(auto):
                    err(f"History {aid}: Active event state wrong")
            elif e["Transition"] == "Acknowledged":
                if not e["Acked"]:
                    err(f"History {aid}: Acknowledged event not acked")
            elif e["Transition"] == "ReturnToNormal":
                if e["Active"]:
                    err(f"History {aid}: ReturnToNormal event still active")
            if e["Acked"] and e["AckTime"] is None:
                err(f"History {aid}: acked without AckTime")
        # ack time equals Acknowledged event time (or activation for auto)
        acks = [e for e in evs if e["Transition"] == "Acknowledged"]
        if acks and acks[0]["AckTime"] != acks[0]["Time"]:
            err(f"History {aid}: AckTime != Acknowledged event time")
        if parse(evs[-1]["Time"]) >= ref:
            err(f"History {aid}: event at/after reference time")
    times = [r["Time"] for r in hist]
    if times != sorted(times):
        notes.append("HistoryAlarms not sorted by Time ascending")

    # ---- consistency live <-> history
    live_ids = {r["AlarmId"] for r in live}
    missing = live_ids - set(by_alarm)
    if missing:
        err(f"{len(missing)} live AlarmIds missing from history")
    for r in live:
        evs = sorted(by_alarm.get(r["AlarmId"], []), key=lambda e: e["Time"])
        if not evs:
            continue
        last = evs[-1]
        for c in ALARM_COLS:
            if last[c] != r[c]:
                err(f"{r['AlarmId']}: live {c}={r[c]!r} != last history event {last[c]!r}")
                break
    ended_in_live = [aid for aid, evs in by_alarm.items()
                     if aid not in live_ids and state(max(evs, key=lambda e: e["Time"])) != "Inactive acked"]
    if ended_in_live:
        err(f"{len(ended_in_live)} history alarms not ended but missing from live: {ended_in_live[:5]}")

    # ---- OperatorActions
    if oh != ACTION_COLS:
        err(f"OperatorActions: headers differ: {oh}")
    oc = Counter(r["EventId"] for r in ops)
    if any(v > 1 for v in oc.values()):
        err("OperatorActions: duplicate EventId")
    for i, r in enumerate(ops, 2):
        if not isinstance(r["Time"], str) or not ISO.match(r["Time"]):
            err(f"OperatorActions row {i}: bad Time {r['Time']!r}")
        if r["EventType"] not in ("DOWNLOAD", "CHANGE"):
            err(f"OperatorActions row {i}: EventType {r['EventType']!r}")
        for c in ACTION_COLS:
            if c not in ("Node", "ModuleDescription") and (r[c] is None or r[c] == ""):
                err(f"OperatorActions row {i}: {c} empty")
            if isinstance(r[c], str) and CJK.search(r[c]):
                err(f"OperatorActions row {i}: non-English {c}")
        if "ack" in str(r["Change"]).lower() or "ack" in str(r["Parameter"]).lower():
            err(f"OperatorActions row {i}: looks like acknowledgement")
    ot = [r["Time"] for r in ops]
    if ot != sorted(ot):
        notes.append("OperatorActions not sorted by Time ascending")

    # ================= statistics =================
    S = {}
    S["rows"] = {"LiveAlarms": len(live), "HistoryAlarms": len(hist), "OperatorActions": len(ops)}
    vis = [r for r in live if not hidden(r)]
    hid = [r for r in live if hidden(r)]
    S["live_visible"] = len(vis)
    S["live_hidden"] = len(hid)
    S["live_hidden_shelved"] = sum(1 for r in live if r["Shelved"])
    S["live_hidden_suppressed"] = sum(1 for r in live if r["Suppressed"])
    S["live_hidden_oos"] = sum(1 for r in live if r["OutOfService"])
    S["live_hidden_shelved_and_suppressed"] = sum(1 for r in live if r["Shelved"] and r["Suppressed"])
    S["live_priority_all"] = dict(Counter(prio(r["Severity"]) for r in live))
    S["live_priority_visible"] = dict(Counter(prio(r["Severity"]) for r in vis))
    S["live_state_all"] = dict(Counter(state(r) for r in live))
    S["live_state_visible"] = dict(Counter(state(r) for r in vis))
    S["live_priority_x_state_visible"] = {f"{p} / {s}": n for (p, s), n in sorted(Counter((prio(r["Severity"]), state(r)) for r in vis).items())}
    S["live_severity_boundaries"] = {str(b): sum(1 for r in live if r["Severity"] == b) for b in (1, 333, 334, 666, 667, 1000)}
    S["live_severity_min_max"] = [min(r["Severity"] for r in live), max(r["Severity"] for r in live)]
    vs = sorted(vis, key=lambda r: r["ActiveTime"], reverse=True)
    S["visible_newest_500_cutoff_ActiveTime"] = vs[499]["ActiveTime"] if len(vs) >= 500 else None
    S["visible_beyond_500_(Older Alarms candidates)"] = max(0, len(vs) - 500)
    beyond = vs[500:]
    S["beyond_500_priority"] = dict(Counter(prio(r["Severity"]) for r in beyond))
    S["beyond_500_unacked"] = sum(1 for r in beyond if not r["Acked"])
    for c in ["AlarmType", "PlantArea", "Unit", "Classification", "Display", "SourceName", "Quality"]:
        S[f"live_{c}"] = dict(Counter(str(r[c]) for r in live).most_common())
    S["live_HasAlarmHelp"] = dict(Counter(str(r["HasAlarmHelp"]) for r in live))
    S["live_AutoAcknowledged_TRUE"] = sum(1 for r in live if r["AutoAcknowledged"])
    S["live_empty_suggested"] = {c: sum(1 for r in live if r[c] is None) for c in SUGGESTED}
    S["live_OperatorAreas_multi"] = sum(1 for r in live if r["OperatorAreas"] and ";" in r["OperatorAreas"])
    at = sorted(parse(r["ActiveTime"]) for r in live)
    S["live_ActiveTime_range"] = [at[0].isoformat(timespec="milliseconds") + "Z", at[-1].isoformat(timespec="milliseconds") + "Z"]

    # flood: HEATER_AREA/BOILER etc in window REF-40min .. REF-37min
    f0, f1 = ref - timedelta(minutes=40), ref - timedelta(minutes=37)
    flood = [r for r in live if f0 <= parse(r["ActiveTime"]) < f1]
    S["live_flood_window"] = [f0.isoformat() + "Z", f1.isoformat() + "Z"]
    S["live_flood_window_count"] = len(flood)
    S["live_flood_window_visible"] = sum(1 for r in flood if not hidden(r))
    S["live_flood_window_by_unit"] = dict(Counter(r["Unit"] for r in flood))
    S["live_flood_window_by_priority"] = dict(Counter(prio(r["Severity"]) for r in flood))
    hf = [r for r in hist if r["Transition"] == "Active" and f0 <= parse(r["ActiveTime"]) < f1]
    S["history_flood_window_activations"] = len(hf)

    # per-minute density (default container interval 1 min)
    per_min = Counter(parse(r["ActiveTime"]).strftime("%Y-%m-%dT%H:%M") for r in vis)
    S["live_visible_top_minutes"] = dict(per_min.most_common(6))
    per_10s = Counter(int((parse(r["ActiveTime"]) - (ref - timedelta(hours=4))).total_seconds() // 10) for r in vis)
    S["live_visible_max_in_10s"] = max(per_10s.values())

    # history
    S["history_alarms"] = len(by_alarm)
    S["history_transition"] = dict(Counter(r["Transition"] for r in hist))
    S["history_sequences"] = {" > ".join(k): v for k, v in seq_ok.items()}
    S["history_autoack_alarms"] = sum(1 for evs in by_alarm.values() if evs[0]["AutoAcknowledged"])
    S["history_autoack_events"] = sum(1 for r in hist if r["AutoAcknowledged"])
    S["history_alarms_live"] = len(live_ids)
    S["history_alarms_ended"] = len(by_alarm) - len(live_ids)
    S["history_hidden_alarms"] = sum(1 for evs in by_alarm.values() if hidden(evs[0]))
    ht = sorted(parse(r["Time"]) for r in hist)
    S["history_time_range"] = [ht[0].isoformat(timespec="milliseconds") + "Z", ht[-1].isoformat(timespec="milliseconds") + "Z"]
    act = [r for r in hist if r["Transition"] == "Active"]
    S["history_activations"] = len(act)
    S["history_activations_main_span_last_4h"] = sum(1 for r in act if parse(r["ActiveTime"]) >= ref - timedelta(hours=4))
    S["history_priority_activations"] = dict(Counter(prio(r["Severity"]) for r in act))
    f2 = ref - timedelta(hours=37)
    S["history_flood2_window"] = [f2.isoformat() + "Z", (f2 + timedelta(minutes=4)).isoformat() + "Z"]
    S["history_flood2_activations"] = sum(1 for r in act if f2 <= parse(r["ActiveTime"]) < f2 + timedelta(minutes=4))
    # activations per day
    S["history_activations_by_date"] = dict(sorted(Counter(r["ActiveTime"][:10] for r in act).items()))

    # actions
    S["actions_type"] = dict(Counter(r["EventType"] for r in ops))
    S["actions_area"] = dict(Counter(r["Area"] for r in ops))
    S["actions_user"] = dict(Counter(r["User"] for r in ops))
    opt = sorted(parse(r["Time"]) for r in ops)
    S["actions_time_range"] = [opt[0].isoformat(timespec="milliseconds") + "Z", opt[-1].isoformat(timespec="milliseconds") + "Z"]
    S["actions_main_span_last_4h"] = sum(1 for t in opt if t >= ref - timedelta(hours=4))
    opm = Counter(t.strftime("%Y-%m-%dT%H:%M") for t in opt)
    S["actions_top_minutes"] = dict(opm.most_common(8))
    S["actions_flood_response_window"] = sum(1 for t in opt if f0 <= t < f1 + timedelta(minutes=4))
    S["actions_empty_suggested"] = {c: sum(1 for r in ops if r[c] is None) for c in ("Node", "ModuleDescription")}

    print(json.dumps({"errors": errors, "notes": notes, "stats": S}, indent=1, ensure_ascii=False, default=str))
    print("VALIDATION", "PASSED" if not errors else f"FAILED ({len(errors)} errors)")
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
