# main.py
import os
import io
import re
import json
import base64
from typing import Optional, List, Literal, Dict
from fastapi import FastAPI, UploadFile, File, Query, Request, Depends
from sqlalchemy.orm import Session
from .db import get_db
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from pydantic import BaseModel
from dotenv import load_dotenv, find_dotenv
load_dotenv(find_dotenv(), override=False)
from .core import cases as case_store
from .core import prompts as core_prompts
from .core.llm_provider import generate_text, stream_tokens
from .core.streaming import sse_wrap
from .core.tracing import trace_ctx, span_ctx, record_score, flush as tracing_flush  # new
from .core.logging_utils import debug, info, warn, error
from .core import heuristics as heuristics
# --- Auth backend integration (new) ---
from .config import settings
from .db import Base, engine
from .auth import routes as auth_routes
from .auth import admin_routes as admin_routes
from .auth.routes import _get_current_user
from .auth.security import require_roles
from .auth.models import AuthUser
from pathlib import Path



app = FastAPI(title="Fraud Analyst Copilot")

# Ensure DB tables exist (safe idempotent call)
Base.metadata.create_all(engine)

@app.on_event("startup")
def _check_env():
    has_key = bool(os.getenv("OPENAI_API_KEY"))
    print(f"[server] OPENAI_API_KEY present: {has_key}")


@app.on_event("shutdown")
def _flush_tracing():  # ensure any buffered Langfuse data is sent
    try:
        tracing_flush()
        print("[server] tracing flushed")
    except Exception:
        pass

CORS_ORIGINS = os.environ.get("CORS_ORIGINS", "http://localhost:3001")
origins = [o.strip() for o in CORS_ORIGINS.split(",") if o.strip()]
# Ensure common local dev origins are allowed to avoid sporadic preflight 400s
# (Next.js sometimes runs on :3000 or :3001). This is safe for local dev only.
for dev_origin in ("http://localhost:3000", "http://localhost:3001"):
    if dev_origin not in origins:
        origins.append(dev_origin)
print(f"[server] CORS allowed origins: {origins}")
from urllib.parse import urlparse

# Add 127.0.0.1 equivalents for localhost origins (and vice-versa) to handle
# dev servers that use either host. This avoids CORS mismatch when frontend is
# accessed as http://127.0.0.1:3001 but server only allowed http://localhost:3001.
extra = []
for o in origins:
    try:
        p = urlparse(o)
        host = p.hostname
        scheme = p.scheme or "http"
        port = p.port
        if host == "localhost":
            alt = f"{scheme}://127.0.0.1" + (f":{port}" if port else "")
        elif host == "127.0.0.1":
            alt = f"{scheme}://localhost" + (f":{port}" if port else "")
        else:
            alt = None
        if alt and alt not in origins:
            extra.append(alt)
    except Exception:
        continue
if extra:
    origins.extend(extra)
    print(f"[server] Added CORS equivalents: {extra}")
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins or [str(settings.APP_BASE_URL)],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 👇 mount all /auth endpoints
app.include_router(auth_routes.router)
# admin endpoints for role management
app.include_router(admin_routes.router)

# ---------- Task labels & helpers ----------
TASK_LABELS: Dict[str, str] = {
    "summarize": "Summarize Case",
    "next_best_action": "Next Best Action",
    "explain_score": "Explain Score",
    "draft_sar": "Draft SAR",
    "compliance_checklist": "Compliance Checklist",
    "free_chat": "Chat",
}

def _human_task_label(task: str, override: Optional[str] = None) -> str:
    if override and override.strip():
        return override.strip()
    return TASK_LABELS.get(task) or task.replace("_", " ").title()


def _format_case_context(row: dict) -> str:
    return (
        f"Alert ID: {row.get('alert_id') or row.get('case_id')}\n"
        f"Case ID: {row.get('case_id')}\n"
        f"Product: {row.get('product')}\n"
        f"Merchant: {row.get('merchant')}\n"
        f"Amount USD: {row.get('amount_usd')}\n"
        f"Timestamp: {row.get('timestamp')}\n"
    )

class HistoryItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str

def _compose_prompt(task: str, label: str, row: dict,
                    history: List[HistoryItem], user_message: str) -> str:
    """
    Compose a single prompt string from system prompt, case context,
    prior turns, and the current user message. Keeps provider signatures unchanged.
    """
    case_ctx = _format_case_context(row)
    if task == "free_chat":
        task_preamble = (
            f"(You are chatting informally with the analyst about Case {row.get('case_id')}. "
            f"Respond conversationally; if they ask about the case, use the context below. "
            f"Do not force a summary.)"
        )
        user_header = ""
    else:
        task_preamble = f"Task: {label}. Focus on {label.lower()} for the case below."
        user_header = f"## {label} for Case {row.get('case_id')}\n\n"

    hist_lines: List[str] = []
    for h in history or []:
        role = "User" if h.role == "user" else "Assistant"
        content = (h.content or "").strip()
        if content:
            hist_lines.append(f"{role}: {content}")
    history_block = "\n".join(hist_lines)

    # Detect if the assistant already issued a greeting earlier in the history.
    greeted_already = False
    try:
        for h in history or []:
            if h.role == "assistant" and h.content:
                if re.search(r"\b(hi|hello|hey|greetings|good\s+(morning|afternoon|evening))\b", h.content, re.I):
                    greeted_already = True
                    break
    except Exception:
        greeted_already = False

    blocks = [
        f"System: {core_prompts.SYSTEM_PROMPT}",
    ]

    # If a greeting already occurred earlier in the conversation, explicitly ask the model
    # not to repeat another greeting to avoid repeated salutations on every turn.
    if greeted_already:
        blocks.append("Note: do NOT include an additional greeting at the start of your response; a greeting has already occurred in this conversation.")

    blocks.extend([
        "Case Context:\n" + case_ctx,
        task_preamble,
    ])
    if history_block:
        blocks.append("Conversation so far:\n" + history_block)
    # Current user last
    blocks.append(f"{user_header}{(user_message or '').strip()}")

    # Join with blank lines to keep structure readable
    prompt = "\n\n".join([b for b in blocks if b.strip()])
    return prompt
# ------------------------------------------

# ---------- Request models ----------
class GenerateBody(BaseModel):
    provider: Optional[str] = "ollama"
    model: Optional[str] = ""
    task: str
    # Accept alert_id primarily; fall back to case_id for backwards compatibility
    alert_id: Optional[str] = None
    case_id: Optional[str] = None
    user_message: Optional[str] = ""
    task_label: Optional[str] = None
    history: Optional[List[HistoryItem]] = None
    greeted: Optional[bool] = None

class StreamBody(BaseModel):
    provider: Optional[str] = "ollama"
    model: Optional[str] = ""
    task: str = "free_chat"
    alert_id: Optional[str] = None
    case_id: Optional[str] = None
    user_message: Optional[str] = ""
    task_label: Optional[str] = None
    history: Optional[List[HistoryItem]] = None
    greeted: Optional[bool] = None
# ------------------------------------

@app.get("/health")
def health():
    return {"ok": True, "providers": ["ollama","openai"], "cases": len(case_store.load())}

@app.get("/cases")
def get_cases(product: Optional[str] = None, channel: Optional[str] = None, limit: int = 200):
    # Always prefer DB-backed alerts. If DB has no rows (fresh setup), seed
    # the DB from the CSV data file so UI callers (admin) always see DB data.
    rows = case_store.get_cases(product, channel, limit)
    if not rows:
        try:
            # Attempt to seed DB from the packaged CSV file. This will
            # populate the alerts table and return the same rows on the
            # next call.
            case_store.replace_with_csv(case_store.DATA_PATH)
            rows = case_store.get_cases(product, channel, limit)
        except Exception:
            # If seeding fails, fall back to whatever the in-memory loader
            # provides to avoid breaking the endpoint.
            try:
                rows = case_store.load().to_dict(orient='records')
            except Exception:
                rows = []
    return rows


