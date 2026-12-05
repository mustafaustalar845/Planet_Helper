"""Stage 3 tests: plants CRUD, ownership isolation, manual interval lock, idempotent care, EXIF-free photo."""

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


def _make_jpeg_with_exif() -> bytes:
    img = Image.new("RGB", (320, 320), color=(40, 140, 60))
    exif = Image.Exif()
    exif[0x010F] = "TestCameraMaker"
    exif[0x0110] = "TestCameraModel"
    buf = BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    return buf.getvalue()


@pytest.fixture()
def client(tmp_path: Path, monkeypatch):
    """TestClient with isolated SQLite DB and temporary media_store directory."""
    db_file = tmp_path / "test_plants.db"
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
            yield tc, {"Authorization": f"Bearer {t1}"}, {"Authorization": f"Bearer {t2}"}
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()


def test_plant_crud_validation_and_ownership_isolation(client):
    tc, h1, h2 = client

    # Species search
    sp = tc.get("/api/species?q=fesle", headers=h1)
    assert sp.status_code == 200
    assert any(item["id"] == "basil" for item in sp.json())

    # Reject 0 and 2.5 watering intervals
    bad_zero = tc.post(
        "/api/plants",
        json={
            "name": "Balkon fesleğeni",
            "speciesId": "basil",
            "location": "outdoor",
            "wateringIntervalDays": 0,
            "intervalSource": "manual",
        },
        headers=h1,
    )
    assert bad_zero.status_code == 422

    bad_float = tc.post(
        "/api/plants",
        json={
            "name": "Balkon fesleğeni",
            "speciesId": "basil",
            "location": "outdoor",
            "wateringIntervalDays": 2.5,
            "intervalSource": "manual",
        },
        headers=h1,
    )
    assert bad_float.status_code == 422

    # Create valid plant with manual interval 5
    created = tc.post(
        "/api/plants",
        json={
            "name": "Balkon fesleğeni",
            "speciesId": "basil",
            "location": "outdoor",
            "wateringIntervalDays": 5,
            "intervalSource": "manual",
            "note": "Güneşli köşe",
        },
        headers=h1,
    )
    assert created.status_code == 201
    plant = created.json()
    pid = plant["id"]
    assert plant["wateringIntervalDays"] == 5
    assert plant["intervalSource"] == "manual"
    assert plant["nextWateringDate"]

    # Manual interval must NOT be overwritten by suggested value on PATCH
    patched = tc.patch(
        f"/api/plants/{pid}",
        json={"wateringIntervalDays": 2, "intervalSource": "suggested"},
        headers=h1,
    )
    assert patched.status_code == 200
    assert patched.json()["wateringIntervalDays"] == 5
    assert patched.json()["intervalSource"] == "manual"

    # Another owner (demo2) must get 404 and not see demo1's plants
    assert tc.get(f"/api/plants/{pid}", headers=h2).status_code == 404
    assert tc.patch(f"/api/plants/{pid}", json={"name": "Hijack"}, headers=h2).status_code == 404
    assert tc.get("/api/plants", headers=h2).json() == []


def test_care_events_idempotency_and_archive(client):
    tc, h1, _ = client
    pid = tc.post(
        "/api/plants",
        json={
            "name": "Bilinmeyen sukulent",
            "speciesId": "unknown",
            "location": "indoor",
            "wateringIntervalDays": 10,
            "intervalSource": "manual",
        },
        headers=h1,
    ).json()["id"]

    # Log watering with Idempotency-Key twice -> only 1 event created
    r1 = tc.post(
        f"/api/plants/{pid}/care-events",
        json={"type": "water"},
        headers={**h1, "Idempotency-Key": "idem-water-1"},
    )
    assert r1.status_code == 200
    assert r1.json()["duplicate"] is False
    ev_id = r1.json()["event"]["id"]

    r2 = tc.post(
        f"/api/plants/{pid}/care-events",
        json={"type": "water"},
        headers={**h1, "Idempotency-Key": "idem-water-1"},
    )
    assert r2.status_code == 200
    assert r2.json()["duplicate"] is True
    assert r2.json()["event"]["id"] == ev_id

    events = tc.get(f"/api/plants/{pid}/care-events", headers=h1).json()
    assert len(events) == 1

    # Archive blocks new care events with 409 plant_archived
    arch = tc.post(f"/api/plants/{pid}/archive", headers=h1)
    assert arch.status_code == 200
    assert arch.json()["archived"] is True

    blocked = tc.post(
        f"/api/plants/{pid}/care-events",
        json={"type": "water"},
        headers={**h1, "Idempotency-Key": "idem-water-2"},
    )
    assert blocked.status_code == 409
    assert blocked.json()["code"] == "plant_archived"

    restored = tc.post(f"/api/plants/{pid}/restore", headers=h1)
    assert restored.status_code == 200
    assert restored.json()["archived"] is False


def test_plant_photo_upload_strips_exif_and_rejects_invalid(client):
    tc, h1, h2 = client
    pid = tc.post(
        "/api/plants",
        json={
            "name": "Monstera",
            "speciesId": "monstera",
            "location": "indoor",
            "wateringIntervalDays": 7,
            "intervalSource": "suggested",
        },
        headers=h1,
    ).json()["id"]

    # Fake JPEG bytes rejected with 422 invalid_file
    bad = tc.post(
        f"/api/plants/{pid}/photo",
        files={"image": ("fake.jpg", b"not-a-real-image", "image/jpeg")},
        headers=h1,
    )
    assert bad.status_code == 422
    assert bad.json()["code"] == "invalid_file"

    # Real JPEG with EXIF/GPS is accepted and re-encoded without EXIF
    raw_with_exif = _make_jpeg_with_exif()
    ok = tc.post(
        f"/api/plants/{pid}/photo",
        files={"image": ("leaf.jpg", raw_with_exif, "image/jpeg")},
        headers=h1,
    )
    assert ok.status_code == 200
    assert ok.json()["hasPhoto"] is True

    # Owner can fetch JPEG; EXIF must be empty
    fetched = tc.get(f"/api/plants/{pid}/photo", headers=h1)
    assert fetched.status_code == 200
    assert fetched.headers["content-type"] == "image/jpeg"
    with Image.open(BytesIO(fetched.content)) as saved_img:
        assert len(saved_img.getexif()) == 0

    # Other owner cannot access photo
    assert tc.get(f"/api/plants/{pid}/photo", headers=h2).status_code == 404

    # Delete photo
    deleted = tc.delete(f"/api/plants/{pid}/photo", headers=h1)
    assert deleted.status_code == 204
    assert tc.get(f"/api/plants/{pid}/photo", headers=h1).status_code == 404
