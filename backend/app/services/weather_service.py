"""Weather advisory evaluation, city-level caching, and threshold alerts (FR-05, FR-06, NFR-03)."""

from datetime import datetime, timedelta, timezone
import json

from sqlalchemy.orm import Session

from app.core.constants import CITIES
from app.core.security import ensure_utc
from app.integrations import weather_provider as wp
from app.models.plant import Plant
from app.models.user import User
from app.models.weather import WeatherAlert, WeatherForecastCache
from app.schemas.weather import AdvisoryItemOut, ForecastSampleOut, WeatherAdvisoriesOut

FROST_MAX_C = 0.0
HEAT_MIN_C = 35.0
HOUR_MS = 3600 * 1000
WINDOW_MS = 24 * HOUR_MS
MAX_AGE_MS = 3 * HOUR_MS
SAMPLE_STEP_MS = 3 * HOUR_MS
REFRESH_INTERVAL_MS = 1 * HOUR_MS


def _evaluate_samples(
    samples: list[dict[str, float | int]], fetched_at_ms: int | None, now_ms: int
) -> tuple[str, str | None, list[AdvisoryItemOut], list[ForecastSampleOut]]:
    if fetched_at_ms is None:
        return "unavailable", "missing", [], []
    if now_ms - fetched_at_ms > MAX_AGE_MS:
        return "unavailable", "stale", [], []

    end_ms = now_ms + WINDOW_MS
    in_window = sorted(
        (s for s in samples if now_ms - SAMPLE_STEP_MS <= int(s["at"]) <= end_ms),
        key=lambda s: int(s["at"]),
    )

    covers = (
        len(in_window) > 0
        and int(in_window[0]["at"]) <= now_ms + SAMPLE_STEP_MS
        and int(in_window[-1]["at"]) >= end_ms - SAMPLE_STEP_MS
        and all(
            int(in_window[i]["at"]) - int(in_window[i - 1]["at"]) <= SAMPLE_STEP_MS
            for i in range(1, len(in_window))
        )
    )
    if not covers:
        return "unavailable", "gap", [], []

    advisories: list[AdvisoryItemOut] = []
    frost_samples = [s for s in in_window if float(s["tempC"]) <= FROST_MAX_C]
    if frost_samples:
        coldest = min(float(s["tempC"]) for s in frost_samples)
        advisories.append(AdvisoryItemOut(type="frost", at=int(frost_samples[0]["at"]), tempC=coldest))

    heat_samples = [s for s in in_window if float(s["tempC"]) >= HEAT_MIN_C]
    if heat_samples:
        hottest = max(float(s["tempC"]) for s in heat_samples)
        advisories.append(AdvisoryItemOut(type="heat", at=int(heat_samples[0]["at"]), tempC=hottest))

    out_samples = [ForecastSampleOut(at=int(s["at"]), tempC=float(s["tempC"])) for s in in_window]
    return "ok", None, advisories, out_samples


def get_weather_advisories(
    db: Session, owner: User, *, refresh: bool = False, now: datetime | None = None
) -> WeatherAdvisoriesOut:
    """Evaluate frost/heat advisories for an owner's city and active outdoor plants."""
    city = CITIES.get(owner.city_id) if owner.city_id else None
    if city is None:
        return WeatherAdvisoriesOut(state="no_city", source=wp.weather_provider.source_name)

    outdoor_plants = (
        db.query(Plant)
        .filter(Plant.owner_id == owner.id, Plant.is_archived.is_(False), Plant.location == "outdoor")
        .order_by(Plant.id.asc())
        .all()
    )
    if not outdoor_plants:
        return WeatherAdvisoriesOut(
            state="no_outdoor",
            cityId=str(city["id"]),
            cityName=str(city["name"]),
            source=wp.weather_provider.source_name,
        )

    now_dt = ensure_utc(now or datetime.now(timezone.utc))
    now_ms = int(now_dt.timestamp() * 1000)
    city_id = str(city["id"])

    cache = db.query(WeatherForecastCache).filter(WeatherForecastCache.city_id == city_id).first()
    fetched_ms = int(ensure_utc(cache.fetched_at).timestamp() * 1000) if cache else None
    need_fetch = refresh or cache is None or (fetched_ms is not None and now_ms - fetched_ms > REFRESH_INTERVAL_MS)

    provider_problem: str | None = None
    from_cache = False

    if need_fetch:
        try:
            fresh = wp.weather_provider.fetch_forecast(float(city["lat"]), float(city["lon"]))
            raw_samples = [{"at": s.at, "tempC": s.tempC} for s in fresh]
            samples_json = json.dumps(raw_samples)
            expires_dt = now_dt + timedelta(hours=3)
            if cache is None:
                cache = WeatherForecastCache(
                    city_id=city_id,
                    location_lat=float(city["lat"]),
                    location_lon=float(city["lon"]),
                    samples_json=samples_json,
                    source_name=wp.weather_provider.source_name,
                    fetched_at=now_dt,
                    expires_at=expires_dt,
                )
                db.add(cache)
            else:
                cache.samples_json = samples_json
                cache.source_name = wp.weather_provider.source_name
                cache.fetched_at = now_dt
                cache.expires_at = expires_dt
            db.commit()
            db.refresh(cache)
            fetched_ms = now_ms
        except wp.WeatherProviderError as exc:
            provider_problem = exc.problem
            from_cache = cache is not None
    else:
        from_cache = True

    samples = json.loads(cache.samples_json) if cache else []
    state, reason, advisories, out_samples = _evaluate_samples(samples, fetched_ms, now_ms)

    if state == "ok" and advisories and cache is not None:
        for adv in advisories:
            db.add(
                WeatherAlert(
                    user_id=owner.id,
                    cache_id=cache.id,
                    city_id=city_id,
                    alert_type=adv.type,
                    forecast_temp_c=adv.tempC,
                    threshold_c=FROST_MAX_C if adv.type == "frost" else HEAT_MIN_C,
                    forecast_time=datetime.fromtimestamp(adv.at / 1000, tz=timezone.utc),
                    triggered_at=now_dt,
                )
            )
        db.commit()

    age_minutes = round((now_ms - fetched_ms) / 60000) if fetched_ms is not None else None
    return WeatherAdvisoriesOut(
        state=state,
        reason=reason,
        providerProblem=provider_problem,
        cityId=city_id,
        cityName=str(city["name"]),
        source=cache.source_name if cache else wp.weather_provider.source_name,
        demoData=False,
        fetchedAt=fetched_ms,
        ageMinutes=age_minutes,
        fromCache=from_cache,
        advisories=advisories,
        affectedPlants=[p.name for p in outdoor_plants] if state == "ok" else [],
        samples=out_samples,
    )
