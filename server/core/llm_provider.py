# server/core/llm_provider.py
"""
Streaming LLM provider with **non-invasive** Langfuse tracing.
- Public API (unchanged):
    async def stream_tokens(provider, model, task, case, user_message) -> AsyncGenerator[str, None]
    async def generate_text(provider, model, task, case, user_message) -> str

- Providers: OpenAI, Ollama, Heuristic
- Adds Langfuse generation logging without changing outward behavior.

Env:
  # Langfuse (optional)
  LANGFUSE_HOST=http://localhost:3030
  LANGFUSE_PUBLIC_KEY=pk_...
  LANGFUSE_SECRET_KEY=sk_...

  # Providers
  OPENAI_API_KEY=...
  OPENAI_BASE=https://api.openai.com/v1        # optional
  OLLAMA_HOST=http://localhost:11434           # optional
"""
from __future__ import annotations

import os
import json
import hashlib
import time
from pathlib import Path
import httpx
from typing import Dict, Optional, AsyncGenerator, List, Any

from .prompts import build_messages
from .heuristics import run_task
from .cache import compute_key, canonicalize, read_cache, write_cache

MAX_LOG_CHARS = int(os.getenv("LANGFUSE_MAX_LOG_CHARS", "16000"))

# ---- Provider endpoints ----
OPENAI_BASE = os.environ.get("OPENAI_BASE", "https://api.openai.com/v1")
OLLAMA_HOST = os.environ.get("OLLAMA_HOST", "http://localhost:11434")

# TLS verification controls - useful in dev when a corporate proxy or self-signed
# cert is intercepting traffic. Prefer providing a CA bundle via OPENAI_CA_BUNDLE
# but allow disabling verification with OPENAI_VERIFY=false (not recommended for prod).
#
# Usage:
#  OPENAI_VERIFY=true|false        # boolean toggle (default: true)
#  OPENAI_CA_BUNDLE=/path/to/ca.pem # path to PEM file to trust (preferred over disable)
OPENAI_VERIFY_ENV = os.getenv("OPENAI_VERIFY", "true").lower()
OPENAI_VERIFY = OPENAI_VERIFY_ENV in ("1", "true", "yes")
OPENAI_CA_BUNDLE = os.getenv("OPENAI_CA_BUNDLE")

# Helper to compute httpx 'verify' argument. If OPENAI_CA_BUNDLE is set we use the
# path (so httpx will load that CA bundle). Otherwise use the boolean toggle.
def _httpx_verify_value() -> bool | str:
    if OPENAI_CA_BUNDLE:
        return OPENAI_CA_BUNDLE
    return OPENAI_VERIFY
# Disk-backed cache for Ollama responses (optional)
LLM_CACHE_DIR = os.environ.get("LLM_CACHE_DIR", "/tmp/llm_cache")
LLM_CACHE_TTL = int(os.environ.get("LLM_CACHE_TTL", "3600"))  # seconds
Path(LLM_CACHE_DIR).mkdir(parents=True, exist_ok=True)

# ---- Langfuse (optional) ----
try:
    from langfuse import Langfuse  # type: ignore
except Exception:
    Langfuse = None  # type: ignore


def _lf_safe_generation(
    span, *, model: str, input_text: str, output_text: str, metadata: dict
):
    try:
        if not span:
            return
        span.generation(
            name="llm_generation",
            model=(model or "unknown"),
            input=(input_text or "")[:MAX_LOG_CHARS],
            output=(output_text or "")[:MAX_LOG_CHARS],
            metadata=metadata or {},
        )
        span.update(status="success")
    except Exception as e:
        # Don’t crash the request; just note it in logs
        print(f"[langfuse] generation log failed: {e}")
        try:
            span.update(status="error", metadata={"langfuse_error": str(e)})
        except Exception:
            pass


def _langfuse_client() -> Optional[Any]:
    if Langfuse is None:
        return None
    host = os.getenv("LANGFUSE_HOST")
    pk = os.getenv("LANGFUSE_PUBLIC_KEY")
    sk = os.getenv("LANGFUSE_SECRET_KEY")
    if not (host and pk and sk):
        return None
    try:
        return Langfuse(host=host, public_key=pk, secret_key=sk)
    except Exception:
        return None


class ProviderError(Exception): ...


def _heuristic(task: str, case: Dict, user_message: str) -> str:
    return run_task(task, case)


