"""Recreate the configured Postgres database.

This script uses the project's `server.config.settings.APP_DATABASE_URL` and SQLAlchemy
to connect to the maintenance `postgres` database, terminate active connections to
the target DB, drop it, and recreate it. Run this from the project root inside the
project virtualenv (source .venv/bin/activate) to ensure dependencies are available.

NOTE: This is destructive. Make a backup before running if you care about existing data.
"""
import sys
from urllib.parse import urlparse
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from server.config import settings
import argparse


def main():
    parser = argparse.ArgumentParser(description='Recreate a Postgres database configured in settings')
    parser.add_argument('--target', choices=['app', 'langfuse'], default='app', help='Which configured DB to recreate')
    args = parser.parse_args()

    target_url = None
    if args.target == 'langfuse':
        if not settings.LANGFUSE_DATABASE_URL:
            print('LANGFUSE_DATABASE_URL is not set in settings; cannot recreate langfuse DB')
            sys.exit(1)
        target_url = settings.LANGFUSE_DATABASE_URL
    else:
        target_url = settings.APP_DATABASE_URL

    print(f'Using target ({args.target}) APP_DATABASE_URL: {target_url}')
    url = urlparse(target_url)
    user = url.username or 'langfuse'
    password = url.password or 'langfuse'
    host = url.hostname or 'localhost'
    port = url.port or 5432
    dbname = url.path.lstrip('/') or 'langfuse'

    admin_url = f'postgresql://{user}:{password}@{host}:{port}/postgres'
    print('Connecting to admin DB at', admin_url)
    try:
        eng = create_engine(admin_url)
        with eng.connect() as conn:
            conn = conn.execution_options(isolation_level='AUTOCOMMIT')
            print('Terminating connections to', dbname)
            try:
                conn.execute(text("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = :db AND pid <> pg_backend_pid()"), {'db': dbname})
            except Exception as e:
                print('Warning terminating connections:', e)
            print('Dropping database', dbname)
            try:
                conn.execute(text(f"DROP DATABASE IF EXISTS {dbname}"))
            except Exception as e:
                print('Drop failed:', e)
            print('Creating database', dbname)
            try:
                conn.execute(text(f"CREATE DATABASE {dbname}"))
            except Exception as e:
                print('Create failed:', e)
        eng.dispose()
        print('Database recreate complete')
    except SQLAlchemyError as e:
        print('SQLAlchemy error while recreating DB:', e)
        sys.exit(2)


if __name__ == '__main__':
    main()
