"""Shared domain constants aligned with the frontend reference tables."""

import re

PASSWORD_MIN = 15
PASSWORD_MAX = 128
MAX_FAILED_LOGIN_ATTEMPTS = 5
LOGIN_LOCK_SECONDS = 30

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")

CITIES: dict[str, dict[str, object]] = {
    "adana": {"id": "adana", "name": "Adana", "lat": 37.0, "lon": 35.32},
    "ankara": {"id": "ankara", "name": "Ankara", "lat": 39.93, "lon": 32.86},
    "antalya": {"id": "antalya", "name": "Antalya", "lat": 36.9, "lon": 30.7},
    "bursa": {"id": "bursa", "name": "Bursa", "lat": 40.19, "lon": 29.06},
    "diyarbakir": {"id": "diyarbakir", "name": "Diyarbakır", "lat": 37.91, "lon": 40.24},
    "erzurum": {"id": "erzurum", "name": "Erzurum", "lat": 39.9, "lon": 41.27},
    "eskisehir": {"id": "eskisehir", "name": "Eskişehir", "lat": 39.78, "lon": 30.52},
    "gaziantep": {"id": "gaziantep", "name": "Gaziantep", "lat": 37.07, "lon": 37.38},
    "istanbul": {"id": "istanbul", "name": "İstanbul", "lat": 41.01, "lon": 28.98},
    "izmir": {"id": "izmir", "name": "İzmir", "lat": 38.42, "lon": 27.14},
    "kayseri": {"id": "kayseri", "name": "Kayseri", "lat": 38.73, "lon": 35.49},
    "konya": {"id": "konya", "name": "Konya", "lat": 37.87, "lon": 32.48},
    "mersin": {"id": "mersin", "name": "Mersin", "lat": 36.8, "lon": 34.63},
    "samsun": {"id": "samsun", "name": "Samsun", "lat": 41.29, "lon": 36.33},
    "trabzon": {"id": "trabzon", "name": "Trabzon", "lat": 41.0, "lon": 39.72},
}
