import pandas as pd
import logging
from typing import List, Dict, Optional
from pathlib import Path
from .models import Alert as AlertModel
from sqlalchemy import Integer, Float, exc
from sqlalchemy.dialects.postgresql import insert as pg_insert
from ..db import SessionLocal
from sqlalchemy.orm import Session

_df: Optional[pd.DataFrame] = None
DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "mock_cases.csv"


def load() -> pd.DataFrame:
    global _df
    if _df is None:
        _df = pd.read_csv(DATA_PATH)
        # Do not synthesize alert_id from case_id. We require an explicit
        # alert_id column in CSVs — using case_id as a fallback caused the
        # frontend to display case IDs instead of alert IDs.
        # If priority column missing or empty, compute a simple heuristic
        # from fraud_score so mock data includes priorities.
        if 'priority' not in _df.columns:
            _df['priority'] = None
        # Fill missing priorities based on fraud_score thresholds.
        try:
            fs = pd.to_numeric(_df['fraud_score'], errors='coerce')
            _df.loc[_df['priority'].isnull() | (_df['priority'] == ''), 'priority'] = (
                pd.Series(['high' if v >= 0.75 else 'medium' if v >= 0.4 else 'low' for v in fs.fillna(0)])
            )
        except Exception:
            pass
    return _df


