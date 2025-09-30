# server/auth/security.py
import secrets, hashlib
from datetime import datetime, timezone
from jose import jwt, JWTError
from passlib.hash import argon2
from fastapi import HTTPException, status, Request
from ..config import settings, ACCESS_EXPIRES

def hash_password(pw: str) -> str:
    return argon2.using(rounds=3).hash(pw)

def verify_password(pw: str, hashed: str) -> bool:
    return argon2.verify(pw, hashed)

def new_token(length=64) -> str:
    return secrets.token_urlsafe(length)

def sha256(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()

def _unwrap_secret(v):
    """Return plain str/bytes from Pydantic SecretStr/SecretBytes or pass-through if already str/bytes."""
    if v is None:
        return None
    getv = getattr(v, "get_secret_value", None)
    if callable(getv):
        return getv()
    return v

def _signing_key() -> str | bytes:
    key = _unwrap_secret(getattr(settings, "JWT_SECRET", None))
    if not isinstance(key, (str, bytes)):
        raise RuntimeError("JWT_SECRET must be a str/bytes for HS* algorithms.")
    return key

def make_access_token(user_id: int, session_id: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "sid": str(session_id),
        "iat": int(now.timestamp()),
        "exp": int((now + ACCESS_EXPIRES).timestamp()),
        "typ": "access",
    }
    return jwt.encode(payload, _signing_key(), algorithm=str(settings.JWT_ALG))

def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, _signing_key(), algorithms=[str(settings.JWT_ALG)])
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")


def user_has_role(user, role_name: str) -> bool:
    # user.roles is a relationship; check for matching role name
    return any(getattr(r, "name", None) == role_name for r in getattr(user, "roles", []))


def require_roles(*role_names: str):
    from fastapi import Depends
    from ..db import get_db
    from .routes import _get_current_user

    def _dep(request: Request, db=Depends(get_db)):
        # request must be typed as `Request` so FastAPI injects the request object
        # otherwise FastAPI will treat it as a query parameter and return a 422
        user, _ = _get_current_user(request, db)
        for rn in role_names:
            if user_has_role(user, rn):
                return user
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient role")

    return _dep
