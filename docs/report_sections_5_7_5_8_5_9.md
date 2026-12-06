# LeafGuard — Report Sections 5.7, 5.8, and 5.9

> **Role:** System Architect / Software Design & Architecture Analysis  
> **Project:** LeafGuard — Plant care for home and balcony (photo screening model not delivered)  
> **Course:** SWE307 – Software Systems Analysis and Design  
> **Aligned Artifacts:** [README.md](../README.md), [architecture.md](./architecture.md), [api-contract.md](./frontend/api-contract.md), [BACKEND_HANDOVER.md](../backend/BACKEND_HANDOVER.md), [docker-compose.yml](../docker-compose.yml), and `usecasemodeling.png`

---

## 5.7 Software Design

This section translates the functional requirements (`FR-01`–`FR-12`, `NFR-01`–`NFR-08`) and analysis models (`usecasemodeling.png` and Section 5.6 activity diagrams) into object-oriented structural and behavioral software designs using UML 2.5 notations. All PlantUML source blocks are maintained in [diagrams_plantuml.md](./diagrams_plantuml.md) alongside their rendered `.svg` artifacts under [docs/diagrams of architecture/](./diagrams%20of%20architecture/).

### 5.7.1 UML Class Diagram
![LeafGuard UML Class Diagram](./diagrams%20of%20architecture/LeafGuard_Class_Diagram.svg)
*(Source: [LeafGuard_Class_Diagram.puml](./diagrams%20of%20architecture/LeafGuard_Class_Diagram.puml))*

The UML Class Diagram models the implemented domain entities, design-pattern abstractions, backend services, and enumerations of the LeafGuard platform:

- **User Hierarchy & Session Security (`User`, `PlantOwner`, `AgriculturalExpert`, `UserSession`):**
  - `User` models shared identity, authentication (`displayName`, `email`, `passwordHash`), optional `cityId` preference (resolved server-side via the `CITIES` lookup table), `kvkkConsent`, and brute-force lockout fields (`failedLoginCount`, `lockedUntil`). Only `owner` accounts self-register (`registerOwner()`), whereas `expert` accounts (`expertiseField`, `licenseNumber`) are provisioned externally (`FR-01`).
  - `UserSession` stores JWT token identifiers (`jti`, `expiresAt`, `revoked`), enabling server-side session invalidation on logout, password change, and account deletion.
- **Plant Care & Automated Scheduling (`Plant`, `SpeciesMetadata`, `CareEvent`):**
  - Each `Plant` tracks `location` (`indoor` | `outdoor`), `isArchived` (archiving hides from due lists and weather checks without breaking linked photo cases per `FR-02`), `wateringIntervalDays`, `intervalSource` (`manual` vs. `suggested`, ensuring suggested values never overwrite manual edits per `FR-03`), plus optional `fertilizeEveryDays`, `repotEveryMonths`, and private `photoPath`.
  - `Plant` references seeded `SpeciesMetadata` (`speciesId` string key or `"unknown"`) via `LocalCachedPlantProvider` and composes (`*--`) idempotent `CareEvent` records (`water` | `fertilize` | `repot`, keyed by `(owner_id, idempotency_key)`). Due dates (`nextWateringDate`) are calculated in `Europe/Istanbul` from `last_watered_at` or `created_at` (`FR-04`).
- **Private Leaf Photo Case, Screening & Multi-Round Expert Review (`DiseaseDiagnosis`, `ExpertReview`, `ReviewHistoryEvent`, `MediaPurgeQueue`):**
  - `DiseaseDiagnosis` tracks `submissionKey`, private EXIF-stripped `imagePath`, `photoCount`, decision-table outcomes (`outcomeRule`: `D1`–`D6`, `outcomeCode`: `retake` | `unsupported` | `unavailable` | `inconclusive` | `provisional`), `isSharedWithExpert`, `reviewStatus` (`not_requested` | `requested` | `reviewed` | `another_photo_requested`), and `isDeleted` (`FR-07`–`FR-11`).
  - Cases remain **private by default** (`isSharedWithExpert = false`). Explicit owner consent creates an active review request (`reviewStatus = requested`). When an `AgriculturalExpert` replies with `another_photo`, the owner can upload a replacement photo (`POST /api/cases/{id}/photos`), which re-runs screening and returns the case to `requested`—supported by a `1:N` relationship to `ExpertReview` and an ordered `ReviewHistoryEvent` timeline. Deleted or replaced photo paths are queued in `MediaPurgeQueue` for physical deletion within 24 hours (`NFR-05`).
