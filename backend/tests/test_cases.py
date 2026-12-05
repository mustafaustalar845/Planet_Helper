"""Stage 5 tests: photo cases, D1-D6 screening rules, idempotency, consent, and 24h purge."""

from dataclasses import replace
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image
import pytest
from sqlalchemy.orm import sessionmaker

from app.core import config
from app.core.database import build_engine, get_db, init_db
from app.integrations import image_sanitizer, ml_screening
from app.integrations.ml_screening import IDiseaseClassificationStrategy, ScreeningResult
from app.models.case import MediaPurgeQueue
from app.seed import DEMO_PASSWORD, seed_initial_data
from app.services.case_service import run_due_purges
from main import app


def _make_jpeg(size: int = 400, color: tuple[int, int, int] = (50, 140, 70)) -> bytes:
    img = Image.new("RGB", (size, size), color=color)
    buf = BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "test_cases.db"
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
            t1 = tc.post(
                "/api/auth/login",
                json={"email": "demo1@leafguard.test", "password": DEMO_PASSWORD},
            ).json()["token"]
            t2 = tc.post(
                "/api/auth/login",
                json={"email": "demo2@leafguard.test", "password": DEMO_PASSWORD},
            ).json()["token"]
            yield tc, {"Authorization": f"Bearer {t1}"}, {"Authorization": f"Bearer {t2}"}, TestingSession, media_dir
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()


def _create_plant(tc: TestClient, headers: dict[str, str], species_id: str) -> int:
    res = tc.post(
        "/api/plants",
        json={
            "name": f"Bitki-{species_id}",
            "speciesId": species_id,
            "location": "outdoor",
            "wateringIntervalDays": 2,
            "intervalSource": "suggested",
        },
        headers=headers,
    )
    assert res.status_code == 201
    return res.json()["id"]


def test_d1_through_d6_decision_rules(client, monkeypatch):
    tc, h1, _, _, _ = client
    tomato_id = _create_plant(tc, h1, "tomato")
    basil_id = _create_plant(tc, h1, "basil")

    # D1: fake JPEG -> 422 invalid_file, no case created
    d1 = tc.post(
        "/api/cases",
        data={"plant_id": str(tomato_id)},
        files={"image": ("fake.jpg", b"not-an-image", "image/jpeg")},
        headers=h1,
    )
    assert d1.status_code == 422
    assert d1.json()["code"] == "invalid_file"
    assert tc.get("/api/cases", headers=h1).json() == []

    # D2: too small (128x128) -> retake
    d2 = tc.post(
        "/api/cases",
        data={"plant_id": str(tomato_id)},
        files={"image": ("small.jpg", _make_jpeg(128), "image/jpeg")},
        headers=h1,
    )
    assert d2.status_code == 201
    assert d2.json()["outcome"]["rule"] == "D2"
    assert d2.json()["outcome"]["code"] == "retake"

    # Retake case cannot request expert review (409 not_eligible)
    ineligible = tc.post(
        f"/api/cases/{d2.json()['id']}/review-request",
        json={"consent": True},
        headers=h1,
    )
    assert ineligible.status_code == 409
    assert ineligible.json()["code"] == "not_eligible"

    # D3: unsupported species (basil) with usable image -> unsupported
    d3 = tc.post(
        "/api/cases",
        data={"plant_id": str(basil_id)},
        files={"image": ("basil.jpg", _make_jpeg(400), "image/jpeg")},
        headers=h1,
    )
    assert d3.status_code == 201
    assert d3.json()["outcome"]["rule"] == "D3"
    assert d3.json()["outcome"]["code"] == "unsupported"

    # D4: supported species (tomato) with default NullScreeningStrategy -> unavailable
    d4 = tc.post(
        "/api/cases",
        data={"plant_id": str(tomato_id)},
        files={"image": ("tomato.jpg", _make_jpeg(400), "image/jpeg")},
        headers=h1,
    )
    assert d4.status_code == 201
    assert d4.json()["outcome"]["rule"] == "D4"
    assert d4.json()["outcome"]["code"] == "unavailable"
    assert d4.json()["outcome"]["label"] is None

    # D5 & D6 via injected mock strategy
    class ReadyStrategy(IDiseaseClassificationStrategy):
        def __init__(self, adequate: bool):
            self.adequate = adequate

        def predict(self, **kwargs) -> ScreeningResult:
            return ScreeningResult(
                image_usable=True,
                species_supported=True,
                model_ready=True,
                result_adequate=self.adequate,
                model_version="test-v1",
                label="Early Blight" if self.adequate else None,
            )

    monkeypatch.setattr(ml_screening, "screening_strategy", ReadyStrategy(adequate=False))
    d5 = tc.post(
        "/api/cases",
        data={"plant_id": str(tomato_id)},
        files={"image": ("t2.jpg", _make_jpeg(400), "image/jpeg")},
        headers=h1,
    )
    assert d5.json()["outcome"]["rule"] == "D5"
    assert d5.json()["outcome"]["code"] == "inconclusive"

    monkeypatch.setattr(ml_screening, "screening_strategy", ReadyStrategy(adequate=True))
    d6 = tc.post(
        "/api/cases",
        data={"plant_id": str(tomato_id)},
        files={"image": ("t3.jpg", _make_jpeg(400), "image/jpeg")},
        headers=h1,
    )
    assert d6.json()["outcome"]["rule"] == "D6"
    assert d6.json()["outcome"]["code"] == "provisional"
    assert d6.json()["outcome"]["label"] == "Early Blight"


