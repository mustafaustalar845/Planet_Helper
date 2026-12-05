# LeafGuard — AI-Powered Plant Care & Disease Detection Platform

LeafGuard is a plant care web application for home and balcony plant owners. It keeps a private plant inventory with editable watering intervals and a due list, can show city-level frost and heat advisories from a weather API, and keeps a private leaf-photo case history. Photo screening by a machine learning model and expert review are separate, optional outcomes that are enabled only when a validated model and an authorized expert are available.

This project is the term project of SWE307 (Software Systems Analysis and Design), Group 14.

## Core Features
- **Authentication & Role Management:** Plant-owner registration and login. The expert role is provisioned, not self-registered.
- **Plant Inventory & Watering Schedules:** Track personal plants with an editable watering interval and a due/overdue list.
- **Weather-Based Alerts:** Optional city preference and in-app frost/heat advisories (OpenWeatherMap).
- **Leaf Photo Cases & Expert Review:** Private photo intake and history. Model screening and expert feedback are shown separately.
- **Community Seedling Swap (later):** Non-commercial seedling exchange. No monetary transactions.

The full requirement list (FR-01 to FR-12, NFR-01 to NFR-08) is in [docs/requirements.md](docs/requirements.md).

## Tech Stack
| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite 5 (Tailwind CSS planned) |
| Backend | Python 3.11 + FastAPI + SQLAlchemy |
| Database | SQLite |
| ML module | Python (planned) |
| Containers | Docker + Docker Compose |

## Quick Start (Docker)
Requirements: [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and **running**.

```bash
git clone https://github.com/mustafaustalar845/Planet_Helper.git
cd Planet_Helper
docker compose up --build
```

The first start takes a few minutes because the images are built and `npm install` runs inside the frontend container.

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8000 |
| API docs (Swagger) | http://localhost:8000/docs |
| Health check | http://localhost:8000/health |

Stop the application with `Ctrl+C`, or run `docker compose down` from another terminal.

## Run Without Docker (alternative)
Backend (Python 3.11 or newer):

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Frontend (Node.js 20 or newer), in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

## Configuration
The backend reads `DATABASE_URL` (default in Compose: `sqlite:///./leafguard.db`). Never commit secrets. Keep API keys (for example the weather provider key) in a local `.env` file, which is listed in `.gitignore`.

## Repository Structure
- `/docs`: Requirements, architecture notes and analysis diagrams (`requirements.md`, `architecture.md`, `diagrams/leafguard-analysis.drawio`)
- `/frontend`: Client-side web interface (React + Vite)
- `/backend`: REST API, business logic and SQLite access (FastAPI)
- `docker-compose.yml`: Multi-container setup for backend and frontend

## Current Status
| Area | Status |
|---|---|
| Analysis documents and diagrams | Done (docs/) |
| Docker setup, backend `/` and `/health`, frontend starter page | Done |
| FR-01 to FR-04: accounts, plants, watering, due list | In progress |
| FR-05 to FR-07: city advisories, photo intake | Planned |
| FR-08 to FR-12: screening, expert review, seedling swap | Conditional / later |

Update this table as features are merged.

## Team
| Member | Role |
|---|---|
| Enes Erman | Project Manager, Value/Finance Analyst |
| Ömer Taha Dizman | Business Analyst |
| Mustafa Eesa Musa Alostawat | System Architect, AI Engineer |
| Efe Berke Bilgin | Backend Developer |
| Ekrem Ali Palavar | UX/UI Designer, Frontend Developer |
| Adnan Burak Özbay | QA / Test Engineer, Presentation and Video Lead |

## Working Rules
- Every task is a GitHub issue with one owner.
- Work on a branch named `feat/...`, `fix/...`, `docs/...` or `chore/...`. Do not push directly to `main`.
- Open a pull request and get at least one review before merging.
- A task is done when the code or text is written, reviewed, merged and reflected in the report.
