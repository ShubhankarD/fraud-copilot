# server/core/tracing.py
import os
from contextlib import contextmanager
from typing import Optional, Dict, Any

try:
    from langfuse.client import Langfuse
except Exception:
    Langfuse = None  # type: ignore


class _NoopSpan:
    def __init__(self, *a, **kw):
        pass

    def update(self, *a, **kw):
        return None

    def generation(self, *a, **kw):
        return None


class _NoopTrace:
    def __init__(self, *a, **kw):
        pass

    def update(self, *a, **kw):
        return None

    def span(self, *a, **kw):
        return _NoopSpan()

    def score(self, *a, **kw):
        return None


_langfuse = None
if Langfuse is not None:
    try:
        _langfuse = Langfuse(
            host=os.getenv("LANGFUSE_HOST", "http://localhost:3030"),
            public_key=os.getenv("LANGFUSE_PUBLIC_KEY"),
            secret_key=os.getenv("LANGFUSE_SECRET_KEY"),
        )
    except Exception as e:
        # Don't crash the app if Langfuse is unavailable; use no-op fallback.
        print(f"[langfuse] init failed, disabling tracing: {e}")
        _langfuse = None


def client() -> Optional[object]:
    return _langfuse


@contextmanager
def trace_ctx(name: str, tags: Optional[list[str]] = None, metadata: Optional[Dict[str, Any]] = None):
    lf = client()
    if lf:
        trace = lf.trace(name=name, tags=tags or [], metadata=metadata or {})
        try:
            yield trace
            trace.update(status="success")
        except Exception as e:
            try:
                trace.update(status="error", metadata={"error": str(e)})
            except Exception:
                pass
            raise
    else:
        # No-op trace for environments without Langfuse
        trace = _NoopTrace()
        try:
            yield trace
        except Exception:
            raise


@contextmanager
def span_ctx(trace, name: str, input: Optional[Dict[str, Any]] = None, tags: Optional[list[str]] = None):
    try:
        span = trace.span(name=name, input=input or {}, tags=tags or [])
        try:
            yield span
            span.update(status="success")
        except Exception as e:
            try:
                span.update(status="error", metadata={"error": str(e)})
            except Exception:
                pass
            raise
    except Exception:
        # If trace is a noop or span fails, yield a noop span
        span = _NoopSpan()
        try:
            yield span
        except Exception:
            raise


def record_generation(span, model: str, prompt: str, completion: str, provider: str = "openai"):
    try:
        span.generation(
            name="llm_generation",
            model=model or "heuristic",
            prompt=prompt,
            completion=completion,
            metadata={"provider": provider},
        )
    except Exception:
        # ignore logging errors
        pass


def record_score(trace, name: str, value: float, comment: str = "", data: Optional[Dict[str, Any]] = None):
    try:
        trace.score(
            name=name,
            value=value,
            comment=comment or "",
            data=data or {},
        )
    except Exception:
        # ignore logging errors
        pass
