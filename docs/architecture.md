# LeafGuard — Technical Architecture & Tech Stack Decisions

## 1. System Overview
LeafGuard is a modular web application built on a Client-Server architecture. It integrates with external open plant and weather APIs to automate plant care schedules and environmental alerts, with a placeholder for a machine learning (ML) screening model (not delivered in this release; the server answers "screening unavailable") and an expert-review workflow for shared photo cases.

## 2. Technology Stack & Justifications
- **Frontend (React 18 + Vite 5 + Tailwind CSS 4):** Provides a component-based architecture that enables parallel UI development across team members, while Tailwind CSS ensures rapid, responsive styling across desktop and mobile devices.
- **Backend & REST API (Python + FastAPI):** Delivers high-performance asynchronous REST endpoints, generates interactive OpenAPI/Swagger documentation automatically, and operates natively in Python, the same ecosystem a future ML model would use.
- **ML screening placeholder (`backend/app/integrations/ml_screening.py`):** A Strategy interface (`IDiseaseClassificationStrategy`) with `NullScreeningStrategy`, which always answers "screening unavailable" (rule D4). No trained model, OpenCV, Scikit-Learn or PyTorch code exists in this repository; a validated model could be plugged in later without changing the rest of the server.
- **Database (SQLite):** A lightweight, serverless relational database engine that eliminates complex setup overhead and accelerates local prototyping, integration testing, and containerized deployment.
- **External APIs:**
  - *OpenWeatherMap API:* Fetches real-time and forecasted local weather data to trigger automated frost and heat alerts.
  - *Open Plant API (Perenual / Trefle):* Supplies botanical species metadata and default watering intervals.
- **Containerization (Docker & Docker Compose):** Ensures environment parity across all team members' machines, allowing the frontend and backend to run consistently with a single command (`docker compose up --build`).