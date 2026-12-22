#!/usr/bin/env python3
"""Generate the developer sample Excel (used only when demo-data/alarm_demo_data.xlsx is absent).

Columns follow 数据库API字段需求.md / requirements v2.0 section 14.5.
Sheets: LiveAlarms, HistoryAlarms, OperatorActions (English sheet names per task brief).
Times are written as UTC ISO-8601 strings with milliseconds and 'Z'.
ActiveTime values are relative to the moment the script runs, so the sample always
looks like a recent alarm flood.
"""
import random, sys, os
from datetime import datetime, timedelta, timezone
from openpyxl import Workbook

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "sample", "alarm_demo_data.xlsx")
FLOOD = "--flood" in sys.argv  # >500 alarms, to exercise the 500-icon limit

ALARM_COLS = ["AlarmId","EventId","SourceName","ModuleParameter","Description","Message","AlarmType",
    "Severity","ActiveTime","Time","Transition","Active","Acked","AckTime","Shelved","Suppressed",
    "OutOfService","AutoAcknowledged","PlantArea","Unit","Classification","Display","HasAlarmHelp",
    "ChangeFromNormal","Quality","OperatorAreas"]
ACTION_COLS = ["EventId","Time","EventType","Area","Node","Unit","Module","ModuleDescription","Parameter","User","Change"]

rng = random.Random(20261221)
now = datetime.now(timezone.utc).replace(microsecond=0)

units = {
    "REACTORS_AREA": [("TANK_FARM", "TANK_FARM"), ("HEATER", "HEATER")],
    "SEPARATION_AREA": [("DESALTER", "DESALTER"), ("COLUMN_1", "COLUMN_1")],
    "UTILITIES_AREA": [("BOILER", "BOILER")],
}
modules = {
    "TANK_FARM": [("LI-TK1101", "LO_ALM", "Tank 1 Level"), ("LI-TK1102", "LO_LO_ALM", "Tank 2 Level"),
                  ("TI-TK1103", "HI_ALM", "Tank 3 Temperature"), ("PI-TK1104", "HI_HI_ALM", "Tank 4 Pressure")],
    "HEATER": [("TI-HTR4413A", "LO_LO_ALM", "Heater top temperature very low"), ("TI-HTR4413B", "LO_LO_ALM", "Heater Bottom Temperature"),
               ("FIC-HTR1717", "LO_ALM", "Heater Fuel Gas Flow"), ("FIC-HTR1718", "HI_ALM", "Heater Air Flow")],
    "DESALTER": [("FIC-DS4237", "LO_LO_ALM", "Desalter Wash Water Flow"), ("LI-DS4238", "HI_ALM", "Desalter Level"),
                 ("XV-BV2102", "DISC_ALM", "Desalter Inlet Valve")],
    "COLUMN_1": [("PI-COL3301", "HI_ALM", "Column 1 Pressure"), ("TI-COL3302", "HI_HI_ALM", "Column 1 Top Temperature"),
                 ("LIC-COL3303", "LO_ALM", "Column 1 Bottom Level")],
    "BOILER": [("PI-BLR5501", "LO_ALM", "Boiler Drum Pressure"), ("LIC-BLR5502", "LO_LO_ALM", "Boiler Drum Level"),
               ("AI-BLR5503", "BAD_PV", "Boiler Oxygen Analyzer")],
}
type_of = {"LO_ALM": "LO", "LO_LO_ALM": "LO LO", "HI_ALM": "HI", "HI_HI_ALM": "HI HI", "DISC_ALM": "DISC", "BAD_PV": "BAD PV"}
msg_of = {"LO": "Low Alarm", "LO LO": "Low Low Alarm", "HI": "High Alarm", "HI HI": "High High Alarm",
          "DISC": "Discrete Alarm", "BAD PV": "Bad PV Alarm"}
sources = ["Control Logic", "Control Logic", "Control Logic", "Field Instrument", "Safety Logic"]
classes = ["Process", "Process", "Safety", "Environmental", "Equipment"]
displays = {"REACTORS_AREA": "REACTORS_OVERVIEW", "SEPARATION_AREA": "SEPARATION_OVERVIEW", "UTILITIES_AREA": "UTILITIES_OVERVIEW"}

def iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%S.") + "%03dZ" % (t.microsecond // 1000)

def sev_for(t):
    r = rng.random()
    if t in ("HI HI", "LO LO") and r < 0.35: return rng.randint(667, 1000)
    if r < 0.12: return rng.randint(667, 1000)
    if r < 0.62: return rng.randint(334, 666)
    return rng.randint(1, 333)

