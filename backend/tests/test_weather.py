"""Stage 4 tests: weather advisories, city/outdoor preconditions, thresholds, cache, and provider errors."""

from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import sessionmaker

from app.core.database import build_engine, get_db, init_db
from app.integrations import weather_provider as wp
from app.integrations.weather_provider import ForecastSample, IWeatherProvider, WeatherProviderError
from app.models.weather import WeatherForecastCache
from app.seed import DEMO_PASSWORD, seed_initial_data
from main import app


class FakeWeatherProvider(IWeatherProvider):
    source_name = "OpenWeather"

    def __init__(self, samples: list[ForecastSample] | None = None, error: str | None = None) -> None:
        self.samples = samples or []
        self.error = error
        self.calls = 0

    def fetch_forecast(self, lat: float, lon: float) -> list[ForecastSample]:
        self.calls += 1
        if self.error:
            raise WeatherProviderError(self.error)
        return self.samples


def _build_24h_samples(temps: list[float]) -> list[ForecastSample]:
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    step = 3 * 3600 * 1000
    return [ForecastSample(at=now_ms + i * step, tempC=temps[i % len(temps)]) for i in range(10)]


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_weather.db"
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
            token = tc.post(
                "/api/auth/login",
                json={"email": "demo1@leafguard.test", "password": DEMO_PASSWORD},
            ).json()["token"]
            yield tc, {"Authorization": f"Bearer {token}"}, TestingSession
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()


def test_no_city_and_no_outdoor_skip_provider(client, monkeypatch):
    tc, headers, _ = client
    fake = FakeWeatherProvider(samples=_build_24h_samples([20.0]))
    monkeypatch.setattr(wp, "weather_provider", fake)

    # Clear city -> no_city
    tc.patch("/api/auth/me", json={"cityId": None}, headers=headers)
    r1 = tc.get("/api/weather/advisories", headers=headers)
    assert r1.status_code == 200
    assert r1.json()["state"] == "no_city"
    assert fake.calls == 0

    # Set city, add only indoor plant -> no_outdoor
    tc.patch("/api/auth/me", json={"cityId": "istanbul"}, headers=headers)
    tc.post(
        "/api/plants",
        json={
            "name": "Salon monsterası",
            "speciesId": "monstera",
            "location": "indoor",
            "wateringIntervalDays": 7,
            "intervalSource": "suggested",
        },
        headers=headers,
    )
    r2 = tc.get("/api/weather/advisories", headers=headers)
    assert r2.status_code == 200
    assert r2.json()["state"] == "no_outdoor"
    assert fake.calls == 0


def test_frost_heat_thresholds_and_normal_range(client, monkeypatch):
    tc, headers, _ = client
    tc.post(
        "/api/plants",
        json={
            "name": "Balkon fesleğeni",
            "speciesId": "basil",
            "location": "outdoor",
            "wateringIntervalDays": 2,
            "intervalSource": "suggested",
        },
        headers=headers,
    )

    # Normal temperatures (1 C .. 34 C) -> no advisories
    monkeypatch.setattr(wp, "weather_provider", FakeWeatherProvider(samples=_build_24h_samples([1.0, 18.0, 34.0])))
    normal = tc.get("/api/weather/advisories?refresh=1", headers=headers).json()
    assert normal["state"] == "ok"
    assert normal["advisories"] == []
    assert normal["affectedPlants"] == ["Balkon fesleğeni"]

    # Frost (<= 0 C) and Heat (>= 35 C) -> exactly 1 card per type
    monkeypatch.setattr(
        wp,
        "weather_provider",
        FakeWeatherProvider(samples=_build_24h_samples([-2.5, 0.0, 35.0, 38.0])),
    )
    extreme = tc.get("/api/weather/advisories?refresh=1", headers=headers).json()
    assert extreme["state"] == "ok"
    by_type = {a["type"]: a for a in extreme["advisories"]}
    assert set(by_type.keys()) == {"frost", "heat"}
    assert by_type["frost"]["tempC"] == -2.5
    assert by_type["heat"]["tempC"] == 38.0


def test_cache_fallback_and_stale_unavailable(client, monkeypatch):
    tc, headers, TestingSession = client
    tc.post(
        "/api/plants",
        json={
            "name": "Domates",
            "speciesId": "tomato",
            "location": "outdoor",
            "wateringIntervalDays": 2,
            "intervalSource": "suggested",
        },
        headers=headers,
    )

    # Missing cache + provider error -> unavailable(missing)
    monkeypatch.setattr(wp, "weather_provider", FakeWeatherProvider(error="provider_error"))
    miss = tc.get("/api/weather/advisories", headers=headers).json()
    assert miss["state"] == "unavailable"
    assert miss["reason"] == "missing"
    assert miss["providerProblem"] == "provider_error"
    assert miss["advisories"] == []

    # Populate cache successfully
    good_provider = FakeWeatherProvider(samples=_build_24h_samples([-1.0, 15.0]))
    monkeypatch.setattr(wp, "weather_provider", good_provider)
    fresh = tc.get("/api/weather/advisories", headers=headers).json()
    assert fresh["state"] == "ok"
    assert fresh["fromCache"] is False
    assert good_provider.calls == 1

    # Second call without refresh uses cache (no provider call)
    cached = tc.get("/api/weather/advisories", headers=headers).json()
    assert cached["state"] == "ok"
    assert cached["fromCache"] is True
    assert good_provider.calls == 1

    # Refresh with provider timeout falls back to recent cache (<3h)
    monkeypatch.setattr(wp, "weather_provider", FakeWeatherProvider(error="timeout"))
    fallback = tc.get("/api/weather/advisories?refresh=1", headers=headers).json()
    assert fallback["state"] == "ok"
    assert fallback["fromCache"] is True
    assert fallback["providerProblem"] == "timeout"

    # Age cache past 3 hours -> unavailable(stale), no advisories
    with TestingSession() as db:
        row = db.query(WeatherForecastCache).filter(WeatherForecastCache.city_id == "istanbul").one()
        row.fetched_at = datetime.now(timezone.utc) - timedelta(hours=4)
        db.commit()

    stale = tc.get("/api/weather/advisories?refresh=1", headers=headers).json()
    assert stale["state"] == "unavailable"
    assert stale["reason"] == "stale"
    assert stale["advisories"] == []