def replace_with_csv(path: Path, persist_to_db: bool = True, default_assigned_to: Optional[int] = None) -> int:
    """Replace in-memory dataset and optionally persist rows into the DB.

    Returns number of rows loaded.
    """
    global _df
    _df = pd.read_csv(path)
    # Require an explicit alert_id column. If it's missing, skip creating
    # alert IDs from case_id to avoid conflating the two fields.
    if 'alert_id' not in _df.columns:
        # keep the dataframe as-is; downstream persistence will skip rows
        # without alert_id so we don't accidentally use case_id values.
        pass
    if 'priority' not in _df.columns:
        _df['priority'] = None
    try:
        fs = pd.to_numeric(_df['fraud_score'], errors='coerce')
        _df.loc[_df['priority'].isnull() | (_df['priority'] == ''), 'priority'] = (
            pd.Series(['high' if v >= 0.75 else 'medium' if v >= 0.4 else 'low' for v in fs.fillna(0)])
        )
    except Exception:
        pass
    n = len(_df)

    if persist_to_db:
        # Persist rows into DB — upsert by alert_id only. Do not use
        # case_id as an identifier. Drop duplicate alert_id rows in the
        # CSV to avoid duplicate-primary-key errors.
        if 'alert_id' in _df.columns:
            persist_df = _df.drop_duplicates(subset=['alert_id'], keep='first')
        else:
            # No alert IDs present; nothing to persist.
            persist_df = _df.iloc[0:0]

        n = len(persist_df)

        db: Session = SessionLocal()
        try:
            # Build a list of dictionaries to upsert using Postgres ON CONFLICT.
            rows_to_upsert = []
            for _, row in persist_df.iterrows():
                # Build kwargs only from known model columns. Ensure we
                # have an alert_id (synthesized earlier if necessary).
                rowdict = {}
                # Require explicit alert_id in CSV. If missing or blank,
                # skip the row to avoid accidentally using case_id values.
                if 'alert_id' not in row or row.get('alert_id') is None or str(row.get('alert_id')).strip() == '':
                    continue
                alert_pk = str(row.get('alert_id'))
                rowdict['alert_id'] = alert_pk
                # Do not populate case_id as an identifier; preserve any
                # provided case_id only if we want to keep it, but avoid
                # using it for uniqueness.

                for col in AlertModel.__table__.columns:
                    name = col.name
                    if name == 'alert_id':
                        continue
                    if name not in persist_df.columns:
                        continue
                    val = row.get(name)
                    if name == 'assigned_to' and (val is None or (hasattr(val, 'strip') and str(val).strip() == '')) and default_assigned_to is not None:
                        val = default_assigned_to
                    if isinstance(col.type, Integer):
                        rowdict[name] = _safe_int(val)
                    elif isinstance(col.type, Float):
                        rowdict[name] = _safe_float(val)
                    else:
                        rowdict[name] = None if (val is None or (hasattr(val, 'strip') and str(val).strip() == '')) else val

                rows_to_upsert.append(rowdict)

            if rows_to_upsert:
                # Insert in chunks to avoid overly large SQL statements which
                # can exceed DB or driver parameter limits. Use a conservative
                # chunk size (25) to keep parameter counts low for each
                # statement. We also log progress to make failures easier to
                # diagnose in server logs.
                logger = logging.getLogger(__name__)
                def _chunks(lst, size=25):
                    for i in range(0, len(lst), size):
                        yield lst[i : i + size]

                update_cols_template = {c.name: getattr(pg_insert(AlertModel.__table__).excluded, c.name) for c in AlertModel.__table__.columns if c.name != 'alert_id'}
                for idx, chunk in enumerate(_chunks(rows_to_upsert, 25)):
                    logger.info("Upserting CSV chunk %d/%d (rows=%d)", idx + 1, max(1, (len(rows_to_upsert) + 24) // 25), len(chunk))
                    insert_stmt = pg_insert(AlertModel.__table__).values(chunk)
                    update_cols = {k: getattr(insert_stmt.excluded, k) for k in update_cols_template.keys()}
                    upsert_stmt = insert_stmt.on_conflict_do_update(index_elements=['alert_id'], set_=update_cols)
                    try:
                        db.execute(upsert_stmt)
                        db.commit()
                    except exc.IntegrityError:
                        # On integrity failure, rollback and fall back to
                        # per-row merge to handle legacy schema quirks.
                        db.rollback()
                        for r in chunk:
                            try:
                                existing = None
                                if r.get('alert_id') is not None:
                                    existing = db.get(AlertModel, r.get('alert_id'))
                                if existing:
                                    for k, v in r.items():
                                        setattr(existing, k, v)
                                    db.add(existing)
                                else:
                                    db.add(AlertModel(**r))
                                db.commit()
                            except Exception:
                                db.rollback()
                                continue
        finally:
            db.close()

    return n


def _safe_float(v):
    try:
        if pd.isna(v):
            return None
    except Exception:
        pass
    try:
        return float(v) if v is not None and v != "" else None
    except Exception:
        return None


def _safe_int(v):
    try:
        if pd.isna(v):
            return None
    except Exception:
        pass
    try:
        return int(v) if v is not None and v != "" else None
    except Exception:
        return None


def get_cases(product: Optional[str] = None, channel: Optional[str] = None, limit: int = 200) -> List[Dict]:
    # Prefer DB if present
    db: Session = SessionLocal()
    try:
        q = db.query(AlertModel)
        if product:
            q = q.filter(AlertModel.product == product)
        if channel:
            q = q.filter(AlertModel.channel == channel)
        rows = q.limit(limit).all()
        out = [r.to_dict() for r in rows]
        # Return DB rows as-is. Do not enrich or override alert_id using
        # any in-memory CSV mappings — alert_id should be the source of
        # truth in the database.
        return out
    finally:
        db.close()


def get_case_by_id(case_id: str) -> Optional[Dict]:
    db: Session = SessionLocal()
    try:
        r = db.get(AlertModel, case_id)
        out = r.to_dict() if r else None
        # Return DB object as-is. Do not override alert_id from the in-memory CSV.
        return out
    finally:
        db.close()


def get_cases_for_user(user_id: int, limit: int = 200, offset: int = 0) -> List[Dict]:
    db: Session = SessionLocal()
    try:
        rows = (
            db.query(AlertModel)
            .filter(AlertModel.assigned_to == user_id)
            .offset(offset)
            .limit(limit)
            .all()
        )
        out = [r.to_dict() for r in rows]
        # Return DB rows as-is. Do not enrich with CSV-derived mappings.
        return out
    finally:
        db.close()


def get_cases_count_for_user(user_id: int) -> int:
    db: Session = SessionLocal()
    try:
        return db.query(AlertModel).filter(AlertModel.assigned_to == user_id).count()
    finally:
        db.close()
