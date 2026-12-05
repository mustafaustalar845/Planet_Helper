"""Stage 2 tests: authentication, session revocation, lockout, profile, password reset, and RBAC."""

from pathlib import Path

from fastapi import Depends
from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import sessionmaker

from app.core.database import build_engine, get_db, init_db
from app.core.deps import require_expert, require_owner
from app.core.security import generate_reset_token
from app.models.user import PasswordResetToken, User
from app.seed import DEMO_PASSWORD, seed_initial_data
from main import app

VALID_PW = "leafguard-secure-pass-2026"
NEW_PW = "leafguard-updated-pass-2026"


@pytest.fixture()
def client(tmp_path: Path):
    """TestClient backed by an isolated temporary SQLite database."""
    db_file = tmp_path / "test_auth.db"
    test_engine = build_engine(f"sqlite:///{db_file}")
    init_db(test_engine)
    TestingSession = sessionmaker(bind=test_engine, autocommit=False, autoflush=False)

    with TestingSession() as seed_db:
        seed_initial_data(seed_db)

    def _override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _override_get_db
    try:
        with TestClient(app) as tc:
            yield tc, TestingSession
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()


def test_register_forces_owner_role_and_validates_inputs(client):
    tc, _ = client

    # Role injection must be ignored; always owner
    res = tc.post(
        "/api/auth/register",
        json={"email": "NewOwner@Example.COM", "password": VALID_PW, "kvkkAck": True, "role": "expert"},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["user"]["email"] == "newowner@example.com"
    assert body["user"]["role"] == "owner"
    assert body["token"]

    # Duplicate email -> 409 registration_failed
    dup = tc.post(
        "/api/auth/register",
        json={"email": "newowner@example.com", "password": VALID_PW, "kvkkAck": True},
    )
    assert dup.status_code == 409
    assert dup.json()["code"] == "registration_failed"

    # Short password -> 422
    short_pw = tc.post(
        "/api/auth/register",
        json={"email": "short@example.com", "password": "too-short", "kvkkAck": True},
    )
    assert short_pw.status_code == 422
    assert short_pw.json()["fields"]["password"] == "validation.passwordMin"

    # Missing kvkkAck -> 422
    no_kvkk = tc.post(
        "/api/auth/register",
        json={"email": "nokvkk@example.com", "password": VALID_PW, "kvkkAck": False},
    )
    assert no_kvkk.status_code == 422
    assert no_kvkk.json()["fields"]["kvkk"] == "validation.kvkk"


def test_login_lockout_and_logout(client):
    tc, _ = client

    for _ in range(4):
        bad = tc.post("/api/auth/login", json={"email": "demo1@leafguard.test", "password": "wrong-password-123"})
        assert bad.status_code == 401
        assert bad.json()["code"] == "invalid_credentials"

    # 5th failure triggers 429 lockout
    locked = tc.post("/api/auth/login", json={"email": "demo1@leafguard.test", "password": "wrong-password-123"})
    assert locked.status_code == 429
    assert locked.json()["code"] == "too_many_attempts"
    assert int(locked.headers["Retry-After"]) >= 1

    # Even with correct password while locked -> 429
    blocked = tc.post("/api/auth/login", json={"email": "demo1@leafguard.test", "password": DEMO_PASSWORD})
    assert blocked.status_code == 429

    # Valid login on another account + logout invalidates token
    ok = tc.post("/api/auth/login", json={"email": "demo2@leafguard.test", "password": DEMO_PASSWORD})
    assert ok.status_code == 200
    token = ok.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = tc.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "demo2@leafguard.test"

    out = tc.post("/api/auth/logout", headers=headers)
    assert out.status_code == 204

    after = tc.get("/api/auth/me", headers=headers)
    assert after.status_code == 401
    assert after.json()["code"] == "session_expired"


def test_update_profile_and_clear_city(client):
    tc, _ = client
    token = tc.post("/api/auth/login", json={"email": "demo1@leafguard.test", "password": DEMO_PASSWORD}).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    bad_city = tc.patch("/api/auth/me", json={"cityId": "mars"}, headers=headers)
    assert bad_city.status_code == 422

    upd = tc.patch("/api/auth/me", json={"cityId": "ankara", "displayName": "Ayşe Updated"}, headers=headers)
    assert upd.status_code == 200
    assert upd.json()["cityId"] == "ankara"
    assert upd.json()["displayName"] == "Ayşe Updated"

    cleared = tc.patch("/api/auth/me", json={"cityId": None}, headers=headers)
    assert cleared.status_code == 200
    assert cleared.json()["cityId"] is None


def test_change_password_revokes_other_sessions(client):
    tc, _ = client
    t1 = tc.post("/api/auth/login", json={"email": "demo1@leafguard.test", "password": DEMO_PASSWORD}).json()["token"]
    t2 = tc.post("/api/auth/login", json={"email": "demo1@leafguard.test", "password": DEMO_PASSWORD}).json()["token"]

    bad = tc.post(
        "/api/auth/password/change",
        json={"current": "wrong-current-pw", "next": NEW_PW},
        headers={"Authorization": f"Bearer {t1}"},
    )
    assert bad.status_code == 422
    assert bad.json()["fields"]["current"] == "validation.currentPassword"

    ok = tc.post(
        "/api/auth/password/change",
        json={"current": DEMO_PASSWORD, "next": NEW_PW},
        headers={"Authorization": f"Bearer {t1}"},
    )
    assert ok.status_code == 200

    # Current session stays valid; other session is revoked
    assert tc.get("/api/auth/me", headers={"Authorization": f"Bearer {t1}"}).status_code == 200
    assert tc.get("/api/auth/me", headers={"Authorization": f"Bearer {t2}"}).status_code == 401


def test_password_reset_and_delete_account(client):
    tc, TestingSession = client

    # Request reset for unknown email returns 200 without leaking existence
    unknown = tc.post("/api/auth/password-reset/request", json={"email": "nobody@leafguard.test"})
    assert unknown.status_code == 200
    assert unknown.json() == {"ok": True}

    # Create a known reset token in DB to test confirm flow
    raw_token, digest = generate_reset_token()
    with TestingSession() as db:
        u = db.query(User).filter(User.email == "demo2@leafguard.test").one()
        from datetime import datetime, timedelta, timezone

        db.add(
            PasswordResetToken(
                user_id=u.id,
                token_hash=digest,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
            )
        )
        db.commit()

    confirm = tc.post("/api/auth/password-reset/confirm", json={"token": raw_token, "password": NEW_PW})
    assert confirm.status_code == 200

    # Reusing token fails
    reuse = tc.post("/api/auth/password-reset/confirm", json={"token": raw_token, "password": NEW_PW})
    assert reuse.status_code == 400
    assert reuse.json()["code"] == "reset_invalid"

    # Login with new password and delete account
    token = tc.post("/api/auth/login", json={"email": "demo2@leafguard.test", "password": NEW_PW}).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    bad_del = tc.request("DELETE", "/api/auth/me", json={"password": "wrong"}, headers=headers)
    assert bad_del.status_code == 422

    ok_del = tc.request("DELETE", "/api/auth/me", json={"password": NEW_PW}, headers=headers)
    assert ok_del.status_code == 200
    assert tc.get("/api/auth/me", headers=headers).status_code == 401


def test_rbac_dependencies(client):
    tc, _ = client

    @app.get("/_test-owner-only")
    def _owner_route(u: User = Depends(require_owner)):
        return {"id": u.id}

    @app.get("/_test-expert-only")
    def _expert_route(u: User = Depends(require_expert)):
        return {"id": u.id}

    owner_token = tc.post("/api/auth/login", json={"email": "demo1@leafguard.test", "password": DEMO_PASSWORD}).json()["token"]
    expert_token = tc.post("/api/auth/login", json={"email": "uzman@leafguard.test", "password": DEMO_PASSWORD}).json()["token"]

    assert tc.get("/_test-owner-only", headers={"Authorization": f"Bearer {owner_token}"}).status_code == 200
    assert tc.get("/_test-expert-only", headers={"Authorization": f"Bearer {owner_token}"}).status_code == 403
    assert tc.get("/_test-expert-only", headers={"Authorization": f"Bearer {expert_token}"}).status_code == 200
    assert tc.get("/_test-owner-only", headers={"Authorization": f"Bearer {expert_token}"}).status_code == 403