- **City-Level Weather Advisories (`WeatherForecastCache`, `WeatherAlert`, `WeatherService`):**
  - `WeatherForecastCache` stores 3-hour-step 24h+ samples (`samplesJson`) keyed uniquely by `cityId` and shared across all owners in that city. `WeatherService` evaluates thresholds (`<= 0.0` °C `frost`, `>= 35.0` °C `heat`) only when `cityId` is valid and at least one active outdoor plant exists (`FR-05`, `FR-06`).
- **Community Seedling Swap (`SeedlingSwapListing`, `SwapRequest`):**
  - Models the strictly **non-commercial** exchange workflow (`FR-12`). Listings contain `title`, `kind` (`seedling` | `seed` | `cutting`), `speciesText`, `quantity`, `cityId` (city-level only), and optional `photoPath`, with zero price, currency, payment, or street address fields. Accepting one `SwapRequest` closes the listing and sets other pending requests to `declined`.
- **Strategy & Adapter Abstractions:**
  - `IDiseaseClassificationStrategy` (`NullScreeningStrategy` returning `D4` until an `NFR-07`-validated `ValidatedMLStrategy` is deployed).
  - `IPlantMetadataProvider` (`LocalCachedPlantProvider`) and `IWeatherProvider` (`OpenWeatherMapAdapter`, 3-second timeout).

---

### 5.7.2 UML Sequence Diagram
![Sequence Diagram: On-Demand City Weather Advisories & 3h Cache](./diagrams%20of%20architecture/LeafGuard_Seq_Weather_Alerts.svg)
*(Source: [LeafGuard_Seq_Weather_Alerts.puml](./diagrams%20of%20architecture/LeafGuard_Seq_Weather_Alerts.puml))*

The Sequence Diagram specifies runtime object interactions for LeafGuard's **Cache-First City Weather Advisory** flow (`FR-05`, `FR-06`, `NFR-03`) inside a UML 2.5 `sd` frame (`:PlantOwner`, `:WebFrontend`, `:WeatherService`, `:SQLAlchemySession`, `:OpenWeatherMapAdapter`, `:OpenWeatherMapAPI`):

- **Precondition Gate (`state = "no_city"` vs. `state = "no_outdoor"`):**
  - Triggered when the `:PlantOwner` loads or refreshes the dashboard (`GET /api/weather/advisories?refresh=0|1`). `:WeatherService` checks `owner.city_id` against the server `CITIES` coordinate map and queries active outdoor plants (`location = "outdoor"`, `is_archived = false`). Missing prerequisites immediately return `no_city` or `no_outdoor` with zero external calls (`FR-05`).
- **1-Hour Auto-Refresh & Explicit Refresh Gate:**
  - `:WeatherService` loads the shared `WeatherForecastCache` row for `city_id`. When `refresh == 0` and `(now - fetched_at) <= 1h`, `fromCache = true` and **no external API call is made**. Otherwise, `:OpenWeatherMapAdapter.fetch_forecast(lat, lon)` calls `:OpenWeatherMapAPI` with a strict **3-second timeout** (`PROVIDER_TIMEOUT_SECONDS = 3.0`), upserting `weather_forecast_cache` with `expires_at = now + 3h` on success. On timeout or provider error, `providerProblem` is recorded and the existing cache is retained if present.
- **Strict 3-Hour Freshness & 24-Hour Coverage Evaluation (`NFR-03`):**
  - `_evaluate_samples()` accepts the forecast **only** if `now - fetched_at <= 3h` and the samples cover the next 24 hours without gaps exceeding 3 hours. Valid forecasts detect `frost` (`<= 0.0 °C`) and `heat` (`>= 35.0 °C`), persist `WeatherAlert` rows, and return `state = "ok"`. If missing, older than 3 hours (`reason = "stale"`), or incomplete (`reason = "gap"`), `:WeatherService` strictly returns `state = "unavailable"` with `advisories = []` so misleading stale alerts are never displayed.

---

### 5.7.3 UML State Machine Diagram
![State Machine: Photo Case & Screening Lifecycle](./diagrams%20of%20architecture/LeafGuard_State_DiseaseDiagnosis.svg)
*(Source: [LeafGuard_State_DiseaseDiagnosis.puml](./diagrams%20of%20architecture/LeafGuard_State_DiseaseDiagnosis.puml))*

The State Machine Diagram captures the implemented event-driven lifecycle of `DiseaseDiagnosis`:

