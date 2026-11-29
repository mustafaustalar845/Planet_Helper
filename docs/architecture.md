# LeafGuard — Technical Architecture & Tech Stack Decisions

## 1. System Overview
LeafGuard is a modular web application built on a Client-Server architecture. It integrates with external open plant and weather APIs to automate plant care schedules and environmental alerts, while utilizing a machine learning (ML) module and an expert-review workflow for early leaf disease detection.

## 2. Technology Stack & Justifications
- **Frontend (React + Vite + Tailwind CSS):** Provides a component-based architecture that enables parallel UI development across team members, while Tailwind CSS ensures rapid, responsive styling across desktop and mobile devices.
- **Backend & REST API (Python + FastAPI):** Delivers high-performance asynchronous REST endpoints, generates interactive OpenAPI/Swagger documentation automatically, and operates natively within the same Python ecosystem as the ML inference module.
- **ML Disease Detection Module (Python — OpenCV / Scikit-Learn / PyTorch):** Analyzes uploaded leaf images using color, spot, and texture features to classify potential plant diseases and recommend treatments. Its decoupled structure allows seamless model upgrades.
- **Database (SQLite):** A lightweight, serverless relational database engine that eliminates complex setup overhead and accelerates local prototyping, integration testing, and containerized deployment.
- **External APIs:**
  - *OpenWeatherMap API:* Fetches real-time and forecasted local weather data to trigger automated frost and heat alerts.
  - *Open Plant API (Perenual / Trefle):* Supplies botanical species metadata and default watering intervals.
- **Containerization (Docker & Docker Compose):** Ensures environment parity across all team members' machines, allowing the frontend, backend, and ML modules to run consistently with a single command.