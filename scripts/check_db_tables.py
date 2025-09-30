#!/usr/bin/env python3
"""Connect to DB using DATABASE_URL from .env and print tables and columns for 'alerts'."""
import os
from pathlib import Path
from sqlalchemy import create_engine, inspect


def load_database_url():
    # Prefer env var
    url = os.environ.get('DATABASE_URL')
    if url:
        return url
    # Fall back to .env
    env_path = Path.cwd() / '.env'
    if env_path.exists():
        with env_path.open() as f:
            for ln in f:
                if ln.strip().startswith('DATABASE_URL'):
                    _, v = ln.split('=', 1)
                    return v.strip()
    raise RuntimeError('DATABASE_URL not found in env or .env')


def main():
    url = load_database_url()
    print('Using DATABASE_URL:', url)
    engine = create_engine(url)
    ins = inspect(engine)
    tables = ins.get_table_names()
    print('Tables:', tables)
    if 'alerts' in tables:
        cols = [c['name'] for c in ins.get_columns('alerts')]
        print('alerts columns:', cols)
    else:
        print("alerts table not found")


if __name__ == '__main__':
    main()
