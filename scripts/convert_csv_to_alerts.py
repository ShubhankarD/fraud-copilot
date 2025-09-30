#!/usr/bin/env python3
"""
Convert server/data/mock_cases.csv to include an alert_id column (IDs start with 'A')
and add a priority column computed from fraud_score (high/medium/low).
Backs up the original file to mock_cases.csv.bak.
"""
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT / "server" / "data" / "mock_cases.csv"
BAK_PATH = ROOT / "server" / "data" / "mock_cases.csv.bak"

if not CSV_PATH.exists():
    print(f"File not found: {CSV_PATH}")
    raise SystemExit(1)

print(f"Backing up {CSV_PATH} -> {BAK_PATH}")
BAK_PATH.write_bytes(CSV_PATH.read_bytes())

with CSV_PATH.open(newline='') as f:
    reader = csv.DictReader(f)
    rows = list(reader)
    # original fieldnames
    orig_fields = reader.fieldnames or []

# Decide new field order: alert_id first, keep existing case_id if present,
# then other original fields (excluding alert_id if present), and ensure 'priority' at end.
new_fields = []
if 'alert_id' not in orig_fields:
    new_fields.append('alert_id')
# keep case_id if present
if 'case_id' in orig_fields:
    new_fields.append('case_id')
# append remaining original columns except alert_id/case_id
for f in orig_fields:
    if f in ('alert_id', 'case_id'):
        continue
    new_fields.append(f)
if 'priority' not in new_fields:
    new_fields.append('priority')

# compute priority helper
def compute_priority(val):
    try:
        fs = float(val)
    except Exception:
        return ''
    if fs >= 0.75:
        return 'high'
    if fs >= 0.4:
        return 'medium'
    return 'low'

# Build new rows
new_rows = []
for r in rows:
    nr = {}
    # alert id rules: if existing alert_id use it; else, take case_id and prefix A instead of C
    if 'alert_id' in r and r.get('alert_id'):
        nr['alert_id'] = r.get('alert_id')
    else:
        orig = r.get('case_id') or r.get('case') or ''
        if orig and orig.startswith('C'):
            nr['alert_id'] = 'A' + orig[1:]
        elif orig:
            nr['alert_id'] = 'A' + orig
        else:
            nr['alert_id'] = ''
    # keep case_id if present
    if 'case_id' in orig_fields:
        nr['case_id'] = r.get('case_id', '')
    # copy other fields
    for f in orig_fields:
        if f in ('alert_id', 'case_id'):
            continue
        nr[f] = r.get(f, '')
    # ensure priority exists — prefer existing priority column if present and non-empty
    if 'priority' in r and r.get('priority') and str(r.get('priority')).strip() != '':
        nr['priority'] = r.get('priority')
    else:
        nr['priority'] = compute_priority(r.get('fraud_score'))
    new_rows.append(nr)

# Write back CSV
with CSV_PATH.open('w', newline='') as f:
    writer = csv.DictWriter(f, fieldnames=new_fields)
    writer.writeheader()
    for nr in new_rows:
        writer.writerow(nr)

print(f"Wrote {CSV_PATH} with {len(new_rows)} rows. Backup at {BAK_PATH}.")