- **`[*] -> ValidatingIntake`:** Rejects empty/oversized (`> 5 MiB`), non-JPEG/PNG, or corrupt images (**Rule D1**, `422 invalid_file`) and archived plants (`409 plant_not_active`) without creating a case. Valid uploads strip EXIF/GPS metadata via Pillow (`sanitize_image_bytes()`) and save a private JPEG under `MEDIA_STORE_DIR/cases/`.
- **Screening Gate (`D2`–`D6`):** Evaluates `quality_gate` (`min(width, height) >= 256` and `25.0 <= brightness <= 235.0`): unusable photos enter `RetakeRequired` (`D2`, cannot be shared with experts); usable photos enter **`EligiblePrivateCase` (Private by Default)** where `outcome_gate` selects `UnsupportedSpecies` (`D3`), `ScreeningUnavailable` (`D4`, current default under `NullScreeningStrategy`), `Inconclusive` (`D5`), or `ProvisionalResult` (`D6`). Both `RetakeRequired` and `EligiblePrivateCase` allow `replaceCasePhoto()` (`POST /api/cases/{id}/photos`), queueing the superseded file into `MediaPurgeQueue` (24h).
- **Explicit Expert Review (`ExpertReviewProcess`):** Calling `requestExpertReview(consent=true)` sets `is_shared_with_expert = true` and `review_status = "requested"`. From `Requested`, an expert either submits a final observation (`ExpertResponded`, `review_status = "reviewed"`) or requests a clearer image (`AnotherPhotoRequested`, `review_status = "another_photo_requested"`). Replacing the photo from `AnotherPhotoRequested` re-runs screening and automatically returns the case to `Requested`.
- **Deletion & Purge:** `deleteCase()` immediately sets `is_deleted = true`, revokes `is_shared_with_expert`, and queues the file in `MediaPurgeQueue` for physical deletion within 24 hours (`NFR-05`).

---

### 5.7.4 UML Component Diagram
![LeafGuard UML Component Diagram](./diagrams%20of%20architecture/LeafGuard_Component_Diagram.svg)
*(Source: [LeafGuard_Component_Diagram.puml](./diagrams%20of%20architecture/LeafGuard_Component_Diagram.puml))*

Following UML 2.5 ball-and-socket assembly connectors (`o-` / `-(`) and usage dependencies (`..>`), the Component Diagram maps the deployed frontend and backend modules:

- **Client Presentation:** `WebFrontend (React + Vite SPA)` provides `ILeafGuardUI` and consumes `IRestAPI (/api/*)` from `BackendAPI (FastAPI)`.
- **Backend API & Domain Services:** `BackendAPI` routes requests to six modular service components: `AuthService` (`IAuth`), `SwapService` (`ISwap`), `ExpertService` (`IExpert`), `CaseService` (`ICase`), `PlantService` (`IPlant`), and `WeatherService` (`IWeather`).
- **Persistence, Media & Integrations:** All six services use `ISQLAlchemySession` (`SQLite (leafguard.db) — 17 ORM Tables`), and image-handling services use `IImageSanitizer` (`ImageSanitizer & MediaStore` with Pillow EXIF stripping and `MediaPurgeQueue`). `CaseService` invokes `IDiseaseClassificationStrategy` (`NullScreeningStrategy` / pluggable ML), `PlantService` reads seeded `species_metadata` via `IPlantMetadataProvider` (`LocalCachedPlantProvider`), and `WeatherService` queries `OpenWeatherMap API` via `IWeatherProvider` (`OpenWeatherMapAdapter`).

---

### 5.7.5 UML Deployment Diagram
![LeafGuard UML Deployment Diagram](./diagrams%20of%20architecture/LeafGuard_Deployment_Diagram.svg)
*(Source: [LeafGuard_Deployment_Diagram.puml](./diagrams%20of%20architecture/LeafGuard_Deployment_Diagram.puml))*

Aligned directly with [docker-compose.yml](../docker-compose.yml), [backend/Dockerfile](../backend/Dockerfile), and [frontend/Dockerfile](../frontend/Dockerfile):

- **Client Node (`<<device>> User Device`):** `<<executionEnvironment>> Web Browser` executes `<<artifact>> react_spa_bundle` (including client-side Canvas JPEG re-encoding for EXIF removal before upload) communicating over `HTTP(S) / REST (:5173 SPA, :8000 /api/*)`.
- **Application Host Server (`<<device>>`):** `Docker Engine` runs `docker-compose.yml` orchestrating two containers:
  1. **`leafguard_backend (:8000)` (`Python 3.11-slim + Uvicorn Runtime`):** Optional `backend/.env` configures `main.py + app/*` (`OPENWEATHER_API_KEY`, `JWT_SECRET_KEY`, `CORS_ORIGINS`), which manifests `BackendAPI` and `ml_screening.py`, persists relational state in `leafguard.db (SQLite — 17 Tables)`, and stores private JPEGs inside `media_store/ (plants/, cases/, swap/)`.
  2. **`leafguard_frontend (:5173)` (`Node.js 20-alpine + Vite Server`):** Hosts `react_vite_app (/app)` switching between `httpApi` and `mockApi` via `VITE_USE_MOCK`.
