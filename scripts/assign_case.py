#!/usr/bin/env python3
"""Assign or unassign a case using the admin API endpoint.

Usage examples:
  # assign case_123 to user 5
  python scripts/assign_case.py --case case_123 --user 5

  # unassign case_123
  python scripts/assign_case.py --case case_123 --unassign

You can override API url and admin credentials with environment variables:
  API_URL, ADMIN_EMAIL, ADMIN_PW
"""
import os
import sys
import argparse
from typing import Optional

import httpx
import readline


DEFAULT_API = os.environ.get("API_URL") or "http://localhost:8001"
DEFAULT_EMAIL = os.environ.get("ADMIN_EMAIL") or "Subhankara.Dash@admin.pwc.com"
DEFAULT_PW = os.environ.get("ADMIN_PW") or "StorngPass123!"


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Assign or unassign a case via admin endpoint")
    p.add_argument("--case", "-c", required=True, help="Case ID (string)")
    # allow choose to be used alone, validate after parsing
    group = p.add_mutually_exclusive_group(required=False)
    group.add_argument("--user", "-u", help="User ID to assign (int)")
    group.add_argument("--unassign", action="store_true", help="Unassign the case (set assigned_to to null)")
    p.add_argument("--choose", action="store_true", help="Interactively choose a user from the local DB")
    p.add_argument("--api", default=DEFAULT_API, help=f"API base URL (default: {DEFAULT_API})")
    p.add_argument("--email", default=DEFAULT_EMAIL, help="Admin email for login")
    p.add_argument("--password", default=DEFAULT_PW, help="Admin password for login")
    return p.parse_args()


def main():
    args = parse_args()

    # require one of user/unassign/choose
    if not (args.user or args.unassign or args.choose):
        print("One of --user, --unassign or --choose is required", file=sys.stderr)
        sys.exit(2)
    api = args.api.rstrip("/")

    # prepare payload (for --choose we'll fill payload after fetching users from API)
    payload = None
    if args.unassign:
        payload = {"user_id": None}
    elif args.user:
        try:
            uid = int(args.user)
        except Exception:
            print("--user must be an integer user id", file=sys.stderr)
            sys.exit(2)
        payload = {"user_id": uid}

    # use httpx client to persist cookies (login sets auth cookies)
    try:
        with httpx.Client(base_url=api, timeout=10.0) as client:
            # login first (we need admin session to fetch user list when --choose)
            r = client.post("/auth/login", json={"email": args.email, "password": args.password})
            if r.status_code != 200:
                print(f"Login failed: {r.status_code} - {r.text}", file=sys.stderr)
                sys.exit(3)

            # ensure access cookie is sent on subsequent requests. In some setups the
            # server sets cookie Domain=localhost but the client uses 127.0.0.1 which
            # prevents automatic cookie sending. Work around by reading the cookies
            # set by the login response and adding a Cookie header for the client.
            try:
                access_cookie = r.cookies.get("access_token")
                refresh_cookie = r.cookies.get("refresh_token")
            except Exception:
                access_cookie = None
                refresh_cookie = None

            if access_cookie:
                cookie_header = f"access_token={access_cookie}"
                if refresh_cookie:
                    cookie_header += f"; refresh_token={refresh_cookie}"
                # set header on client so subsequent requests include the tokens
                client.headers.update({"Cookie": cookie_header})

            # if choose, fetch users from API and prompt with autocomplete
            if args.choose:
                rusers = client.get("/admin/users")
                if rusers.status_code != 200:
                    print(f"Failed fetching users: {rusers.status_code} - {rusers.text}", file=sys.stderr)
                    sys.exit(8)
                try:
                    users = rusers.json()
                except Exception:
                    print(f"Invalid users response: {rusers.text}", file=sys.stderr)
                    sys.exit(9)

                # build completion candidates: emails and id strings
                candidates = []
                id_map = {}
                for u in users:
                    email = u.get("email")
                    uid = u.get("id")
                    label = f"{uid}\t{email}"
                    candidates.append(email)
                    candidates.append(str(uid))
                    id_map[email] = uid
                    id_map[str(uid)] = uid

                # setup readline completer
                def completer(text, state):
                    options = [c for c in candidates if c.startswith(text)]
                    if state < len(options):
                        return options[state]
                    return None

                readline.set_completer(completer)
                readline.parse_and_bind("tab: complete")

                prompt = "Enter user email or id (tab to complete): "
                sel = input(prompt).strip()
                if not sel:
                    print("Cancelled.")
                    sys.exit(1)
                if sel not in id_map:
                    # try to find by email case-insensitively
                    sel_lower = sel.lower()
                    found = None
                    for k, v in id_map.items():
                        if k.lower() == sel_lower:
                            found = v
                            break
                    if found is None:
                        print("Selection not found", file=sys.stderr)
                        sys.exit(2)
                    uid = found
                else:
                    uid = id_map[sel]

                payload = {"user_id": uid}

            # call admin assign endpoint
            url = f"/admin/cases/{args.case}/assign"
            r2 = client.post(url, json=payload)
            try:
                body = r2.json()
            except Exception:
                body = r2.text

            if 200 <= r2.status_code < 300:
                print("Success:")
                print(body)
                sys.exit(0)
            else:
                print(f"Failed ({r2.status_code}): {body}", file=sys.stderr)
                sys.exit(4)
    except httpx.RequestError as exc:
        print(f"Request error: {exc}", file=sys.stderr)
        sys.exit(5)


if __name__ == "__main__":
    main()
