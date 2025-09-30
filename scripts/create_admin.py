#!/usr/bin/env python3
"""Create default roles and an initial admin user.

Run: python scripts/create_admin.py
"""
import os
import sys

# Ensure project root is on sys.path so `from server...` imports work when running this script directly
PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from server.db import engine, SessionLocal, Base
from server.auth.models import AuthUser, Role
from server.auth.security import hash_password


ADMIN_EMAIL = "Subhankara.Dash@admin.pwc.com"
ADMIN_PW = "StrongPass123!"


def main():
    # ensure tables exist
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # create roles if missing
        for rn in ("admin", "user"):
            if not db.query(Role).filter(Role.name == rn).first():
                db.add(Role(name=rn, description=f"{rn} role"))
        db.commit()

        admin_email = ADMIN_EMAIL.lower().strip()
        user = db.query(AuthUser).filter(AuthUser.email == admin_email).first()
        if not user:
            user = AuthUser(email=admin_email, password_hash=hash_password(ADMIN_PW))
            db.add(user)
            db.commit()
            db.refresh(user)
            print(f"Created user: {admin_email}")
        else:
            print(f"User already exists: {admin_email}")

        admin_role = db.query(Role).filter(Role.name == "admin").first()
        if admin_role not in user.roles:
            user.roles.append(admin_role)
            db.commit()
            print(f"Assigned 'admin' role to {admin_email}")
        else:
            print(f"User {admin_email} already has 'admin' role")
    finally:
        db.close()


if __name__ == "__main__":
    main()