- **External Cloud Node (`<<device>> External Cloud Infrastructure`):** `OpenWeatherMap Service` (`api.openweathermap.org/data/2.5/forecast`), accessed over `HTTPS / TLS 1.3 (:443, 3s timeout)`.

---

### 5.7.6 Software Design Patterns Used

LeafGuard applies three architectural and GoF design patterns verified in both the frontend and backend codebases:

| # | Design Pattern | Category | Where Applied in LeafGuard | Benefit & Architectural Justification |
|---|---|---|---|---|
| 1 | **Strategy Pattern** | Behavioral (GoF) | `IDiseaseClassificationStrategy` in `backend/app/integrations/ml_screening.py`, currently bound to `NullScreeningStrategy` (`D4 unavailable` until `NFR-07` model validation is completed) and ready for a trained ML classifier. | Enforces strict `D1 -> D6` separation (`decide_screening`) while allowing a validated scikit-learn/PyTorch leaf model to replace `NullScreeningStrategy` without touching routers, schemas, or UI code. |
| 2 | **Adapter Pattern** | Structural (GoF) | **Backend:** `IWeatherProvider` (`OpenWeatherMapAdapter`) and `IPlantMetadataProvider` (`LocalCachedPlantProvider`). **Frontend:** `api/index.js` switching identically shaped `httpApi` (`http.js`) and `mockApi` (`mockApi.js`) adapters via `VITE_USE_MOCK`. | Isolates external API schemas/timeouts from domain services and enabled full parallel frontend development and verification before the FastAPI backend was merged. |
| 3 | **Data Mapper / Unit of Work (ORM) & Service Layer** | Architectural / Enterprise | SQLAlchemy 2.0 declarative models (`backend/app/models/*`) consumed by domain service modules (`auth_service`, `plant_service`, `weather_service`, `case_service`, `expert_service`, `swap_service`) with `get_db()` session dependency injection. | Decouples HTTP transport (`app/api/*`) and Pydantic contracts (`app/schemas/*`) from transactional SQLite persistence, allowing migration to PostgreSQL via `DATABASE_URL` with minimal friction. |

---

## 5.8 Technical Architecture

### 5.8.1 Overall System Architecture
![LeafGuard 4-Layer Technical Architecture Diagram](./diagrams%20of%20architecture/LeafGuard_Technical_Architecture.svg)
*(Source: [LeafGuard_Technical_Architecture.puml](./diagrams%20of%20architecture/LeafGuard_Technical_Architecture.puml))*

LeafGuard follows a **4-Layer Modular Client-Server Architecture** containerized with Docker Compose:

1. **Presentation Layer (`leafguard_frontend`, Port `5173`):** React 18 + Vite 5 + Tailwind CSS 4 SPA (`WebFrontend`) using a unified API adapter (`httpApi` / `mockApi`), role-specific views (`owner` vs. `expert`), React Context providers (Auth, Theme, Language, Notifications, Confirm, Network), and client-side JPEG re-encoding prior to upload.
2. **API, Auth & Validation Layer (`leafguard_backend`, Port `8000`):** FastAPI application (`BackendAPI`) mounted under `/api` (plus `/health` and `/docs`). Enforces JWT Bearer authentication backed by `UserSession` (`jti`), login lockout (`5` failures -> `30s`), RBAC/ownership checks (`404` on unowned owner records per `NFR-01`), Pydantic input validation, and server-side Pillow EXIF/GPS stripping (`NFR-05`).
3. **Application Logic & Screening Layer (`Python 3.11`):** Six domain services (`AuthService`, `PlantService`, `WeatherService`, `CaseService`, `ExpertService`, `SwapService`), the `MLScreening` `D1–D6` decision engine (`NullScreeningStrategy`), `LocalCachedPlantProvider`, and `OpenWeatherMapAdapter`.
4. **Data & External Integration Layer:** SQLite (`leafguard.db`, 17 SQLAlchemy tables with `PRAGMA foreign_keys = ON`), `MEDIA_STORE_DIR` private local storage managed with `MediaPurgeQueue` (24-hour physical purge), and outbound `HTTPS (:443)` calls to OpenWeatherMap (`3s` timeout).

---

### 5.8.2 Technology Stack & Justifications

