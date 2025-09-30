from fastapi.responses import Response
from ..config import settings, ACCESS_EXPIRES, REFRESH_EXPIRES


def _cookie_params():
    # Only include the domain key when a non-empty COOKIE_DOMAIN is configured.
    params = dict(secure=settings.COOKIE_SECURE, httponly=True, samesite="lax")
    if settings.COOKIE_DOMAIN:
        params["domain"] = settings.COOKIE_DOMAIN
    return params


def set_auth_cookies(resp: Response, access: str, refresh: str):
    params = _cookie_params()
    resp.set_cookie("access_token", access, max_age=int(ACCESS_EXPIRES.total_seconds()), path="/", **params)  # pyright: ignore[reportArgumentType]
    resp.set_cookie("refresh_token", refresh, max_age=int(REFRESH_EXPIRES.total_seconds()), path="/auth/refresh", **params)  # type: ignore


def clear_auth_cookies(resp: Response):
    params = _cookie_params()
    resp.delete_cookie("access_token", path="/", **params)
    resp.delete_cookie("refresh_token", path="/auth/refresh", **params)
