# server/auth/routes.py
from fastapi import APIRouter, Depends, Response, Request, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
import os

from ..db import get_db
from ..config import settings, RESET_EXPIRES
from .models import AuthUser as User, AuthSession as Sess, PasswordReset, Role
from .security import (
    hash_password,
    verify_password,
    new_token,
    sha256,
    make_access_token,
    decode_token,
)
from .schemas import RegisterIn, LoginIn, MeOut, RequestResetIn, ResetIn, SessionOut
from .cookies import set_auth_cookies, clear_auth_cookies
from ..mail import send_password_reset_email
from ..core import cases as case_store

router = APIRouter(prefix="/auth", tags=["auth"])


def _ensure_aware(dt: datetime | None) -> datetime | None:
    """Return a timezone-aware datetime in UTC for comparison.

    If dt is None, returns None. If dt.tzinfo is None (naive), assume UTC and attach tzinfo.
    """
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _get_current_user(request: Request, db: Session) -> tuple[User, Sess]:
    access = request.cookies.get("access_token")
    if not access:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing access token"
        )
    payload = decode_token(access)
    try:
        user_id = int(payload["sub"])
        sid = int(payload["sid"])
    except (KeyError, ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload"
        )
    user = db.get(User, user_id)
    sess = db.get(Sess, sid)
    # `sess` is a SQLAlchemy object; avoid using truthiness on column attributes.
    now_ts = datetime.now(timezone.utc).timestamp()
    sess_expires_dt = _ensure_aware(getattr(sess, "expires_at", None)) if sess is not None else None
    sess_expires_ts = sess_expires_dt.timestamp() if sess_expires_dt is not None else None
    if user is None or sess is None or (getattr(sess, "revoked_at", None) is not None) or (sess_expires_ts is not None and sess_expires_ts < now_ts):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session"
        )
    return user, sess


def _signup_enabled():
    return bool(settings.ENABLE_SIGNUP)


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, response: Response, db: Session = Depends(get_db)):
    """
    Register a new user account.
    Disabled unless ENABLE_SIGNUP=true is set in environment.
    """
    if not settings.ENABLE_SIGNUP:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sign up is currently disabled",
        )

    email = body.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    user = User(email=email, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    db.refresh(user)

    refresh = new_token(48)
    sess = Sess(
        user_id=user.id,
        refresh_token_hash=sha256(refresh),
        user_agent="register",
        ip="",
    expires_at=datetime.now(timezone.utc) + timedelta(days=30),
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)

    access = make_access_token(user.id, sess.id)
    set_auth_cookies(response, access, refresh)
    return {"ok": True, "user_id": user.id, "session_id": sess.id}


@router.post("/login")
def login(
    body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)
):
    email = body.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials"
        )

    refresh = new_token(48)
    sess = Sess(
        user_id=user.id,
        refresh_token_hash=sha256(refresh),
        user_agent=(request.headers.get("user-agent") or "")[:250],
        ip=(request.client.host if request.client else None),
        expires_at=datetime.now(timezone.utc) + timedelta(days=30),
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)

    access = make_access_token(user.id, sess.id)
    set_auth_cookies(response, access, refresh)
    return {"ok": True, "session_id": sess.id}


@router.post("/refresh")
def refresh_token(request: Request, response: Response, db: Session = Depends(get_db)):
    refresh = request.cookies.get("refresh_token")
    if not refresh:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing refresh token"
        )

    sess = db.query(Sess).filter(Sess.refresh_token_hash == sha256(refresh)).first()
    now_ts = datetime.now(timezone.utc).timestamp()
    sess_expires_dt = _ensure_aware(getattr(sess, "expires_at", None)) if sess is not None else None
    sess_expires_ts = sess_expires_dt.timestamp() if sess_expires_dt is not None else None
    if sess is None or (getattr(sess, "revoked_at", None) is not None) or (sess_expires_ts is not None and sess_expires_ts < now_ts):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh"
        )

    # rotate refresh & set new cookies
    access = make_access_token(sess.user_id, sess.id)
    new_refresh = new_token(48)
    sess.refresh_token_hash = sha256(new_refresh)
    db.commit()
    set_auth_cookies(response, access, new_refresh)
    return {"ok": True}


