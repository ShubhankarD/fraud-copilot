#!/usr/bin/env python3
"""
Simple DB migration helper: rename `cases` -> `alerts` (if `cases` exists and `alerts` doesn't)
and add a `priority` VARCHAR(32) column to `alerts` if it's missing.

This script uses the project's SQLAlchemy `engine` (from server/db.py) and works
for common dialects (sqlite, postgresql, mysql). It prints actions taken.

Run:
  python3 scripts/migrate_alerts_table.py

"""
import sys
import os
from pathlib import Path
from sqlalchemy import create_engine, inspect, text
from urllib.parse import urlparse

# Try to load APP_DATABASE_URL (or legacy DATABASE_URL) from environment; fall back to server/.env
DATABASE_URL = os.environ.get('APP_DATABASE_URL') or os.environ.get('DATABASE_URL')
if not DATABASE_URL:
    env_path = Path(__file__).resolve().parent.parent / 'server' / '.env'
    if not env_path.exists():
        # fall back to .env.example if present
        alt = Path(__file__).resolve().parent.parent / 'server' / '.env.example'
        if alt.exists():
            env_path = alt

    if env_path.exists():
        with env_path.open() as f:
            for ln in f:
                if ln.strip().startswith(('APP_DATABASE_URL','DATABASE_URL')):
                    k, v = ln.split('=', 1)
                    DATABASE_URL = v.strip()
                    break

if not DATABASE_URL:
    print('APP_DATABASE_URL (or legacy DATABASE_URL) not found in environment or server/.env(.example); set APP_DATABASE_URL or add it to server/.env and retry')
    print('Example: export APP_DATABASE_URL="postgresql://user:pass@localhost:5432/dbname"')
    sys.exit(1)

try:
    engine = create_engine(DATABASE_URL, pool_pre_ping=True)
except Exception as e:
    print('Failed to create engine from APP_DATABASE_URL:', e)
    sys.exit(1)

inspector = inspect(engine)
try:
    tables = inspector.get_table_names()
except Exception as e:
    print("Failed to inspect database (check APP_DATABASE_URL and connectivity):", e)
    sys.exit(1)

print("Detected tables:", tables)

old_name = 'cases'
new_name = 'alerts'

with engine.begin() as conn:
    # Rename table if needed
    if old_name in tables and new_name not in tables:
        dialect = engine.dialect.name
        print(f"Renaming table {old_name} -> {new_name} (dialect={dialect})")
        try:
            if dialect in ('sqlite', 'postgresql'):
                conn.execute(text(f"ALTER TABLE {old_name} RENAME TO {new_name};"))
            elif dialect == 'mysql':
                conn.execute(text(f"RENAME TABLE {old_name} TO {new_name};"))
            elif dialect in ('mssql', 'microsoft sql server'):
                # Attempt sp_rename (may require schema qualification)
                conn.execute(text(f"EXEC sp_rename '{old_name}', '{new_name}';"))
            else:
                # Generic fallback: try ALTER TABLE
                conn.execute(text(f"ALTER TABLE {old_name} RENAME TO {new_name};"))
            print("Rename executed.")
        except Exception as e:
            print("Rename failed:", e)
    else:
        if new_name in tables:
            print(f"Table {new_name} already exists; skipping rename step.")
        else:
            print(f"Table {old_name} not present; skipping rename step.")

    # Refresh inspector after potential rename
    inspector = inspect(engine)
    if new_name not in inspector.get_table_names():
        print(f"Table {new_name} not found after rename step; aborting priority addition.")
        sys.exit(0)

    cols = [c['name'] for c in inspector.get_columns(new_name)]
    print(f"Columns on {new_name}: {cols}")

    if 'priority' in cols:
        print("Column 'priority' already exists on table; nothing to do.")
    else:
        dialect = engine.dialect.name
        print(f"Adding 'priority' column to {new_name} (dialect={dialect})")
        try:
            if dialect == 'postgresql':
                conn.execute(text(f"ALTER TABLE {new_name} ADD COLUMN IF NOT EXISTS priority VARCHAR(32);"))
            elif dialect == 'sqlite':
                # SQLite supports adding columns without IF NOT EXISTS
                conn.execute(text(f"ALTER TABLE {new_name} ADD COLUMN priority VARCHAR(32);"))
            elif dialect == 'mysql':
                conn.execute(text(f"ALTER TABLE {new_name} ADD COLUMN priority VARCHAR(32);"))
            else:
                conn.execute(text(f"ALTER TABLE {new_name} ADD COLUMN priority VARCHAR(32);"))
            print("Added 'priority' column.")
        except Exception as e:
            print("Failed to add 'priority' column:", e)

print("Migration script complete.")