| Layer / Component | Selected Technology | Justification |
|---|---|---|
| **Frontend Framework** | **React 18 + Vite 5 + Tailwind CSS 4** | Lightweight SPA with custom internal routing, SVG icons, and TR/EN i18n (`frontend/tests/i18n.test.mjs`), keeping external dependencies minimal (`tailwindcss`, `@tailwindcss/vite`) and build times fast. |
| **Backend & REST API** | **Python 3.11 + FastAPI 0.115 + Uvicorn** | Strongly typed Pydantic contracts, clean `Depends()` RBAC/session injection, automatic Swagger docs (`/docs`), and direct Python compatibility for Pillow image sanitization and future ML inference. |
| **Image Sanitization & ML Gate** | **Pillow 11.1 + `IDiseaseClassificationStrategy`** | Decodes and re-encodes uploaded JPEG/PNG bytes on the server to strip EXIF/GPS metadata (`NFR-05`), measures resolution/brightness for `D2`, and enforces `D1–D6` with safe `NullScreeningStrategy` (`D4`) fallback until a validated model meets `NFR-07`. |
| **Database Engine & ORM** | **SQLite (`leafguard.db`) + SQLAlchemy 2.0** | Zero-configuration relational storage with foreign-key enforcement (`PRAGMA foreign_keys = ON`) and transactional idempotency (`UniqueConstraint` on `care_events` and `disease_diagnoses`), simplifying Docker setup and automated `pytest` runs. |
| **Caching Strategy** | **Seeded Species Cache + Shared City Weather Cache** | `species_metadata` stores approved botanical defaults locally (`LocalCachedPlantProvider`); `weather_forecast_cache` shares 24h+ samples per `city_id` with a 1h refresh threshold and strict 3h validity window (`NFR-03`). |
| **External API** | **OpenWeatherMap 5-day / 3-hour Forecast API** | Server-side adapter (`OpenWeatherMapAdapter`) keeps the API key off the client (`NFR-02`) and applies a strict 3-second timeout. |
| **Containerization** | **Docker & Docker Compose** | `docker-compose.yml` ensures parity across Windows/macOS/Linux developer machines (`leafguard_frontend :5173`, `leafguard_backend :8000`, optional `backend/.env`). |

---

### 5.8.3 Data Model & Database Design
![LeafGuard Entity-Relationship Diagram](./diagrams%20of%20architecture/LeafGuard_ERD.svg)
*(Sources: [LeafGuard_ERD.dbml](./diagrams%20of%20architecture/LeafGuard_ERD.dbml) for `dbdiagram.io`, [LeafGuard_ERD.puml](./diagrams%20of%20architecture/LeafGuard_ERD.puml))*

The SQLite schema (`leafguard.db`) registered in `backend/app/models/__init__.py` comprises **17 SQLAlchemy ORM tables** (**13 active MVP tables** plus **4 backend-provisioned tables** whose UI was deferred out of the current MVP frontend scope):

| # | Table Name | Primary Key | Foreign Keys / Unique Constraints | Key Columns & Purpose |
|---|---|---|---|---|
| 1 | `users` | `id` (INT) | `email` UNIQUE | `display_name`, `password_hash` (`scrypt`), `role` (`owner`\|`expert`), `city_id`, `kvkk_consent`, `failed_login_count`, `locked_until`, `expertise_field`, `license_number`, `created_at` |
| 2 | `user_sessions` | `id` (INT) | `user_id -> users.id`, `jti` UNIQUE | `expires_at`, `revoked`, `created_at` (server-side JWT revocation on logout / password change) |
| 3 | `password_reset_tokens` *(deferred UI)* | `id` (INT) | `user_id -> users.id`, `token_hash` UNIQUE | `expires_at`, `used`, `created_at` (backend endpoints ready; UI removed from MVP scope) |
| 4 | `species_metadata` | `species_id` (STR) | `external_api_id` UNIQUE | `common_name_tr`, `common_name_en`, `scientific_name`, `default_watering_days`, `sunlight_requirement`, `is_screening_supported`, `cached_at`, `expires_at` |
| 5 | `plants` | `id` (INT) | `owner_id -> users.id` | `species_id`, `name`, `location` (`indoor`\|`outdoor`), `is_archived`, `watering_interval_days`, `interval_source` (`manual`\|`suggested`), `fertilize_every_days`, `repot_every_months`, `note`, `photo_path`, `last_watered_at`, `last_fertilized_at`, `last_repotted_at`, `created_at`, `updated_at` |
| 6 | `care_events` | `id` (INT) | `plant_id -> plants.id`, `owner_id -> users.id`, `UQ(owner_id, idempotency_key)` | `event_type` (`water`\|`fertilize`\|`repot`), `occurred_at`, `notes` |
| 7 | `disease_diagnoses` | `id` (INT) | `plant_id -> plants.id`, `owner_id -> users.id`, `UQ(owner_id, submission_key)` | `image_path`, `photo_count`, `last_photo_at`, `outcome_rule` (`D2`–`D6`), `outcome_code`, `model_version`, `predicted_label`, `is_shared_with_expert`, `review_status`, `is_deleted`, `created_at` |
| 8 | `expert_reviews` | `id` (INT) | `diagnosis_id -> disease_diagnoses.id` *(1:N, non-unique)*, `expert_id -> users.id` | `decision` (`response`\|`another_photo`), `observation_text`, `reviewed_at` |
| 9 | `review_history_events` | `id` (INT) | `diagnosis_id -> disease_diagnoses.id` | `event_type` (`requested`\|`response`\|`another_photo`\|`photo_replaced`), `actor_name`, `note`, `text`, `created_at` |
| 10 | `media_purge_queue` | `id` (INT) | — | `file_path`, `purge_at` (24h retention), `purged` (`NFR-05` physical cleanup) |
| 11 | `weather_forecast_cache` | `id` (INT) | `city_id` UNIQUE | `location_lat`, `location_lon`, `samples_json`, `source_name`, `fetched_at`, `expires_at` |
| 12 | `weather_alerts` | `id` (INT) | `user_id -> users.id`, `cache_id -> weather_forecast_cache.id` | `city_id`, `alert_type` (`frost`\|`heat`), `forecast_temp_c`, `threshold_c`, `forecast_time`, `triggered_at` |
| 13 | `seedling_swap_listings` | `id` (INT) | `owner_id -> users.id` | `title`, `kind` (`seedling`\|`seed`\|`cutting`), `species_text`, `quantity`, `description`, `city_id`, `photo_path`, `status` (`open`\|`closed`), `accepted_request_id`, `created_at` *(no price or street address)* |
| 14 | `swap_requests` | `id` (INT) | `listing_id -> seedling_swap_listings.id`, `requester_id -> users.id` | `status` (`pending`\|`accepted`\|`declined`\|`withdrawn`), `created_at` |
| 15 | `swap_messages` *(deferred UI)* | `id` (INT) | `request_id -> swap_requests.id`, `sender_id -> users.id` | `text`, `created_at` |
| 16 | `reports` *(deferred UI)* | `id` (INT) | `reporter_id -> users.id` | `target_type`, `target_id`, `reason`, `created_at` |
| 17 | `user_blocks` *(deferred UI)* | `id` (INT) | `blocker_id`, `blocked_user_id -> users.id`, `UQ(blocker_id, blocked_user_id)` | `created_at` |