rows = []
def add(age_s, area=None, unit=None, mod=None, state=None, flags=None, sev=None):
    area = area or rng.choice(list(units))
    unit = unit or rng.choice(units[area])[0]
    mod = mod or rng.choice(modules[unit])
    atype = type_of[mod[1]]
    t = now - timedelta(seconds=age_s, milliseconds=rng.randint(0, 999))
    st = state or rng.choices(["AU", "AA", "IU"], [0.55, 0.33, 0.12])[0]
    active, acked = {"AU": (True, False), "AA": (True, True), "IU": (False, True and False)}[st]
    if st == "IU": active, acked = False, False
    fl = flags or {}
    ack_t = iso(t + timedelta(seconds=rng.randint(5, 120))) if acked else ""
    n = len(rows) + 1
    rows.append({
        "AlarmId": "ALM-%05d" % n, "EventId": "EVT-%06d" % n, "SourceName": rng.choice(sources),
        "ModuleParameter": "%s/%s" % (mod[0], mod[1]), "Description": mod[2], "Message": msg_of[atype],
        "AlarmType": atype, "Severity": sev if sev is not None else sev_for(atype),
        "ActiveTime": iso(t), "Time": iso(t), "Transition": "Active",
        "Active": active, "Acked": acked, "AckTime": ack_t,
        "Shelved": fl.get("Shelved", False), "Suppressed": fl.get("Suppressed", False),
        "OutOfService": fl.get("OutOfService", False), "AutoAcknowledged": False,
        "PlantArea": area, "Unit": unit, "Classification": rng.choice(classes), "Display": displays[area],
        "HasAlarmHelp": rng.random() < 0.7, "ChangeFromNormal": rng.choice(["0", "0", "1", "-2.5", "3.1", ""]),
        "Quality": "Good", "OperatorAreas": area,
    })
    return rows[-1]

# A flood in the last ~12 minutes, plus some older alarms
n_recent = 620 if FLOOD else 150
for i in range(n_recent):
    # denser in the last 6 minutes
    age = rng.triangular(5, 12 * 60 if not FLOOD else 40 * 60, 150)
    add(age)
# older alarms (hours old) -> Older Alarms when interval is small
for age in [25*60, 48*60, 70*60, 95*60, 130*60, 3*3600, 5*3600, 9*3600]:
    add(age + rng.randint(0, 60))
# explicit states and priorities for visual checks
add(40, "REACTORS_AREA", "HEATER", ("XV-BV2102", "DISC_ALM", "Heater Outlet Valve"), "AA", sev=900)
add(75, "SEPARATION_AREA", "DESALTER", ("XV-BV2102", "DISC_ALM", "Desalter Inlet Valve"), "IU", sev=500)
add(95, "UTILITIES_AREA", "BOILER", ("AI-BLR5503", "BAD_PV", "Boiler Oxygen Analyzer"), "IU", sev=200)
add(20, "REACTORS_AREA", "TANK_FARM", ("LI-TK1102", "LO_LO_ALM", "Tank 2 Level"), "AU", sev=1000)
# hidden alarms: shelved / suppressed / out of service (must not be displayed)
add(60, flags={"Shelved": True}); add(130, flags={"Suppressed": True}); add(200, flags={"OutOfService": True})
# finished alarms: inactive + acknowledged (must not be displayed)
r = add(150); r["Active"] = False; r["Acked"] = True

wb = Workbook()
ws = wb.active; ws.title = "LiveAlarms"
ws.append(ALARM_COLS)
for r in rows: ws.append([r[c] for c in ALARM_COLS])

# History events (phase 2): activation, acknowledge, return to normal for each alarm
wh = wb.create_sheet("HistoryAlarms"); wh.append(ALARM_COLS)
k = 0
for r in rows:
    t0 = datetime.strptime(r["ActiveTime"], "%Y-%m-%dT%H:%M:%S.%fZ").replace(tzinfo=timezone.utc)
    k += 1; e = dict(r); e["EventId"] = "HEVT-%06d" % k; e["Transition"] = "Active"; e["Time"] = iso(t0)
    wh.append([e[c] for c in ALARM_COLS])
    if r["Acked"]:
        k += 1; e = dict(r); e["EventId"] = "HEVT-%06d" % k; e["Transition"] = "Acknowledged"
        e["Time"] = r["AckTime"]; wh.append([e[c] for c in ALARM_COLS])
    if not r["Active"]:
        k += 1; e = dict(r); e["EventId"] = "HEVT-%06d" % k; e["Transition"] = "ReturnToNormal"
        e["Time"] = iso(t0 + timedelta(minutes=rng.randint(2, 20))); wh.append([e[c] for c in ALARM_COLS])

wa = wb.create_sheet("OperatorActions"); wa.append(ACTION_COLS)
users = ["OPERATOR1", "OPERATOR2", "ADMINISTRATOR"]
for i in range(40):
    area = rng.choice(list(units)); unit = rng.choice(units[area])[0]; mod = rng.choice(modules[unit])
    t = now - timedelta(seconds=rng.triangular(0, 30*60, 200))
    et = rng.choice(["DOWNLOAD", "CHANGE", "CHANGE"])
    param = rng.choice(["SP", "MODE.TARGET", "OUT.TARGET", "DC1/ACCEPT_DCV"])
    ch = "NEW VALUE = %s" % rng.choice(["1", "START", "AUTO", str(rng.randint(5, 90))]) if et == "CHANGE" else "DOWNLOAD"
    wa.append(["AEVT-%05d" % (i+1), iso(t), et, area, "CTRL01", unit, mod[0], mod[2], param, rng.choice(users), ch])

os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
wb.save(OUT)
print("wrote", os.path.abspath(OUT), "live rows:", len(rows))
