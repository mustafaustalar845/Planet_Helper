"""Stage 6 tests: expert queue, privacy/share guards, single-response lock, and another-photo flow."""

from dataclasses import replace
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image
import pytest
from sqlalchemy.orm import sessionmaker

from app.core import config
from app.core.database import build_engine, get_db, init_db
from app.integrations import image_sanitizer
from app.seed import DEMO_PASSWORD, seed_initial_data
from main import app


def _make_jpeg(size: int = 400) -> bytes:
    img = Image.new("RGB", (size, size), color=(60, 150, 70))
    buf = BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "test_expert.db"
    media_dir = tmp_path / "media_store"
    media_dir.mkdir(parents=True, exist_ok=True)
    test_settings = replace(config.settings, media_store_dir=media_dir)
    monkeypatch.setattr(config, "settings", test_settings)
    monkeypatch.setattr(image_sanitizer, "settings", test_settings)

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
            owner_token = tc.post(
                "/api/auth/login",
                json={"email": "demo1@leafguard.test", "password": DEMO_PASSWORD},
            ).json()["token"]
            expert_token = tc.post(
                "/api/auth/login",
                json={"email": "uzman@leafguard.test", "password": DEMO_PASSWORD},
            ).json()["token"]
            yield (
                tc,
                {"Authorization": f"Bearer {owner_token}"},
                {"Authorization": f"Bearer {expert_token}"},
            )
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()


def _create_case(tc: TestClient, owner_headers: dict[str, str]) -> int:
    pid = tc.post(
        "/api/plants",
        json={
            "name": "Domates",
            "speciesId": "tomato",
            "location": "outdoor",
            "wateringIntervalDays": 2,
            "intervalSource": "suggested",
        },
        headers=owner_headers,
    ).json()["id"]

    res = tc.post(
        "/api/cases",
        data={"plant_id": str(pid)},
        files={"image": ("leaf.jpg", _make_jpeg(), "image/jpeg")},
        headers=owner_headers,
    )
    assert res.status_code == 201
    return res.json()["id"]


def test_expert_access_control_and_single_response_lock(client):
    tc, h_owner, h_expert = client
    private_id = _create_case(tc, h_owner)
    shared_id = _create_case(tc, h_owner)

    # Owner cannot access expert endpoints
    assert tc.get("/api/expert/queue", headers=h_owner).status_code == 403
    assert tc.post(
        f"/api/expert/cases/{shared_id}/response",
        json={"kind": "response", "text": "Bu bir test yanıtıdır."},
        headers=h_owner,
    ).status_code == 403

    # Share only shared_id
    tc.post(
        f"/api/cases/{shared_id}/review-request",
        json={"consent": True, "note": "Yaprakta leke var."},
        headers=h_owner,
    )

    # Unshared case must NOT appear in queue and must return 403 not_shared
    queue = tc.get("/api/expert/queue", headers=h_expert).json()
    assert [item["id"] for item in queue] == [shared_id]
    assert queue[0]["ownerAlias"].startswith("#")
    assert tc.get(f"/api/expert/cases/{private_id}", headers=h_expert).status_code == 403
    assert tc.get(f"/api/expert/cases/{private_id}/photo", headers=h_expert).status_code == 403

    # Shared case & photo accessible to expert
    detail = tc.get(f"/api/expert/cases/{shared_id}", headers=h_expert)
    assert detail.status_code == 200
    assert detail.json()["note"] == "Yaprakta leke var."
    assert tc.get(f"/api/expert/cases/{shared_id}/photo", headers=h_expert).status_code == 200

    # Short response rejected (<10 chars)
    short_resp = tc.post(
        f"/api/expert/cases/{shared_id}/response",
        json={"kind": "response", "text": "kısa"},
        headers=h_expert,
    )
    assert short_resp.status_code == 422

    # Valid response recorded once; second response -> 409 review_closed
    ok_resp = tc.post(
        f"/api/expert/cases/{shared_id}/response",
        json={"kind": "response", "text": "Alt yaprakları budayıp yaprakları ıslatmadan sulayın."},
        headers=h_expert,
    )
    assert ok_resp.status_code == 200

    dup_resp = tc.post(
        f"/api/expert/cases/{shared_id}/response",
        json={"kind": "response", "text": "İkinci yanıt gönderilmeye çalışılıyor."},
        headers=h_expert,
    )
    assert dup_resp.status_code == 409
    assert dup_resp.json()["code"] == "review_closed"

    # Owner sees expert response separate from model outcome
    owner_case = tc.get(f"/api/cases/{shared_id}", headers=h_owner).json()
    assert owner_case["review"]["status"] == "reviewed"
    assert owner_case["outcome"]["code"] == "unavailable"
    assert any(h["type"] == "response" and h["by"] == "Dr. Elif Y." for h in owner_case["review"]["history"])


def test_another_photo_request_and_deleted_case_removal(client):
    tc, h_owner, h_expert = client
    cid = _create_case(tc, h_owner)
    tc.post(f"/api/cases/{cid}/review-request", json={"consent": True}, headers=h_owner)

    # Expert requests clearer photo
    ask_photo = tc.post(
        f"/api/expert/cases/{cid}/response",
        json={"kind": "another_photo", "text": "Lütfen gün ışığında daha yakından bir fotoğraf yükleyin."},
        headers=h_expert,
    )
    assert ask_photo.status_code == 200
    assert tc.get("/api/expert/queue", headers=h_expert).json() == []

    # Owner replaces photo -> case returns to expert queue
    replaced = tc.post(
        f"/api/cases/{cid}/photos",
        files={"image": ("clear.jpg", _make_jpeg(500), "image/jpeg")},
        headers=h_owner,
    )
    assert replaced.status_code == 200
    assert replaced.json()["photoCount"] == 2
    assert replaced.json()["review"]["status"] == "requested"
    assert len(tc.get("/api/expert/queue", headers=h_expert).json()) == 1

    # Owner deletes case -> immediately removed from expert queue and returns 403 not_shared
    tc.delete(f"/api/cases/{cid}", headers=h_owner)
    assert tc.get("/api/expert/queue", headers=h_expert).json() == []
    assert tc.get(f"/api/expert/cases/{cid}", headers=h_expert).status_code == 403