---

### 5.8.4 API & Interface Design

All backend endpoints are mounted under **`/api`** (`VITE_API_URL`, default `http://localhost:8000/api`), exchanging `application/json` (with `multipart/form-data` for image uploads and `image/jpeg` byte responses for private photos) using `Authorization: Bearer <JWT>` and `Idempotency-Key` headers:

| Module | Method & Endpoint | Auth / Role | Purpose & Implemented Contract |
|---|---|---|---|
| **Auth** | `POST /api/auth/register` | Public | Registers `owner` accounts only (`kvkkAck: true`, password 15–128 chars). Duplicate email -> `409 registration_failed`. Returns `201 { token, user }`. |
| **Auth** | `POST /api/auth/login` | Public | Validates credentials. Wrong email or password -> `401 invalid_credentials`; 5 failures -> `429 too_many_attempts` + `Retry-After`. Returns `200 { token, user }`. |
| **Auth** | `POST /api/auth/logout` | Authenticated | Revokes the active `UserSession` (`jti`). Returns `204 No Content`. |
| **Auth** | `GET /api/auth/me` & `PATCH /api/auth/me` | Authenticated | Reads profile or updates `cityId` (`null` clears city per `FR-05`) / `displayName`. |
| **Auth** | `POST /api/auth/password/change` & `DELETE /api/auth/me` | Authenticated | Changes password (revoking other sessions) or deletes account and cascades/queues photo purge (`200 { ok: true }`). |
| **Species & Plants** | `GET /api/species?q=` | Authenticated | Searches seeded `species_metadata` via `LocalCachedPlantProvider`. |
| **Plants** | `GET /api/plants`, `POST /api/plants`, `GET /api/plants/{id}`, `PATCH /api/plants/{id}` | `owner` | Lists/creates/reads/updates owned plants (`404` for other owners). `PATCH` enforces that `suggested` never overwrites a `manual` interval (`FR-03`). |
| **Plants** | `POST /api/plants/{id}/archive` & `/restore` | `owner` | Archives or restores a plant (`FR-02`). |
| **Plants** | `POST\|PUT\|GET\|DELETE /api/plants/{id}/photo` | `owner` | Uploads (EXIF-stripped), streams (`image/jpeg`), or deletes an optional private plant photo. |
| **Care Events** | `GET /api/plants/{id}/care-events` & `POST /api/plants/{id}/care-events` | `owner` | Lists up to 50 recent care events or idempotently logs `water`/`fertilize`/`repot` using `Idempotency-Key` (`409 plant_archived` if archived). |
| **Weather** | `GET /api/weather/advisories?refresh=0\|1` | `owner` | Evaluates shared city forecast cache (`no_city`, `no_outdoor`, `ok`, or `unavailable`) with 3s OpenWeather timeout and 3h/24h `NFR-03` checks. |
| **Photo Cases** | `GET /api/cases`, `POST /api/cases`, `GET /api/cases/{id}` | `owner` | Lists cases, or uploads `plant_id` + `image` + `Idempotency-Key` (`201 CaseOut`), validating/stripping EXIF (`D1`), storing privately, and running `D2–D6` screening. |
| **Photo Cases** | `GET /api/cases/{id}/photo`, `POST /api/cases/{id}/photos`, `DELETE /api/cases/{id}` | `owner` | Streams private `image/jpeg`, replaces photo (re-running screening and resuming `requested` if `another_photo_requested`), or deletes case & queues 24h purge. |
| **Photo Cases** | `POST /api/cases/{id}/review-request` | `owner` | Requires `{ consent: true }`; shares eligible non-retake case once (`is_shared_with_expert = true`). |
| **Expert** | `GET /api/expert/queue`, `GET /api/expert/cases/{id}`, `GET .../photo` | `expert` | Exposes shared pending cases using anonymized `ownerAlias` (`#0001`), never owner name or email (`403` for `owner`). |
| **Expert** | `POST /api/expert/cases/{id}/response` | `expert` | Submits `{ kind: "response" \| "another_photo", text }` (10–2000 chars); `409 review_closed` if case is not `requested`. |
| **Seedling Swap** | `GET /api/swap/listings`, `/mine`, `/{id}`, `POST /api/swap/listings`, `/{id}/photo`, `/{id}/close` | `owner` | Non-commercial city-filtered listings; `POST` rejects phone numbers, IBAN/price keywords, and street addresses (`422`). |
| **Seedling Swap** | `POST /api/swap/listings/{id}/requests`, `GET /api/swap/requests/mine`, `POST /api/swap/requests/{id}/accept\|withdraw` | `owner` | Single active request per user/listing; accepting one request closes the listing and marks competing pending requests `declined`. |

