# server/core/tracing.py
import os
from contextlib import contextmanager
from typing import Optional, Dict, Any
from langfuse.client import Langfuse

_langfuse = Langfuse(
    host=os.getenv("LANGFUSE_HOST", "http://localhost:3030"),
    public_key=os.getenv("LANGFUSE_PUBLIC_KEY"),
    secret_key=os.getenv("LANGFUSE_SECRET_KEY"),
)

def client() -> Langfuse:
    return _langfuse

@contextmanager
def trace_ctx(name: str, tags: Optional[list[str]] = None, metadata: Optional[Dict[str, Any]] = None):
    lf = client()
    trace = lf.trace(name=name, tags=tags or [], metadata=metadata or {})
    try:
        yield trace
        trace.update(status="success")
    except Exception as e:
        trace.update(status="error", metadata={"error": str(e)})
        raise

@contextmanager
def span_ctx(trace, name: str, input: Optional[Dict[str, Any]] = None, tags: Optional[list[str]] = None):
    span = trace.span(name=name, input=input or {}, tags=tags or [])
    try:
        yield span
        span.update(status="success")
    except Exception as e:
        span.update(status="error", metadata={"error": str(e)})
        raise

def record_generation(span, model: str, prompt: str, completion: str, provider: str = "openai"):
    # Works for both OpenAI & Ollama (provider label only)
    span.generation(
        name="llm_generation",
        model=model or "heuristic",
        prompt=prompt,
        completion=completion,
        metadata={"provider": provider},
    )

def record_score(trace, name: str, value: float, comment: str = "", data: Optional[Dict[str, Any]] = None):
    trace.score(
        name=name,
        value=value,
        comment=comment or "",
        data=data or {},
    )
