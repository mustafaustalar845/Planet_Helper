# LeafGuard: plant care for home and balcony

LeafGuard is a web application for people who keep plants at home or on a balcony. It keeps a private plant list with watering intervals and a due list, shows frost and heat alerts for the owner's city (OpenWeather forecast), keeps a private history of leaf-photo cases, lets an expert answer a case that the owner chooses to share, and offers a non-commercial seedling swap.

**What is not finished:** photo screening by a trained machine learning model. The model was not delivered, so the server answers "screening unavailable" (decision rule D4) instead of inventing a result. The place where a model would be plugged in exists (`backend/app/integrations/ml_screening.py`), but there is no model in this repository.

Term project of SWE307 (Software Systems Analysis and Design), Group 14.

## Features
- **Accounts and roles:** owner sign-up and login; the expert account is created by the team (seed data), not through sign-up.
- **Plants and watering:** plant list, editable watering interval, due and overdue list, care history, species list.
- **Weather alerts:** optional city; frost (0 °C or lower) and heat (35 °C or higher) alerts from the next 24 hours of forecast. If the weather service is slow or down, the app says "forecast unavailable" and does not invent an alert.
- **Leaf photo cases:** private upload, six screening rules (D1 to D6), delete with purge, optional expert review with the owner's consent.
- **Seedling swap:** listings, swap requests, accept or decline; no payments. The backend API also has messages, reports and blocks, but the screens do not use them (removed from the frontend as outside FR-01 to FR-12).
- Turkish and English interface, light and dark theme, works on phone screens.

Requirements (FR-01 to FR-12, NFR-01 to NFR-08): [docs/requirements.md](docs/requirements.md). Architecture notes: [docs/architecture.md](docs/architecture.md).

## Tech stack
| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 4 |
| Backend | Python 3.11, FastAPI, SQLAlchemy 2, Pillow, PyJWT |
| Database | SQLite |
| Packaging | Docker Compose |
| ML module | Not implemented (placeholder only) |

## Run without Docker (checked by the team)
Backend (Python 3.11 or newer):

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # optional: set JWT_SECRET_KEY and OPENWEATHER_API_KEY
uvicorn main:app --reload --port 8000
```

Frontend (Node.js 20 or newer), in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Without a `frontend/.env` file the app runs in **demo mode**: an in-browser demo backend with sample data, a "Demo" strip and a Demo panel for switching weather and model states. To talk to the real backend, create `frontend/.env` with `VITE_USE_MOCK=false` and `VITE_API_URL=http://localhost:8000/api` (template: `frontend/.env.example`).

Demo accounts: owner `demo1@leafguard.test`, expert `uzman@leafguard.test`. The demo password is in `frontend/src/api/mock/seed.js`.

## Run with Docker Compose
Requires Docker Desktop to be running.

```bash
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8000 |
| API docs (Swagger) | http://localhost:8000/docs |
| Health check | http://localhost:8000/health |

Note: on 6 December 2026 `docker compose up --build` was run on Windows with Docker Desktop 29.7: both containers started, `/health` answered `ok`, the frontend answered on port 5173 and an API check (sign-in, plants, watering, weather, photo case, expert queue) passed. The Compose files and Dockerfiles were corrected in commit 8ee7d19. In Docker the frontend talks to the real backend (`VITE_USE_MOCK=false` is set in `docker-compose.yml`); a plain `npm run dev` without `frontend/.env` stays in demo mode.

## Configuration
Settings come from environment variables; `backend/.env` is ignored by git, so keys never reach GitHub.
- `JWT_SECRET_KEY`: secret that signs login tokens. If it is not set, the server creates a random one at start-up (every login ends when the server restarts). Set a fixed value for any real deployment.
- `OPENWEATHER_API_KEY`: without it the weather card shows "forecast unavailable".
- `DATABASE_URL`: default `sqlite:///./leafguard.db`.
- `CORS_ORIGINS`: allowed browser origins (default: the local frontend).

## Tests
```bash
cd backend && python -m pytest      # 24 tests
cd frontend && node --test          # 21 tests
```

## Repository structure
- `backend/`: REST API (51 endpoints under `/api`), business rules in `app/services`, outside services behind adapters in `app/integrations`
- `frontend/`: React client and the in-browser demo backend (`src/api/mock`)
- `docs/`: requirements, architecture notes, analysis and design diagrams
- `docker-compose.yml`: backend and frontend containers

## Status
| Area | Status |
|---|---|
| Accounts, plants, watering, care history (FR-01 to FR-04) | Done, tested |
| Weather alerts, photo cases, expert review, seedling swap | Done, tested (weather needs an API key) |
| Photo screening by a trained model | Not delivered; placeholder answers "screening unavailable" |
| Docker Compose start-up | Built and started once (6 Dec 2026); API check passed |
