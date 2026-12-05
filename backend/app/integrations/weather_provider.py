"""Weather forecast provider adapter (Adapter pattern, FR-06, NFR-02, NFR-03)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass

import requests

from app.core.config import settings

PROVIDER_TIMEOUT_SECONDS = 3.0


@dataclass(frozen=True)
class ForecastSample:
    at: int  # epoch milliseconds
    tempC: float


class WeatherProviderError(Exception):
    """Raised when the external weather provider times out or fails."""

    def __init__(self, problem: str) -> None:
        super().__init__(problem)
        self.problem = problem  # "timeout" | "provider_error"


class IWeatherProvider(ABC):
    """Adapter interface for fetching forecast samples."""

    source_name: str = "OpenWeather"

    @abstractmethod
    def fetch_forecast(self, lat: float, lon: float) -> list[ForecastSample]:
        """Fetch metric forecast samples covering at least the next 24 hours."""


class OpenWeatherMapAdapter(IWeatherProvider):
    """OpenWeatherMap 5-day / 3-hour forecast adapter with 3-second timeout."""

    source_name = "OpenWeather"
    base_url = "https://api.openweathermap.org/data/2.5/forecast"

    def fetch_forecast(self, lat: float, lon: float) -> list[ForecastSample]:
        api_key = settings.openweather_api_key.strip()
        if not api_key:
            raise WeatherProviderError("provider_error")

        try:
            resp = requests.get(
                self.base_url,
                params={"lat": lat, "lon": lon, "units": "metric", "appid": api_key},
                timeout=PROVIDER_TIMEOUT_SECONDS,
            )
            resp.raise_for_status()
            data = resp.json()
        except requests.Timeout as exc:
            raise WeatherProviderError("timeout") from exc
        except (requests.RequestException, ValueError) as exc:
            raise WeatherProviderError("provider_error") from exc

        items = data.get("list")
        if not isinstance(items, list) or not items:
            raise WeatherProviderError("provider_error")

        samples: list[ForecastSample] = []
        for item in items:
            dt_sec = item.get("dt")
            main = item.get("main") or {}
            temp = main.get("temp")
            if dt_sec is None or temp is None:
                continue
            samples.append(ForecastSample(at=int(dt_sec) * 1000, tempC=round(float(temp), 1)))

        if not samples:
            raise WeatherProviderError("provider_error")
        return samples


weather_provider: IWeatherProvider = OpenWeatherMapAdapter()
