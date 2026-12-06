# LeafGuard — Technical Architecture & Tech Stack Decisions

## 1. System Overview
LeafGuard is a modular web application built on a decoupled Client-Server architecture containerized with Docker Compose. It handles owner authentication and role isolation, personal plant inventories and idempotent care tracking (`Europe/Istanbul`), city-level frost and heat advisories via a Cache-First weather integration, private EXIF-stripped leaf photo cases (`D1–D6` screening gate with safe fallback and optional consented expert review), and a non-commercial seedling swap preview.

## 2. Technology Stack & Justifications
- **Frontend (React 18 + Vite 5 + Tailwind CSS 4):** Component-based SPA (`frontend/`) using a unified API adapter (`httpApi` vs. `mockApi` via `VITE_USE_MOCK`) so UI flows, i18n (`TR`/`EN`), and unit tests can run independently or against FastAPI.
- **Backend & REST API (Python 3.11 + FastAPI + Uvicorn):** Exposes typed REST endpoints under `/api/*` with Pydantic validation, `hashlib.scrypt` password hashing, `UserSession` (`jti`) JWT revocation, login lockout, RBAC/ownership isolation (`NFR-01`), and automatic OpenAPI docs (`/docs`).
- **Image Sanitization & Screening Gate (Pillow + `IDiseaseClassificationStrategy`):** Strips EXIF/GPS metadata server-side on image intake (`NFR-05`), stores photos privately outside public URLs (`MEDIA_STORE_DIR` + 24h `MediaPurgeQueue`), and evaluates `D1–D6` in order (`ml_screening.py`). While no `NFR-07`-validated classifier is deployed, `NullScreeningStrategy` safely returns `D4` (`unavailable`) without fabricating scores or treatment recommendations.
- **Database (SQLite + SQLAlchemy 2.0):** Relational database (`leafguard.db`, 17 ORM tables) enforcing foreign keys (`PRAGMA foreign_keys = ON`) and transactional idempotency keys for care logs and case uploads.
- **Species Metadata & External Weather API:**
  - *Botanical Species Cache (`LocalCachedPlantProvider`):* Serves approved species metadata and default watering intervals from the seeded local `species_metadata` table via `IPlantMetadataProvider`.
  - *OpenWeatherMap API (`OpenWeatherMapAdapter`):* Fetches 5-day / 3-hour metric forecasts over server-side HTTPS (`3s` timeout, key kept off the client per `NFR-02`), backed by a city-shared `weather_forecast_cache` enforcing a 3-hour maximum age and 24-hour coverage check (`NFR-03`).
- **Containerization (Docker & Docker Compose):** `docker-compose.yml` runs `leafguard_frontend` (`:5173`) and `leafguard_backend` (`:8000`) consistently across developer machines.