@app.get("/cases/my")
def get_my_cases(request: Request, limit: int = 200, offset: int = 0, db: Session = Depends(get_db)):
    """Return cases assigned to current user."""
    user, _ = _get_current_user(request, db)
    return case_store.get_cases_for_user(int(getattr(user, 'id')), limit=limit, offset=offset)


@app.get("/insights")
def get_insights(request: Request, db: Session = Depends(get_db), limit: int = 200):
    """Return lightweight AI-driven insights for the current user's assigned cases.

    Uses existing heuristic helpers to generate short recommendations and counts.
    """
    user, _ = _get_current_user(request, db)
    rows = case_store.get_cases_for_user(int(getattr(user, 'id')), limit=limit)

    # Derived counts
    high_priority = 0
    unusual_patterns = 0
    suspicious_velocity = 0
    high_amount = 0
    suggestions = []

    # classify reasons that indicate unusual patterns
    unusual_reasons = {"IP_TOR", "GEO_HOP", "DEVICE_CHANGE", "NEW_DEVICE"}

    # Collect top cases by fraud_score for suggestions
    scored = []
    for r in rows:
        try:
            fs = float(r.get("fraud_score") or 0)
        except Exception:
            fs = 0.0
        scored.append((fs, r))
        rc = (r.get("reason_code") or "").upper()
        amt = float(r.get("amount_usd") or 0)
        if rc in unusual_reasons:
            unusual_patterns += 1
        if (r.get("prior_disputes") or 0) and int(r.get("prior_disputes") or 0) >= 3:
            suspicious_velocity += 1
        if amt >= 5000:
            high_amount += 1
        if fs >= 0.8:
            high_priority += 1

    scored.sort(key=lambda x: x[0], reverse=True)

    # Build suggestions for top 3 cases
    for fs, r in scored[:3]:
        title = f"Case {r.get('case_id')}: score {fs:.2f}"
        detail = heuristics.recommend(r)
        explain = heuristics.explain_score(r)
        suggestions.append({"case_id": r.get("case_id"), "title": title, "detail": detail, "explain": explain})

    insights = {
        "counts": {
            "total_assigned": len(rows),
            "high_priority": high_priority,
            "unusual_patterns": unusual_patterns,
            "suspicious_velocity": suspicious_velocity,
            "high_amount": high_amount,
        },
        "suggestions": suggestions,
    }
    return insights

# NOTE: upload endpoint moved into admin router (/admin/upload-cases). See server/auth/admin_routes.py
@app.post("/upload-cases")
async def upload_cases(file: UploadFile = File(...), db: Session = Depends(get_db), user: AuthUser = Depends(require_roles("admin"))):
    """Back-compat upload route (calls core.replace_with_csv).

    Accepts multipart file upload and persists rows into the alerts DB table.
    """
    content = await file.read()
    tmp = io.BytesIO(content)
    import pandas as pd
    df = pd.read_csv(tmp)
    tmp_path = Path('/tmp/upload_cases.csv')
    df.to_csv(tmp_path, index=False)
    uploader_id = getattr(user, 'id', None)
    n = case_store.replace_with_csv(tmp_path, default_assigned_to=uploader_id)
    return {"ok": True, "rows": n}

