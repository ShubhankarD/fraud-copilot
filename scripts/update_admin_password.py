#!/usr/bin/env python3
"""Update the admin user's password.

Usage: python scripts/update_admin_password.py <new_password>

This script updates the password for the admin user `subhankara.dash@admin.pwc.com`.
"""
import os
import sys

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from server.db import engine, SessionLocal, Base
from server.auth.models import AuthUser
from server.auth.security import hash_password

ADMIN_EMAIL = "subhankara.dash@admin.pwc.com"


def main():
    if len(sys.argv) < 2:
        print("Usage: python scripts/update_admin_password.py <new_password>")
        sys.exit(1)
    new_pw = sys.argv[1]

    # ensure tables exist (no-op if already present)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        admin_email = ADMIN_EMAIL.lower().strip()
        user = db.query(AuthUser).filter(AuthUser.email == admin_email).first()
        if not user:
            print(f"Admin user not found: {admin_email}")
            sys.exit(2)
        user.password_hash = hash_password(new_pw)
        db.add(user)
        db.commit()
        print(f"Updated password for {admin_email}")
    finally:
        db.close()


if __name__ == '__main__':
    main()