*(Note: Backend routers also retain `POST /api/auth/password-reset/request|confirm` and `/api/swap/requests/{id}/messages`, `/api/reports`, `/api/blocks` from an earlier milestone, which are excluded from the current MVP frontend client.)*

**Example Response (`POST /api/cases` — `201 Created`, Rule D4 Screening Unavailable under `NullScreeningStrategy`):**
```json
{
  "id": 42,
  "plantId": 7,
  "plantName": "Balkon Domatesi",
  "plantArchived": false,
  "speciesId": "tomato",
  "location": "outdoor",
  "createdAt": 1764960000000,
  "photoCount": 1,
  "lastPhotoAt": 1764960000000,
  "outcome": {
    "rule": "D4",
    "code": "unavailable",
    "at": 1764960000000,
    "modelVersion": null,
    "label": null,
    "simulated": false
  },
  "review": {
    "status": "not_requested",
    "history": []
  },
  "duplicate": false
}
```
*(In accordance with `NFR-07` and `docs/frontend/api-contract.md`, no confidence probability or unverified treatment advice is fabricated or returned.)*

---

### 5.8.5 Security and Data Privacy (including KVKK Compliance)

#### Application & Infrastructure Security Controls
1. **Authentication, Adaptive Password Hashing & Lockout (`security.py`, `auth_service.py`):** Passwords (15–128 chars) are salted with 16 random bytes and hashed using **`hashlib.scrypt`** (`N=16384, r=8, p=1, dklen=32`), verified with constant-time `hmac.compare_digest`. Five consecutive failed logins trigger a 30-second account lock (`429 too_many_attempts` with `Retry-After`).
2. **DB-Backed JWT Sessions, RBAC & Ownership Isolation (`deps.py`):** Signed `HS256` JWTs include a unique `jti` checked against `user_sessions` on every authenticated call, so logout, password change, and account deletion invalidate tokens immediately. Role dependencies (`require_owner`, `require_expert`) isolate expert routes, and ownership filters return `404` rather than `403` for another owner's resources (`NFR-01`).
3. **Safe Image Intake, Path-Traversal Guard & Private Storage (`image_sanitizer.py`):** Both the browser (Canvas JPEG re-encoding) and server (Pillow `Image.open` + JPEG re-encoding) strip EXIF/GPS metadata (`NFR-05`). Files are restricted to JPEG/PNG up to 5 MiB, written under UUID filenames in `MEDIA_STORE_DIR`, resolved strictly inside `media_store_dir` to block path traversal, and served only as authorized `image/jpeg` byte responses (zero public static URLs).
4. **SQL Injection, CORS & Secrets Management (`config.py`, `main.py`):** Parameterized SQLAlchemy ORM queries prevent SQL injection; CORS restricts origins to configured `CORS_ORIGINS` (`http://localhost:5173`, `http://127.0.0.1:5173`); `OPENWEATHER_API_KEY` and `JWT_SECRET_KEY` reside on the server via `.env` (`.gitignore`d, never shipped to the browser per `NFR-02`).

