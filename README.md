# LeafGuard — AI-Powered Plant Care & Disease Detection Platform

LeafGuard is a smart plant care application designed to automate watering schedules and frost/heat alerts using open plant and weather APIs. It also detects leaf diseases from user-uploaded photos via a machine learning module, supported by expert review and a community seedling-swap system.

## Core Features
- **Authentication & Role Management:** User and agricultural expert registration and login.
- **Plant Inventory & Automated Schedules:** Track personal plants with species-specific watering frequencies powered by Open Plant APIs.
- **Weather-Based Alerts:** Automated frost and heat warnings based on user location via OpenWeatherMap API.
- **ML Disease Detection & Expert Review:** Leaf photo analysis for early disease detection, treatment recommendations, and expert verification.
- **Community Seedling Swap:** Peer-to-peer seedling exchange module (strictly non-commercial; no monetary transactions).

## Repository Structure
- `/docs`: Software analysis and system architecture documentation (`architecture.md`, UML diagrams, ERD)
- `/frontend`: Client-side web interface (React + Vite + Tailwind CSS)
- `/backend`: REST API, business logic, SQLite database, and ML inference module (Python + FastAPI)
- `docker-compose.yml`: Multi-container orchestration setup