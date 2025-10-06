# server/core/tracing.py
import os
from contextlib import contextmanager
from typing import Optional, Dict, Any

# Prefer modern import path; keep fallback for older internal layout.
try:  # pragma: no cover - defensive import
    from langfuse import Langfuse  # type: ignore
except Exception:  # pragma: no cover
    try:
        from langfuse.client import Langfuse  # type: ignore
    except Exception:  # pragma: no cover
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


def _init_client() -> Optional[object]:
    """Create a singleton Langfuse client (lazy). Safe in multi-import scenarios.

    Env compatibility:
      - LANGFUSE_HOST (preferred) or LANGFUSE_URL
      - LANGFUSE_PUBLIC_KEY / LANGFUSE_SECRET_KEY
    """
    global _langfuse
    if _langfuse is not None:
        return _langfuse
    if Langfuse is None:
        return None
    host = (
        os.getenv("LANGFUSE_HOST")
        or os.getenv("LANGFUSE_URL")
        or "http://localhost:3030"
    )
    pk = os.getenv("LANGFUSE_PUBLIC_KEY")
    sk = os.getenv("LANGFUSE_SECRET_KEY")
    if not (pk and sk):
        # Keys absent -> disable silently (common in dev without observability)
        return None
    try:
        _langfuse = Langfuse(host=host, public_key=pk, secret_key=sk)
    except Exception as e:  # pragma: no cover
        print(f"[langfuse] init failed, disabling tracing: {e}")
        _langfuse = None
    return _langfuse


def client() -> Optional[object]:
    return _init_client()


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


def record_generation(
    span,
    *,
    model: str,
    input_text: str,
    output_text: str,
    provider: str = "openai",
    metadata: Optional[Dict[str, Any]] = None,
):
    """Record an LLM generation on a span with backward compatibility.

    Newer Langfuse SDKs (v2) expect input=/output= fields. Older versions
    may still accept prompt=/completion=. We attempt the modern signature
    first then fall back silently.
    """
    if not span:
        return
    meta = {"provider": provider}
    if metadata:
        meta.update(metadata)
    try:  # Modern API
        span.generation(
            name="llm_generation",
            model=model or "unknown",
            input=(input_text or ""),
            output=(output_text or ""),
            metadata=meta,
        )
    except TypeError:  # Fallback to deprecated prompt/completion naming
        try:
            span.generation(
                name="llm_generation",
                model=model or "unknown",
                prompt=(input_text or ""),
                completion=(output_text or ""),
                metadata=meta,
            )
        except Exception:  # pragma: no cover
            pass
    except Exception:  # pragma: no cover
        pass


def flush():  # optional; call on shutdown to ensure background sender drains
    try:
        lf = client()
        if lf and hasattr(lf, "flush"):
            lf.flush()
    except Exception:  # pragma: no cover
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
