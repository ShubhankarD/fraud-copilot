import pytest
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker
from fastapi.testclient import TestClient

import server.main as main_mod
from server.db import Base, get_db as real_get_db


@pytest.fixture(scope='session')
def test_engine():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    # Import models so they are registered on Base before create_all
    import server.core.models as _models  # noqa: F401
    import server.auth.models as _auth_models  # noqa: F401
    Base.metadata.create_all(engine)
    return engine


@pytest.fixture(scope='session')
def TestSessionLocal(test_engine):
    return sessionmaker(bind=test_engine, autocommit=False, autoflush=False)


@pytest.fixture()
def db_session(TestSessionLocal, monkeypatch):
    """Yields a SQLAlchemy session bound to the test engine and overrides app deps that create DB sessions."""
    SessionLocal = TestSessionLocal
    db = SessionLocal()

    # override the get_db dependency to use the test session
    def override_get_db():
        try:
            yield db
        finally:
            pass

    # override the get_db dependency used by the app
    main_mod.app.dependency_overrides[real_get_db] = override_get_db

    # Ensure core.cases uses the test SessionLocal as well
    import server.core.cases as case_store
    monkeypatch.setattr(case_store, 'SessionLocal', SessionLocal)

    yield db

    db.rollback()
    db.close()


@pytest.fixture()
def client(db_session):
    from server.main import app
    with TestClient(app) as c:
        yield c
