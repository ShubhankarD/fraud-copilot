from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..db import get_db
from .models import Role, AuthUser
from .security import require_roles
from .schemas import MeOut
from ..core.models import Alert as CaseModel, AssignmentLog
from ..core import cases as case_store
from fastapi import UploadFile, File
import io
from pathlib import Path
from typing import Optional
from pydantic import BaseModel


class AssignCaseIn(BaseModel):
    user_id: Optional[int] = None

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/roles")
def list_roles(db: Session = Depends(get_db), _=Depends(require_roles("admin"))):
    return [ {"id": r.id, "name": r.name, "description": r.description} for r in db.query(Role).all() ]


@router.post("/roles")
def create_role(body: dict, db: Session = Depends(get_db), _=Depends(require_roles("admin"))):
    name = (body.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing name")
    if db.query(Role).filter(Role.name == name).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Role exists")
    r = Role(name=name, description=body.get("description"))
    db.add(r)
    db.commit()
    db.refresh(r)
    return {"id": r.id, "name": r.name}


@router.post("/users/{user_id}/roles/{role_name}")
def assign_role(user_id: int, role_name: str, db: Session = Depends(get_db), _=Depends(require_roles("admin"))):
    user = db.get(AuthUser, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    role = db.query(Role).filter(Role.name == role_name).first()
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found")
    if role in user.roles:
        return {"ok": True}
    user.roles.append(role)
    db.commit()
    return {"ok": True}



@router.get("/users")
def list_users(db: Session = Depends(get_db), _=Depends(require_roles("admin"))):
    """Return a list of users for admin UIs.

    Response shape: [{ "id": <int>, "email": <str>, "roles": [<str>] }, ...]
    """
    users = db.query(AuthUser).order_by(AuthUser.id).all()
    out = []
    for u in users:
        roles = [r.name for r in getattr(u, "roles", [])]
        out.append({"id": u.id, "email": u.email, "roles": roles})
    return out


@router.delete("/users/{user_id}/roles/{role_name}")
def remove_role(user_id: int, role_name: str, db: Session = Depends(get_db), _=Depends(require_roles("admin"))):
    user = db.get(AuthUser, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    role = db.query(Role).filter(Role.name == role_name).first()
    if not role:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role not found")
    if role in user.roles:
        user.roles.remove(role)
        db.commit()
    return {"ok": True}



@router.post('/cases/{case_id}/assign')
def assign_case(case_id: str, body: AssignCaseIn, db: Session = Depends(get_db), user: AuthUser = Depends(require_roles("admin"))):
    """Assign or unassign a case to a user.

    Request body: { "user_id": <int|null> }
    If user_id is null or omitted, the case will be unassigned.
    """
    user_id: Optional[int] = body.user_id

    # Try to retrieve by the model primary key (alert_id) first; if not
    # found, fall back to querying by the case_id column to remain
    # compatible with uploads that set case_id as an identifier.
    case = db.get(CaseModel, case_id)
    if not case:
        case = db.query(CaseModel).filter(CaseModel.case_id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    prev_assigned = case.assigned_to

    if user_id is None:
        setattr(case, "assigned_to", None)
    else:
        # verify user exists
        target = db.get(AuthUser, int(user_id))
        if not target:
            raise HTTPException(status_code=404, detail="User not found")
    setattr(case, "assigned_to", int(user_id))

    db.add(case)

    # create an assignment log entry (do not fail the request if logging errors)
    try:
        log = AssignmentLog(
            case_id=case.case_id,
            # preserve alert_id in logs when present
            # AssignmentLog schema remains using case_id for history compatibility
            action="assign" if user_id is not None else "unassign",
            prev_assigned_to=prev_assigned,
            new_assigned_to=case.assigned_to,
            changed_by=getattr(user, "id", None),
        )
        db.add(log)
    except Exception:
        import traceback

        print("Failed to create assignment log:\n", traceback.format_exc())

    db.commit()
    db.refresh(case)
    return {"ok": True, "case_id": case.case_id, "alert_id": getattr(case, 'alert_id', None), "assigned_to": case.assigned_to}


@router.post('/upload-cases')
async def admin_upload_cases(file: UploadFile = File(...), db: Session = Depends(get_db), user: AuthUser = Depends(require_roles("admin"))):
    """Upload a CSV of cases (admin-only).

    Saves a temp CSV and calls the core case_store.replace_with_csv helper.
    """
    content = await file.read()
    tmp = io.BytesIO(content)
    import pandas as pd
    df = pd.read_csv(tmp)
    tmp_path = Path('/tmp/upload_cases.csv')
    df.to_csv(tmp_path, index=False)
    # pass uploader id so uploaded alerts get assigned to the admin performing the upload
    uploader_id = getattr(user, 'id', None)
    try:
        n = case_store.replace_with_csv(tmp_path, default_assigned_to=uploader_id)
    except Exception as e:
        # Log full traceback server-side for debugging, but do not return
        # large technical tracebacks to API clients (avoid leaking internals
        # and reduce noisy client errors). Provide a brief, actionable
        # message instead. For common DB integrity errors, return a more
        # specific hint.
        import traceback as _traceback

        tb = _traceback.format_exc()
        print("CSV import failed:\n", tb)

        # Provide concise client-facing error message. If this is a SQL
        # integrity error, hint at duplicates; otherwise return a generic
        # failure message and instruct to check server logs.
        short_msg = "CSV import failed. Check server logs for details."
        try:
            from sqlalchemy.exc import IntegrityError

            if isinstance(e, IntegrityError):
                short_msg = "Database integrity error during CSV import (possible duplicate keys). No new alerts were imported."
        except Exception:
            # sqlalchemy may not be importable in some contexts; ignore.
            pass

        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=short_msg)

    # If no rows were processed/inserted, return a helpful message so the
    # frontend can surface that the upload had no effect (likely duplicates).
    if n == 0:
        return {"ok": True, "rows": 0, "message": "No new alerts were uploaded — file contains only duplicates or no valid rows."}

    return {"ok": True, "rows": n, "message": f"Uploaded {n} rows."}


@router.post('/clear-alerts')
def admin_clear_alerts(db: Session = Depends(get_db), _=Depends(require_roles("admin"))):
    """Dangerous: delete all alerts from DB and clear in-memory CSV cache.

    This endpoint is admin-only and intended to allow a fresh re-import
    of alerts where legacy `case_id` values may have caused confusion.
    """
    try:
        # Remove all rows from alerts table.
        deleted = db.query(CaseModel).delete()
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to clear alerts")

    # Clear in-memory dataframe so subsequent loads don't reintroduce case_id->alert_id mapping
    try:
        case_store._df = None  # type: ignore
    except Exception:
        pass

    return {"ok": True, "deleted": deleted}