@router.post("/logout")
def logout(response: Response, request: Request, db: Session = Depends(get_db)):
    refresh = request.cookies.get("refresh_token")
    if refresh:
        sess = db.query(Sess).filter(Sess.refresh_token_hash == sha256(refresh)).first()
        if sess is not None and getattr(sess, "revoked_at", None) is None:
            sess.revoked_at = datetime.now(timezone.utc)
            db.commit()
    clear_auth_cookies(response)
    return {"ok": True}


@router.post("/logout-all")
def logout_all(request: Request, response: Response, db: Session = Depends(get_db)):
    user, _ = _get_current_user(request, db)
    db.query(Sess).filter(Sess.user_id == user.id, Sess.revoked_at.is_(None)).update(
        {"revoked_at": datetime.now(timezone.utc)}
    )
    db.commit()
    clear_auth_cookies(response)
    return {"ok": True}


@router.get("/me", response_model=MeOut)
def me(request: Request, db: Session = Depends(get_db)):
    user, _ = _get_current_user(request, db)
    roles = [r.name for r in getattr(user, "roles", [])]
    return MeOut(id=user.id, email=user.email, roles=roles)


@router.get("/sessions", response_model=list[SessionOut])
def list_sessions(request: Request, db: Session = Depends(get_db)):
    user, _ = _get_current_user(request, db)
    rows = (
        db.query(Sess)
        .filter(Sess.user_id == user.id)
        .order_by(Sess.created_at.desc())
        .all()
    )
    now_ts = datetime.now(timezone.utc).timestamp()
    return [
        SessionOut(
            id=s.id,
            created_at=_ensure_aware(s.created_at).isoformat() if s.created_at is not None else None,
            expires_at=_ensure_aware(s.expires_at).isoformat() if s.expires_at is not None else None,
            ip=s.ip,
            user_agent=s.user_agent,
            is_active=(getattr(s, "revoked_at", None) is None and (_ensure_aware(s.expires_at) is not None and _ensure_aware(s.expires_at).timestamp() > now_ts)),
        )
        for s in rows
    ]


@router.get("/my-cases-count")
def my_cases_count(request: Request, db: Session = Depends(get_db)):
    """Return the number of cases assigned to the current user."""
    user, _ = _get_current_user(request, db)
    try:
        n = case_store.get_cases_count_for_user(user.id)
    except Exception:
        n = 0
    return {"count": n}


@router.post("/request-reset")
def request_reset(body: RequestResetIn, db: Session = Depends(get_db)):
    email = body.email.lower().strip()
    user = db.query(User).filter(User.email == email).first()
    # do not reveal existence
    if not user:
        return {"ok": True}
    token = new_token(48)
    pr = PasswordReset(
        user_id=user.id,
        token_hash=sha256(token),
        expires_at=(datetime.now(timezone.utc) + RESET_EXPIRES),
    )
    db.add(pr)
    db.commit()
    link = f"{settings.APP_BASE_URL}/reset/{token}"
    send_password_reset_email(user.email, link)
    return {"ok": True}


@router.post("/reset")
def reset_password(body: ResetIn, response: Response, db: Session = Depends(get_db)):
    pr = (
        db.query(PasswordReset)
        .filter(PasswordReset.token_hash == sha256(body.token))
        .first()
    )
    if not pr or pr.used_at or (_ensure_aware(pr.expires_at) is not None and _ensure_aware(pr.expires_at) < datetime.now(timezone.utc)): # type: ignore
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired token"
        )

    user = db.get(User, pr.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired token"
        )
    user.password_hash = hash_password(body.new_password)  # type: ignore
    pr.used_at = datetime.now(timezone.utc)  # type: ignore

    # revoke all sessions after password reset
    db.query(Sess).filter(Sess.user_id == user.id, Sess.revoked_at.is_(None)).update(
        {"revoked_at": datetime.now(timezone.utc)}
    )
    db.commit()
    clear_auth_cookies(response)
    return {"ok": True}
