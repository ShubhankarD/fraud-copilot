from sqlalchemy import Column, Integer, String, Float, DateTime
from datetime import datetime
from ..db import Base


class Alert(Base):
    __tablename__ = "alerts"

    alert_id = Column(String(64), primary_key=True, index=True)
    case_id = Column(String(64), nullable=True, index=True)
    txn_id = Column(String(64), nullable=True)
    timestamp = Column(String(64), nullable=True)
    product = Column(String(64), nullable=True, index=True)
    channel = Column(String(64), nullable=True, index=True)
    amount_usd = Column(Float, nullable=True)
    txn_country = Column(String(16), nullable=True)
    merchant = Column(String(128), nullable=True)
    fraud_score = Column(Float, nullable=True)
    reason_code = Column(String(64), nullable=True)
    rule_hit = Column(String(64), nullable=True)
    customer_segment = Column(String(128), nullable=True)
    tenure_days = Column(Integer, nullable=True)
    prior_disputes = Column(Integer, nullable=True)
    linked_case = Column(String(64), nullable=True)
    sla_target_hours = Column(Integer, nullable=True)
    # new: explicit priority field (string so it can hold 'low','medium','high','critical', etc.)
    priority = Column(String(32), nullable=True, index=True)
    # assignment: user id (auth_users.id) or NULL
    assigned_to = Column(Integer, nullable=True, index=True)

    def to_dict(self) -> dict:
        # Build dict dynamically from model columns so adding new columns doesn't
        # require updating this method every time.
        out = {}
        for col in self.__table__.columns:
            val = getattr(self, col.name)
            # serialize datetimes to isoformat if present
            try:
                from datetime import datetime
                if isinstance(val, datetime):
                    out[col.name] = val.isoformat()
                    continue
            except Exception:
                pass
            out[col.name] = val
        return out


class AssignmentLog(Base):
    __tablename__ = "assignment_logs"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(String(64), index=True)
    action = Column(String(32), nullable=False)  # e.g. 'assign' or 'unassign'
    prev_assigned_to = Column(Integer, nullable=True)
    new_assigned_to = Column(Integer, nullable=True)
    changed_by = Column(Integer, nullable=True)  # admin user id who performed the change
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    def to_dict(self) -> dict:
        out = {}
        for col in self.__table__.columns:
            val = getattr(self, col.name)
            if hasattr(val, "isoformat"):
                try:
                    out[col.name] = val.isoformat()
                    continue
                except Exception:
                    pass
            out[col.name] = val
        return out