#### KVKK (Law No. 6698 on the Protection of Personal Data) Compliance
- **Explicit Consent & Disclosure (Art. 5 & 10):** Registration requires explicit `kvkkAck: true` (`users.kvkk_consent`) and an in-app privacy notice before storing email, optional city preference, or plant/leaf photos.
- **Data Minimization & Non-Commercial Swap Guard (Art. 4):** Only essential data is collected (`display_name`, `email`, optional `city_id`). Regex/text validation in `swap_service.py` rejects phone numbers, IBAN/price strings, and street addresses in swap listings.
- **Anonymization in Expert Queue & External Calls (Art. 8 & 9):** Experts see only `ownerAlias` (`#0001`), species, location flag, note, and EXIF-stripped photo—never owner name or email. Outbound OpenWeatherMap calls transmit only coarse `CITIES` `lat`/`lon` coordinates, never user identities or leaf photos.
- **Right to Erasure & Retention Limit (Art. 11 & `NFR-05`):** Replaced or deleted case images are immediately inaccessible and physically purged via `MediaPurgeQueue` within 24 hours; `DELETE /api/auth/me` removes the account, immediately unlinks plant/swap photos, revokes case access, and schedules physical deletion.

---

## 5.9 Alternative Architectures and Decision

We compared three architectures for LeafGuard. All three can deliver the core scope (FR-01 to FR-04); they differ in cost, delivery time, control over personal data, maintenance effort and fit with the team's skills.

### Alternative A: Single server (monolith)
A React single-page application and one FastAPI server with a SQLite database, packaged with Docker Compose. The server also contains the weather adapter and the screening module.
- **Pros:** simplest to build and test; one deployment unit; photos and user data stay on our own server (KVKK); cheap hosting (one small VM); the team already knows React and Python.
- **Cons:** the whole server scales together; SQLite limits many concurrent writes; a failure in one module can affect the others.

### Alternative B: Microservices
Separate services for accounts, plants and care, weather, and photo screening, behind an API gateway, each with its own database.
- **Pros:** each part scales and deploys on its own; faults stay isolated; the screening model can be replaced without touching other services.
- **Cons:** much more work (several services, network calls, distributed data, more tests); higher hosting cost; operational complexity is too high for our team size and schedule.

### Alternative C: Managed backend service (BaaS, for example Firebase)
React frontend with a hosted backend service for login, database, and file storage.
- **Pros:** fast start; login and storage are ready-made; little server administration.
- **Cons:** user photos and data sit with a third-party provider (harder to justify under KVKK and to explain consent and deletion); vendor lock-in; cost grows with usage; the decision-table rules and expert queue would still need custom code.

### Weighted decision matrix
Scores are from 1 (poor) to 5 (very good). Weights add up to 100 %.

| Criterion | Weight | A: Monolith | B: Microservices | C: BaaS |
|---|---|---|---|---|
| Cost (build and hosting) | 20 % | 5 | 2 | 4 |
| Delivery time | 25 % | 5 | 2 | 4 |
| Privacy and KVKK control | 25 % | 5 | 4 | 2 |
| Maintainability | 15 % | 4 | 2 | 4 |
| Fit with team skills | 15 % | 5 | 2 | 3 |
| **Weighted score** | 100 % | **4.85** | **2.50** | **3.35** |

Calculation (A): 5×0.20 + 5×0.25 + 5×0.25 + 4×0.15 + 5×0.15 = 1.00 + 1.25 + 1.25 + 0.60 + 0.75 = 4.85. (B): 0.40 + 0.50 + 1.00 + 0.30 + 0.30 = 2.50. (C): 0.80 + 1.00 + 0.50 + 0.60 + 0.45 = 3.35.

### Decision
We chose **Alternative A, the single server**. It has the highest score, is the only option that fits the delivery time of the project, and keeps photos and personal data on our own server, which supports the KVKK requirements (private storage, explicit consent for sharing, deletion). The main risk is scale: SQLite and one server are enough for the expected load of the first release. If the user base grows, the weather and screening modules are already separate adapters and can be moved into their own services (Alternative B) later without changing the interface.

Note: the scores are the team's judgement, not measured values. Changing a weight (for example giving cost 30 % and privacy 15 %) does not change the ranking, because A stays first (A 4.85, C 3.55, B 2.30 in that case).