# ---------------------------
# OpenAI: chat.completions SSE
# ---------------------------
async def _openai_stream(
    model: str, task: str, case: Dict, user_message: str, history: list | None = None, greeted: bool | None = None
) -> AsyncGenerator[str, None]:
    """
    Streams tokens from OpenAI Chat Completions API.
    Yields incremental delta strings.
    """
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        raise ProviderError("OPENAI_API_KEY not set")
    url = f"{OPENAI_BASE.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    # Default to temp 0 for deterministic behavior; only cache when temp==0
    temperature = 0
    payload = {
        "model": model,
        "messages": build_messages(task, case, user_message, history, greeted),
        "temperature": temperature,
        "stream": True,
    }

    # Only attempt cache when temperature == 0
    try:
        parts = {
            "provider": "openai",
            "url": url,
            "payload": payload,
            "history": canonicalize(history or []),
            "greeted": bool(greeted),
        }
        key = compute_key(parts)
    except Exception:
        key = hashlib.sha256(str((url, payload)).encode("utf-8")).hexdigest()

    if temperature == 0:
        cached = read_cache(key)
        if cached:
            yield json.dumps({"cache_hit": True})
            for c in cached.get("chunks", []):
                yield c
            return

    async with httpx.AsyncClient(timeout=120.0, verify=_httpx_verify_value()) as client:
        try:
            async with client.stream("POST", url, headers=headers, json=payload) as r:
                r.raise_for_status()
                async for line in r.aiter_lines():
                    if not line:
                        continue
                    data = line[6:] if line.startswith("data: ") else line
                    if data.strip() == "[DONE]":
                        break
                    try:
                        obj = json.loads(data)
                        delta = obj["choices"][0]["delta"].get("content")
                        if delta:
                            yield delta
                    except Exception:
                        # ignore keepalives / partials but continue streaming
                        continue
        except Exception as e:
            # Surface an explicit JSON error token so the frontend can show it
            err = str(e)
            print(f"[llm_provider] openai stream error: {err}")
            try:
                yield json.dumps({"error": "openai_stream_failed", "detail": err})
            except Exception:
                yield f"openai_stream_failed: {err}"
            return

    # Persist cache when appropriate (best-effort)
    try:
        # Note: the caller will buffer the completion chunks and we only have streaming here.
        # We'll let the outer stream_tokens write the cache based on buffered chunks.
        pass
    except Exception:
        pass


# ---------------------------
# Ollama: OpenAI-compatible SSE
# ---------------------------
async def _ollama_stream(
    model: str, task: str, case: Dict, user_message: str, history: list | None = None, greeted: bool | None = None
) -> AsyncGenerator[str, None]:
    """
    Streams tokens from Ollama's OpenAI-compatible /v1/chat/completions endpoint.
    Requires Ollama >= 0.1.38 with compatibility enabled.
    """
    model = model or "llama3:8b"
    url = f"{OLLAMA_HOST.rstrip('/')}/v1/chat/completions"
    headers = {"Content-Type": "application/json"}
    payload = {
        "model": model,
        "messages": build_messages(task, case, user_message, history, greeted),
        "stream": True,
        "temperature": 0,
    }

    # Compute a canonical cache key for this request (provider-agnostic)
    try:
        parts = {
            "provider": "ollama",
            "url": url,
            "payload": payload,
            "history": canonicalize(history or []),
            "greeted": bool(greeted),
        }
        key = compute_key(parts)
    except Exception:
        key = hashlib.sha256(str((url, payload)).encode("utf-8")).hexdigest()

    # Check central cache
    cached = read_cache(key)
    if cached:
        # yield a small meta token indicating cache-hit; sse_wrap will wrap it as JSON token
        yield json.dumps({"cache_hit": True})
        for c in cached.get("chunks", []):
            yield c
        return

    # Not cached: stream from Ollama and buffer chunks
    completion_chunks: List[str] = []
    async with httpx.AsyncClient(timeout=300.0, verify=_httpx_verify_value()) as client:
        async with client.stream("POST", url, headers=headers, json=payload) as r:
            r.raise_for_status()
            async for line in r.aiter_lines():
                if not line:
                    continue
                data = line[6:] if line.startswith("data: ") else line
                if data.strip() == "[DONE]":
                    break
                try:
                    obj = json.loads(data)
                    delta = obj["choices"][0]["delta"].get("content")
                    if delta:
                        completion_chunks.append(delta)
                        yield delta
                except Exception:
                    continue

    # Persist cache atomically (best effort)
    try:
        write_cache(key, completion_chunks, meta={"provider": "ollama", "model": model})
    except Exception:
        pass


