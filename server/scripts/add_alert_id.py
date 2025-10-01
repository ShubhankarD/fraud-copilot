#!/usr/bin/env python3
"""One-off helper: add 'alert_id' column to alerts table and backfill from case_id.

Run from project root with the project's venv active. It reads APP_DATABASE_URL (or
legacy DATABASE_URL) from environment or from the repo `.env` file.
"""
from sqlalchemy import create_engine, inspect, text
import os
from pathlib import Path

# load APP_DATABASE_URL (or legacy DATABASE_URL) from env or repo .env
url = os.environ.get('APP_DATABASE_URL') or os.environ.get('DATABASE_URL')
if not url:
    p = Path('.').resolve() / '.env'
    if p.exists():
        for ln in p.read_text().splitlines():
            if ln.strip().startswith(('APP_DATABASE_URL=','DATABASE_URL=')):
                url = ln.split('=',1)[1].strip()
                break
if not url:
    raise SystemExit('APP_DATABASE_URL (or legacy DATABASE_URL) not set; please set it in environment or .env')

print('Using APP_DATABASE_URL:', url)
engine = create_engine(url, pool_pre_ping=True)
with engine.begin() as conn:
    insp = inspect(conn)
    if 'alerts' not in insp.get_table_names():
        print('alerts table not found; nothing to do')
    else:
        cols = [c['name'] for c in insp.get_columns('alerts')]
        print('alerts columns:', cols)
        if 'alert_id' in cols:
            print('alert_id already present; nothing to do')
        else:
            dialect = engine.dialect.name
            print('Adding alert_id column on', dialect)
            if dialect == 'postgresql':
                conn.execute(text("ALTER TABLE alerts ADD COLUMN IF NOT EXISTS alert_id VARCHAR(64);"))
            elif dialect == 'sqlite':
                conn.execute(text("ALTER TABLE alerts ADD COLUMN alert_id VARCHAR(64);"))
            else:
                conn.execute(text("ALTER TABLE alerts ADD COLUMN alert_id VARCHAR(64);"))
            conn.execute(text("UPDATE alerts SET alert_id = case_id WHERE alert_id IS NULL AND case_id IS NOT NULL;"))
            print('Added and backfilled alert_id')

print('done')
