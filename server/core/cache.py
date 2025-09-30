import json
import hashlib
import os
import time
from pathlib import Path
from typing import Any, Optional

# Configuration
CACHE_DIR = Path(os.getenv("LLM_CACHE_DIR", "/tmp/llm_cache"))
CACHE_TTL = int(os.getenv("LLM_CACHE_TTL", "3600"))
CACHE_FORCE = bool(int(os.getenv("LLM_CACHE_FORCE", "0")))

CACHE_DIR.mkdir(parents=True, exist_ok=True)


def canonicalize(obj: Any) -> str:
    try:
        return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"), default=str)
    except Exception:
        return str(obj)


def compute_key(parts: dict) -> str:
    s = canonicalize(parts)
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def cache_path(key: str) -> Path:
    return CACHE_DIR / f"llm_{key}.json"


def read_cache(key: str) -> Optional[dict]:
    p = cache_path(key)
    if not p.exists():
        return None
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        ts = data.get("ts", 0)
        if (time.time() - ts) > CACHE_TTL:
            try:
                p.unlink()
            except Exception:
                pass
            return None
        return data
    except Exception:
        return None


def write_cache(key: str, chunks: list, meta: dict | None = None) -> None:
    p = cache_path(key)
    tmp = p.with_suffix(".tmp")
    try:
        tmp.write_text(json.dumps({"chunks": chunks, "ts": time.time(), "meta": meta or {}}, ensure_ascii=False), encoding="utf-8")
        tmp.replace(p)
    except Exception:
        try:
            tmp.unlink()
        except Exception:
            pass