# ---------------------------
# Public API (unchanged)
# ---------------------------
async def stream_tokens(
    provider: str,
    model: str,
    task: str,
    case: Dict,
    user_message: str,
    history: list | None = None,
    greeted: bool | None = None,
) -> AsyncGenerator[str, None]:
    """
    Primary entry point used by the app.
    - Yields tokens exactly as before.
    - Additionally buffers the full completion to record a Langfuse generation at the end.
    - On any exception, falls back to heuristic (unchanged behavior), and still records to Langfuse.
    """
    lf = _langfuse_client()
    completion_chunks: List[str] = []
    try:
        prompt_preview = json.dumps(build_messages(task, case, user_message, history, greeted))[:8000]
    except Exception:
        prompt_preview = (
            f"{task}:{case.get('txn_id')}" if isinstance(case, dict) else str(task)
        )

    async def _yield_and_buffer(agen):
        async for tok in agen:
            completion_chunks.append(tok)
            yield tok

    try:
        # Build canonical parts for cache key so we can write cached chunks after success
        try:
            parts_for_key = {
                "provider": provider,
                "model": model,
                "task": task,
                "messages": build_messages(task, case, user_message, history, greeted),
                "history": canonicalize(history or []),
                "greeted": bool(greeted),
            }
            cache_key = compute_key(parts_for_key)
        except Exception:
            cache_key = hashlib.sha256(str((provider, model, task)).encode("utf-8")).hexdigest()

        if provider == "openai":
            async for tok in _yield_and_buffer(
                _openai_stream(model, task, case, user_message, history, greeted)
            ):
                yield tok
            full = "".join(completion_chunks)
            if lf:
                # Prefer alert_id for tracing; keep case_id in metadata for compatibility
                id_for_meta = case.get('alert_id') or case.get('case_id')
                t = lf.trace(
                    name=f"{provider}:{task}",
                    tags=["llm", f"alert:{id_for_meta}"],
                    metadata={"alert_id": case.get("alert_id"), "case_id": case.get("case_id")},
                )
                s = t.span(
                    name="generation",
                    input={"provider": provider, "model": model, "task": task},
                )
                # v2 client: use input/output, not prompt/completion
                _lf_safe_generation(
                    s,
                    model=model,
                    input_text=prompt_preview or "",
                    output_text=full,
                    metadata={"provider": provider},
                )
                s.update(status="success")
                t.update(status="success")
            # Persist cache for deterministic responses (best-effort)
            try:
                # Only cache when temperature deterministic; we used 0 for OpenAI streams above
                write_cache(cache_key, completion_chunks, meta={"provider": provider, "model": model})
            except Exception:
                pass
        elif provider == "ollama":
            async for tok in _yield_and_buffer(
                _ollama_stream(model, task, case, user_message, history, greeted)
            ):
                yield tok
            full = "".join(completion_chunks)
            if lf:
                id_for_meta = case.get('alert_id') or case.get('case_id')
                t = lf.trace(
                    name=f"{provider}:{task}",
                    tags=["llm", f"alert:{id_for_meta}"],
                    metadata={"alert_id": case.get("alert_id"), "case_id": case.get("case_id")},
                )
                s = t.span(
                    name="generation",
                    input={"provider": provider, "model": model, "task": task},
                )
                # v2 client: use input/output, not prompt/completion
                _lf_safe_generation(
                    s,
                    model=model,
                    input_text=prompt_preview or "",
                    output_text=full,
                    metadata={"provider": provider},
                )
                s.update(status="success")
                t.update(status="success")
            try:
                write_cache(cache_key, completion_chunks, meta={"provider": provider, "model": model})
            except Exception:
                pass
        else:
            full = _heuristic(task, case, user_message)
            for tok in full.split():
                chunk = tok + " "
                completion_chunks.append(chunk)
                yield chunk
            if lf:
                id_for_meta = case.get('alert_id') or case.get('case_id')
                t = lf.trace(
                    name=f"heuristic:{task}",
                    tags=["heuristic", f"alert:{id_for_meta}"],
                    metadata={"alert_id": case.get("alert_id"), "case_id": case.get("case_id")},
                )
                s = t.span(
                    name="generation",
                    input={"provider": "heuristic", "model": "heuristic", "task": task},
                )
                # v2 client: use input/output, not prompt/completion
                _lf_safe_generation(
                    s,
                    model=model,
                    input_text=prompt_preview or "",
                    output_text=full,
                    metadata={"provider": provider},
                )
                s.update(status="success")
                t.update(status="success")
    except Exception:
        # Preserve original fallback behavior
        full = _heuristic(task, case, user_message)
        for tok in full.split():
            chunk = tok + " "
            completion_chunks.append(chunk)
            yield chunk
        if lf:
            id_for_meta = case.get('alert_id') or case.get('case_id')
            t = lf.trace(
                name=f"{provider or 'unknown'}:{task}:fallback",
                tags=["fallback", f"alert:{id_for_meta}"],
                metadata={"alert_id": case.get("alert_id"), "case_id": case.get("case_id")},
            )
            s = t.span(
                name="generation",
                input={
                    "provider": provider or "unknown",
                    "model": model or "unknown",
                    "task": task,
                    "fallback": True,
                },
            )
            # v2 client: use input/output, not prompt/completion
            _lf_safe_generation(
                s,
                model=model,
                input_text=prompt_preview or "",
                output_text=full,
                metadata={"provider": provider},
            )
            s.update(status="error")
            t.update(status="error")


async def generate_text(
    provider: str,
    model: str,
    task: str,
    case: Dict,
    user_message: str,
    history: list | None = None,
    greeted: bool | None = None,
) -> str:
    """
    Convenience wrapper that **preserves your original API**:
    Collects the full text by consuming `stream_tokens(...)` and returns it.
    """
    chunks: List[str] = []
    async for tok in stream_tokens(provider, model, task, case, user_message, history, greeted):
        chunks.append(tok)
    return "".join(chunks)