def test_idempotency_consent_delete_and_24h_purge(client):
    tc, h1, h2, TestingSession, media_dir = client
    pid = _create_plant(tc, h1, "tomato")
    img_bytes = _make_jpeg(400)

    # Idempotent case creation
    c1 = tc.post(
        "/api/cases",
        data={"plant_id": str(pid)},
        files={"image": ("leaf.jpg", img_bytes, "image/jpeg")},
        headers={**h1, "Idempotency-Key": "sub-key-1"},
    )
    assert c1.status_code == 201
    assert c1.json()["duplicate"] is False
    cid = c1.json()["id"]

    c2 = tc.post(
        "/api/cases",
        data={"plant_id": str(pid)},
        files={"image": ("leaf.jpg", img_bytes, "image/jpeg")},
        headers={**h1, "Idempotency-Key": "sub-key-1"},
    )
    assert c2.status_code == 201
    assert c2.json()["duplicate"] is True
    assert c2.json()["id"] == cid

    # Other owner cannot access case or photo
    assert tc.get(f"/api/cases/{cid}", headers=h2).status_code == 404
    assert tc.get(f"/api/cases/{cid}/photo", headers=h2).status_code == 404

    # Consent required for review-request; repeated request returns duplicate=True
    no_consent = tc.post(f"/api/cases/{cid}/review-request", json={"consent": False}, headers=h1)
    assert no_consent.status_code == 422

    req1 = tc.post(f"/api/cases/{cid}/review-request", json={"consent": True, "note": "Lekeli"}, headers=h1)
    assert req1.status_code == 200
    assert req1.json()["review"]["status"] == "requested"
    assert req1.json()["duplicate"] is False

    req2 = tc.post(f"/api/cases/{cid}/review-request", json={"consent": True}, headers=h1)
    assert req2.status_code == 200
    assert req2.json()["duplicate"] is True

    # Delete revokes access immediately and schedules 24h physical purge
    stored_files = list((media_dir / "cases").glob("*.jpg"))
    assert len(stored_files) == 1

    deleted = tc.delete(f"/api/cases/{cid}", headers=h1)
    assert deleted.status_code == 200
    assert tc.get(f"/api/cases/{cid}", headers=h1).status_code == 404
    assert tc.get(f"/api/cases/{cid}/photo", headers=h1).status_code == 404

    # File still exists before 24h, purged after +24h
    with TestingSession() as db:
        assert run_due_purges(db, datetime.now(timezone.utc) + timedelta(hours=1)) == 0
        assert stored_files[0].exists()
        assert run_due_purges(db, datetime.now(timezone.utc) + timedelta(hours=25)) == 1
        assert not stored_files[0].exists()
        assert db.query(MediaPurgeQueue).filter(MediaPurgeQueue.purged.is_(False)).count() == 0
