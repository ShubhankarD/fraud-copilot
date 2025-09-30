from sqlalchemy import Column, Integer, String, DateTime, Boolean, ForeignKey, UniqueConstraint, Index, Table, Text
from sqlalchemy.orm import relationship
from datetime import datetime, timezone
from ..db import Base

# association table between users and roles
user_roles_table = Table(
    "user_roles",
    Base.metadata,
    Column("id", Integer, primary_key=True),
    Column("user_id", Integer, ForeignKey("auth_users.id", ondelete="CASCADE"), nullable=False),
    Column("role_id", Integer, ForeignKey("roles.id", ondelete="CASCADE"), nullable=False),
    UniqueConstraint("user_id", "role_id", name="uq_user_role"),
)

class AuthUser(Base):
    __tablename__ = "auth_users"  # isolated from any existing users table
    id = Column(Integer, primary_key=True)  # our own integer PK
    email = Column(String(320), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    roles = relationship("Role", secondary=user_roles_table, back_populates="users")
    sessions = relationship("AuthSession", back_populates="user", cascade="all, delete-orphan")

class AuthSession(Base):
    __tablename__ = "auth_sessions"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("auth_users.id"), index=True, nullable=False)
    refresh_token_hash = Column(String(255), nullable=False)
    user_agent = Column(String(256))
    ip = Column(String(64))
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    expires_at = Column(DateTime, nullable=False)
    revoked_at = Column(DateTime, nullable=True)
    user = relationship("AuthUser", back_populates="sessions")
    __table_args__ = (Index("ix_auth_sessions_user_active", "user_id", "expires_at"),)

class PasswordReset(Base):
    __tablename__ = "auth_password_resets"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("auth_users.id"), index=True, nullable=False)
    token_hash = Column(String(255), nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    __table_args__ = (UniqueConstraint("user_id", "token_hash", name="uq_auth_reset_user_token"),)


class Role(Base):
    __tablename__ = "roles"
    id = Column(Integer, primary_key=True)
    name = Column(String(64), unique=True, nullable=False)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    users = relationship("AuthUser", secondary=user_roles_table, back_populates="roles")
