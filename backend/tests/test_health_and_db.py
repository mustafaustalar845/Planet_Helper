"""Stage 1 tests: health endpoints, database schema, FK constraints, seeding, and core helpers."""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.core.database import build_engine, get_db, init_db
from app.core.exceptions import AppError
from app.core.security import hash_password, verify_password
from app.models import Plant, SpeciesMetadata, User
from app.seed import DEMO_PASSWORD, seed_initial_data
from main import app


@pytest.fixture()
def test_db(tmp_path: Path):
    """Create an isolated SQLite database for each test."""
    db_file = tmp_path / "test_leafguard.db"
    test_engine = build_engine(f"sqlite:///{db_file}")
    init_db(test_engine)
    TestingSession = sessionmaker(bind=test_engine, autocommit=False, autoflush=False)
    db = TestingSession()
    try:
        yield test_engine, db
    finally:
        db.close()
        test_engine.dispose()


def test_tables_created_and_foreign_keys_enabled(test_db):
    test_engine, db = test_db
    inspector = inspect(test_engine)
    tables = set(inspector.get_table_names())
    expected_tables = {
        "users",
        "user_sessions",
        "password_reset_tokens",
        "species_metadata",
        "plants",
        "care_events",
        "disease_diagnoses",
        "expert_reviews",
        "review_history_events",
        "media_purge_queue",
        "weather_forecast_cache",
        "weather_alerts",
        "seedling_swap_listings",
        "swap_requests",
        "swap_messages",
        "reports",
        "user_blocks",
    }
    assert expected_tables.issubset(tables)

    fk_status = db.execute(text("PRAGMA foreign_keys")).scalar_one()
    assert fk_status == 1

    # Inserting a plant for a nonexistent owner must fail due to FK constraint
    db.add(
        Plant(
            owner_id=99999,
            species_id="basil",
            name="Test",
            location="outdoor",
            watering_interval_days=2,
            interval_source="manual",
        )
    )
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_seed_initial_data_is_idempotent(test_db):
    _, db = test_db
    seed_initial_data(db)
    seed_initial_data(db)  # second run must not duplicate

    assert db.query(SpeciesMetadata).count() == 12
    assert db.query(User).count() == 3

    expert = db.query(User).filter(User.email == "uzman@leafguard.test").one()
    assert expert.role == "expert"
    assert verify_password(DEMO_PASSWORD, expert.password_hash) is True


def test_password_hash_and_verify():
    pw = "leafguard-secure-password-2026"
    hashed = hash_password(pw)
    assert hashed.startswith("scrypt$")
    assert verify_password(pw, hashed) is True
    assert verify_password("wrong-password", hashed) is False


def test_root_and_health_endpoints(test_db):
    _, db = test_db

    def _override_get_db():
        yield db

    app.dependency_overrides[get_db] = _override_get_db
    try:
        client = TestClient(app, raise_server_exceptions=False)
        r_root = client.get("/")
        assert r_root.status_code == 200
        assert r_root.json() == {"service": "LeafGuard Backend", "status": "running"}

        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert r_health.json() == {"status": "ok"}
        assert "database_url" not in r_health.json()
    finally:
        app.dependency_overrides.clear()


def test_app_error_handler_format():
    @app.get("/_test-error")
    def _raise_err():
        raise AppError(code="not_eligible", status_code=409, fields={"consent": "validation.consent"})

    client = TestClient(app, raise_server_exceptions=False)
    res = client.get("/_test-error")
    assert res.status_code == 409
    assert res.json() == {"code": "not_eligible", "fields": {"consent": "validation.consent"}}
