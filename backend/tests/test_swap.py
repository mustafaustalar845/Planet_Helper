"""Stage 7 tests: non-commercial swap listings, requests, accept/close, messaging, reports, blocks."""

from dataclasses import replace
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import sessionmaker

from app.core import config
from app.core.database import build_engine, get_db, init_db
from app.integrations import image_sanitizer
from app.seed import DEMO_PASSWORD, seed_initial_data
from main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch):
    db_file = tmp_path / "test_swap.db"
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
            r1 = tc.post("/api/auth/login", json={"email": "demo1@leafguard.test", "password": DEMO_PASSWORD}).json()
            r2 = tc.post("/api/auth/login", json={"email": "demo2@leafguard.test", "password": DEMO_PASSWORD}).json()
            r3 = tc.post(
                "/api/auth/register",
                json={"email": "owner3@leafguard.test", "password": "leafguard-owner3-2026", "kvkkAck": True},
            ).json()
            yield (
                tc,
                (r1["user"]["id"], {"Authorization": f"Bearer {r1['token']}"}),
                (r2["user"]["id"], {"Authorization": f"Bearer {r2['token']}"}),
                (r3["user"]["id"], {"Authorization": f"Bearer {r3['token']}"}),
            )
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()


def test_swap_content_filters_reject_price_phone_and_address(client):
    tc, (_, h1), _, _ = client

    bad_price = tc.post(
        "/api/swap/listings",
        json={
            "title": "Lavanta fidesi 20 TL",
            "kind": "seedling",
            "speciesText": "Lavanta",
            "quantity": 2,
            "cityId": "istanbul",
            "description": "",
        },
        headers=h1,
    )
    assert bad_price.status_code == 422
    assert bad_price.json()["fields"]["title"] == "swap.err.price"

    bad_phone = tc.post(
        "/api/swap/listings",
        json={
            "title": "Lavanta fidesi",
            "kind": "seedling",
            "speciesText": "Lavanta",
            "quantity": 2,
            "cityId": "istanbul",
            "description": "Bana 0532 111 22 33 üzerinden ulaşın",
        },
        headers=h1,
    )
    assert bad_phone.status_code == 422
    assert bad_phone.json()["fields"]["description"] == "swap.err.phone"

    bad_addr = tc.post(
        "/api/swap/listings",
        json={
            "title": "Lavanta fidesi",
            "kind": "seedling",
            "speciesText": "Lavanta",
            "quantity": 2,
            "cityId": "istanbul",
            "description": "Moda mah. Çiçek sokak no: 4",
        },
        headers=h1,
    )
    assert bad_addr.status_code == 422
    assert bad_addr.json()["fields"]["description"] == "swap.err.address"


def test_swap_lifecycle_accept_closes_listing_and_declines_others(client):
    tc, (_, h1), (_, h2), (_, h3) = client

    # Owner 1 creates a listing
    created = tc.post(
        "/api/swap/listings",
        json={
            "title": "Aloe yavruları",
            "kind": "seedling",
            "speciesText": "Aloe vera",
            "quantity": 2,
            "cityId": "istanbul",
            "description": "Köklü, küçük saksıda.",
        },
        headers=h1,
    )
    assert created.status_code == 201
    lid = created.json()["id"]

    # Owner 1 cannot see own listing in open marketplace or request own listing
    assert tc.get("/api/swap/listings", headers=h1).json() == []
    assert tc.post(f"/api/swap/listings/{lid}/requests", json={}, headers=h1).status_code == 403

    # Owner 2 sees listing with city filter and submits request + initial message
    found = tc.get("/api/swap/listings?city=istanbul&q=aloe", headers=h2).json()
    assert [x["id"] for x in found] == [lid]

    req2 = tc.post(
        f"/api/swap/listings/{lid}/requests",
        json={"message": "Merhaba, takas yapabiliriz."},
        headers=h2,
    )
    assert req2.status_code == 200
    r2_id = req2.json()["id"]

    # Duplicate request from Owner 2 returns the same request
    req2_dup = tc.post(f"/api/swap/listings/{lid}/requests", json={}, headers=h2)
    assert req2_dup.json()["id"] == r2_id

    # Owner 3 also submits a request
    req3 = tc.post(f"/api/swap/listings/{lid}/requests", json={}, headers=h3)
    assert req3.status_code == 200
    r3_id = req3.json()["id"]

    # Owner 1 sees pendingCount == 2
    mine = tc.get("/api/swap/listings/mine", headers=h1).json()
    assert mine[0]["pendingCount"] == 2

    # Owner 1 chats with Owner 2; phone number in message is rejected
    bad_msg = tc.post(
        f"/api/swap/requests/{r2_id}/messages",
        json={"text": "0555 444 33 22 ara"},
        headers=h1,
    )
    assert bad_msg.status_code == 422

    ok_msg = tc.post(
        f"/api/swap/requests/{r2_id}/messages",
        json={"text": "Hafta sonu Kadıköy iskelesinde buluşabiliriz."},
        headers=h1,
    )
    assert ok_msg.status_code == 200
    assert len(tc.get(f"/api/swap/requests/{r2_id}/messages", headers=h2).json()) == 2

    # Owner 3 cannot read Owner 2's messages
    assert tc.get(f"/api/swap/requests/{r2_id}/messages", headers=h3).status_code == 404

    # Owner 1 accepts Owner 2's request -> listing closes, Owner 3's request becomes declined
    acc = tc.post(f"/api/swap/requests/{r2_id}/accept", headers=h1)
    assert acc.status_code == 200
    assert acc.json()["status"] == "accepted"

    detail = tc.get(f"/api/swap/listings/{lid}", headers=h1).json()
    assert detail["status"] == "closed"
    statuses = {r["id"]: r["status"] for r in detail["requests"]}
    assert statuses[r2_id] == "accepted"
    assert statuses[r3_id] == "declined"


def test_reports_and_blocking(client):
    tc, (u1, h1), (u2, h2), _ = client

    lid = tc.post(
        "/api/swap/listings",
        json={
            "title": "Fesleğen fidesi",
            "kind": "seedling",
            "speciesText": "Fesleğen",
            "quantity": 3,
            "cityId": "ankara",
        },
        headers=h1,
    ).json()["id"]

    # Report listing
    rep = tc.post(
        "/api/reports",
        json={"targetType": "listing", "targetId": lid, "reason": "Spam"},
        headers=h2,
    )
    assert rep.status_code == 200

    # Owner 2 blocks Owner 1 -> Owner 1's listings disappear and requests are blocked
    blk = tc.post("/api/blocks", json={"target": u1}, headers=h2)
    assert blk.status_code == 200
    assert [b["userId"] for b in tc.get("/api/blocks", headers=h2).json()] == [u1]
    assert tc.get("/api/swap/listings", headers=h2).json() == []
    assert tc.post(f"/api/swap/listings/{lid}/requests", json={}, headers=h2).status_code == 403

    # Unblock restores visibility
    unblk = tc.delete(f"/api/blocks/{u1}", headers=h2)
    assert unblk.status_code == 200
    assert len(tc.get("/api/swap/listings", headers=h2).json()) == 1
