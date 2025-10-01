from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from .config import settings

def _sanitize(url: str) -> str:
    """Remove password for safe logging."""
    if not isinstance(url, str):
        return url
    try:
        from urllib.parse import urlparse, urlunparse
        p = urlparse(url)
        if p.password:
            # rebuild netloc w/o password
            userinfo = p.username or ""
            if userinfo:
                userinfo += "@"
            host_port = p.hostname or ""
            if p.port:
                host_port += f":{p.port}"
            new_netloc = f"{userinfo}{host_port}"
            return urlunparse(p._replace(netloc=new_netloc))
    except Exception:
        return url
    return url

db_url = settings.APP_DATABASE_URL
if isinstance(db_url, str) and "@localhost" in db_url:
    # Extra defensive normalization in case validator didn't run (e.g., import ordering)
    db_url = db_url.replace("@localhost", "@127.0.0.1")
    # NOTE: not writing back to settings to keep settings object immutable-ish

engine = create_engine(db_url, pool_pre_ping=True)
try:
    print(f"[db] Using APP_DATABASE_URL={_sanitize(db_url)}")
except Exception:
    pass
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