# ---------- Non-streaming with history ----------
@app.post("/generate")
async def generate(body: GenerateBody):
    # Prefer alert_id but fall back to case_id for backwards compatibility
    lookup_id = body.alert_id or body.case_id
    debug("endpoint.generate.start", task=body.task, provider=body.provider, model=body.model, lookup_id=lookup_id)
    row = case_store.get_case_by_id(lookup_id) if lookup_id else None
    if not row:
        warn("endpoint.generate.case_not_found", lookup_id=lookup_id)
        return JSONResponse({"error": "case not found"}, status_code=404)

    label = _human_task_label(body.task, body.task_label)
    prompt = _compose_prompt(body.task, label, row, body.history or [], body.user_message or "")

    # Route by task key; provider sees messages built from case + history + user intent
    result = await generate_text(
        body.provider or "heuristic",
        body.model or "",
        body.task,
        row,
        body.user_message or "",
        body.history or [],
        body.greeted,
    )
    debug("endpoint.generate.success", task=body.task, provider=body.provider, model=body.model, chars=len(result or ""))
    return {"text": result}

# ---------- Streaming with history (preferred: POST) ----------
@app.post("/stream")
async def stream_post(body: StreamBody):
    lookup_id = body.alert_id or body.case_id
    debug("endpoint.stream.start", task=body.task, provider=body.provider, model=body.model, lookup_id=lookup_id)
    row = case_store.get_case_by_id(lookup_id) if lookup_id else None
    if not row:
        warn("endpoint.stream.case_not_found", lookup_id=lookup_id)
        return JSONResponse({"error": "case not found"}, status_code=404)

    label = _human_task_label(body.task, body.task_label)
    prompt = _compose_prompt(body.task, label, row, body.history or [], body.user_message or "")

    async def agen():
        async for tok in stream_tokens(
            body.provider or "heuristic",
            body.model or "",
            body.task,
            row,
            body.user_message or "",
            body.history or [],
            body.greeted,
        ):
            yield tok
        # After streaming completes, offer suggested inline actions for summarize-like turns.
        try:
            if (body.task or "") in ("summarize", "free_chat"):
                # Small heuristic: suggest 'next_best_action' and 'explain_score'
                yield "\n{" + '"suggested_actions": ["next_best_action","explain_score"]' + "}"
            debug("endpoint.stream.complete", task=body.task, provider=body.provider, model=body.model)
        except Exception as exc:
            error("endpoint.stream.post_hook_error", detail=str(exc))

    return StreamingResponse(sse_wrap(agen()), media_type="text/event-stream")

# ---------- Back-compat: GET /stream with optional base64(history) ----------
@app.get("/stream")
async def stream_get(
    provider: str = "heuristic",
    model: str = "",
    task: str = "summarize",
    # Back-compat GET param is still named case_id; keep param name to avoid breaking links
    case_id: str = Query(...),
    user_message: str = "",
    task_label: Optional[str] = None,
    history: Optional[str] = None,  # base64-encoded JSON of [{role,content}]
    greeted: Optional[bool] = None,
):
    row = case_store.get_case_by_id(case_id)
    if not row:
        return JSONResponse({"error": "case not found"}, status_code=404)

    # Decode base64 history if provided
    history_items: List[HistoryItem] = []
    if history:
        try:
            decoded = base64.b64decode(history)
            parsed = json.loads(decoded.decode("utf-8"))
            if isinstance(parsed, list):
                for item in parsed:
                    r = item.get("role", "user")
                    c = (item.get("content") or "").strip()
                    if r in ("user", "assistant") and c:
                        history_items.append(HistoryItem(role=r, content=c))
        except Exception:
            # ignore malformed history
            history_items = []

    label = _human_task_label(task, task_label)
    prompt = _compose_prompt(task, label, row, history_items, user_message or "")

    async def agen():
        async for tok in stream_tokens(
            provider or "heuristic",
            model or "",
            task,
            row,
            user_message or "",
            history_items,
            greeted,
        ):
            yield tok
        # Suggest inline actions after summary-like tasks
        try:
            if (task or "") in ("summarize", "free_chat"):
                yield "\n{" + '"suggested_actions": ["next_best_action","explain_score"]' + "}"
        except Exception:
            pass

    return StreamingResponse(sse_wrap(agen()), media_type="text/event-stream")