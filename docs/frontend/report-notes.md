# Report notes — frontend (UX/UI & frontend)

Report material that can be checked against the repository. The full report text, including the contribution-matrix row, is kept outside the repository.

## Diagrams (5.6)

`docs/frontend/diagrams` (Mermaid `.mmd` source + `.png`), aligned with `docs/requirements.md` and `frontend/src/App.jsx`:

| File | Content |
|---|---|
| `ad1_plant_and_watering` | FR-02 – FR-04: add plant, manual vs. suggested interval, due date, idempotent "Watered" |
| `ad2_weather_advisory` | FR-05, FR-06, NFR-03: city/outdoor precondition, 3 s timeout, 3 h cache limit, one card per type |
| `ad3_photo_screening` | FR-07 – FR-11: intake, decision table D1–D6, consented expert request, response or new photo |
| `ad4_seedling_swap` | FR-12 preview: listing without price, one active request, accept closes the listing |
| `ux_navigation_map` | Screen navigation for owner and expert |

## Wireframes

`docs/frontend/wireframes`: 10 screens × mobile (390 px) and desktop (1440 px) as SVG files that can be imported into Figma. See the README in that folder.

## Tests (5.12)

**Automated tests in the repository:** `docker compose run --rm frontend node --test` runs 21 unit tests in `frontend/tests`.

| File | Covers |
|---|---|
| `rules.test.mjs` (18) | FR-03 interval rules, FR-04 due date (Istanbul, creation-date fallback, archived plants excluded), FR-05/FR-06 advisory rules, NFR-03 forecast age and coverage, FR-08 decision table order, FR-10 single active request, FR-01 password length, FR-12 listing text checks |
| `i18n.test.mjs` (3) | Turkish and English keys match; every key used in `src` exists; dynamic key families are complete |

**Manual UI tests:** these steps are in `frontend/README.md` → "Test steps (manual)". Record their results here when you run them. No browser test script is in the repository.

**Needs the backend (real mode now runs; see the QA section for what was checked):** real-mode flows (`VITE_USE_MOCK=false`), server-side authorization (NFR-01), password hashing and HTTPS (NFR-02), p95 response time (NFR-04), server-side photo re-encoding and purge (NFR-05), model evaluation (NFR-07), persistence across restarts (NFR-08).

## Screenshots

`docs/frontend/screenshots`: 33 screenshots of the demo build taken after the scope change (05.12.2026). The yellow strip at the top marks demo mode. Captions are in the report text.

## Scope notes

- Removed (not in FR-01 – FR-12): messaging, reports, blocking, password reset. The code is kept on the `feat/frontend-ekstra` branch.
- In the app but not in the requirements (group decision pending): password change, account deletion, display name, fertilizing and repotting reminders, monthly calendar page, plant photo and note, listing photo, KVKK notice page, login lockout countdown, dark mode, demo panel.

## AI usage (5.14) — frontend rows

| Part | AI used? | Tool | Purpose | Reviewed by |
|---|---|---|---|---|
| Activity diagrams and navigation map | Yes | Claude | Drafting Mermaid code | Ekrem Ali Palavar |
| Wireframes | Yes | Claude | Generating SVG wireframes | Ekrem Ali Palavar |
| Frontend source code and UI design | Yes | Claude | React components, API layer, demo backend | Ekrem Ali Palavar |
| Tests | Yes | Claude | Unit tests | Ekrem Ali Palavar |
