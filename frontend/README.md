# LeafGuard — frontend

React 18 + Vite 5 + Tailwind CSS 4. With `npm run dev` and no `.env` file, demo data is used (localStorage), so the frontend runs without a backend. With Docker Compose the frontend talks to the real backend.
Every data call goes through `src/api`, so connecting to the real backend means changing one setting.

## Running with Docker (Windows / Docker Desktop)

Run these in PowerShell from the repo root (`Planet_Helper/`).

```powershell
# 1) Build and start the containers (-V gives the container a fresh node_modules volume)
docker compose up -d --build -V

# 2) Open the app
start http://localhost:5173
```

Tailwind (`tailwindcss`, `@tailwindcss/vite`) is already in `package.json`. To add a package, use `docker compose run --rm frontend npm install <package>` and then repeat step 1.

Other commands:

```powershell
docker compose logs -f frontend                        # dev server logs
docker compose run --rm frontend node --test           # unit tests (rules + translation keys), works on Windows paths too
docker compose run --rm frontend npm run build         # production build check
```

### Connecting to the real backend

`docker-compose.yml` already sets `VITE_USE_MOCK=false` and `VITE_API_URL=http://localhost:8000/api`, so after `docker compose up -d --build -V` the app uses the real backend (demo accounts below are seeded in its database). To run without Docker, create `frontend/.env` (template: `.env.example`) with the same two values. For demo mode inside Docker, set `VITE_USE_MOCK=true` in the shell before starting. The endpoints are listed in `docs/frontend/api-contract.md`.

## Demo accounts

The password for all three is `leafguard-demo-2026` (19 characters).

| Email | Role |
|---|---|
| `demo1@leafguard.test` | Plant owner 1 (Ayşe D.: 5 plants, 1 archived, sample cases) |
| `demo2@leafguard.test` | Plant owner 2 (Mert K.: used for access tests and swap listings) |
| `uzman@leafguard.test` | Agricultural expert (provisioned; cannot be created from the registration page) |

The **Demo** button (in the header and on the sign-in page) opens a panel where you can change:
- the weather provider (normal / frost / heat / frost + heat / slow (3 s timeout) / error)
- the model (off = default per NFR-07, or test mode), the test result, and image quality
- the expert queue and swap preview switches
- offline mode and "drop next response" (to test retries)
- the session (end it) and the clock (+3 h / +24 h)
- access tests (NFR-01) and resetting the demo data

## Test steps (manual)

1. **Sign-in:** a wrong password shows one generic message. After 5 failures the button is disabled for 30 s with a countdown.
2. **Registration:** a password under 15 characters gives an error, the strength meter is visible, there is no role choice, and the KVKK box is required.
3. **Dashboard:** the basil plant is "1 day overdue". Turn on Demo → "drop next response", press "Suladım" (Watered) → "Tekrar dene" (Try again) appears. Press it: the history gains **only one** watering.
4. **Add plant:** type 5 days, then pick "Nane" (mint). The value stays 5 and the hint shows "Önerilen: 2 gün" (Suggested: 2 days). `0` and `2.5` are rejected.
5. **Archive:** a confirmation appears; the plant disappears from the list, calendar and alerts, and its case is still listed.
6. **Weather:** Demo → frost + heat → "Yenile" (Refresh). You get one frost card and one heat card. Switch to "slow" → Refresh: after 3 s the cached forecast is shown. Demo → +3 h twice → "Tahmin alınamıyor" (Forecast unavailable), no card.
7. **Scan:** the picker stays disabled until you tick the notice. A fake `.jpg` is rejected (D1, no case). A real photo uploads with a progress bar → "Tarama şu anda kullanılamıyor" (D4, Screening unavailable). In Demo test mode → "SİMÜLE SINIF" (D6). Inadequate → D5. Unusable → D2 with a replacement uploader.
8. **Expert:** "Uzmana sor" (Ask an expert) without ticking consent gives an error. After sending, the button disappears (single active request). Sign in as `uzman@…`: the unshared Aloe case is not in the queue; Demo → "Paylaşılmamış vakayı aç" (Open unshared case) → "Yetkin yok" (No permission).
9. **Deletion:** delete a case → it disappears from the list and the queue, and opening it gives "Sayfa bulunamadı" (Page not found). Demo → +24 h → the purge count drops to 0.
10. **Swap:** "20 TL" or a phone number in a listing is blocked. Sign in as `demo2@…`, open Ayşe's listing and send a request: the button disappears (one active request) and "İsteği geri çek" (Withdraw request) asks for confirmation. As `demo1@…`, accepting the pending request on "Aloe yavruları" closes the listing.
11. **Settings:** switching to English and dark mode survives a page reload.
12. **Session / offline:** Demo → end session → the next action goes to sign-in with a message. Offline → banner plus "Tekrar dene" (Try again).
13. **Accessibility:** complete the steps with the keyboard only (Tab / Enter / Space / Esc). At 360 px wide there is no horizontal scrolling.

## What is simulated (needs the backend)

- Password hashing (the mock uses SHA-256; the real backend uses scrypt), sessions, the login attempt counter
- Weather provider and cache (OpenWeather is called by the backend; the frontend holds no key)
- Screening model (default **unavailable**; test mode produces labelled simulated results)
- Photo storage and 24-hour purge (demo uses localStorage plus a simulated clock)
- Expert provisioning (experts exist only as seeded demo accounts)

## Folder structure

```
frontend/
  index.html              theme/language set before React loads
  vite.config.js          React + Tailwind plugins, polling for Docker
  .env.example            VITE_USE_MOCK / VITE_API_URL
  public/favicon.svg
  tests/                  node --test (rules + i18n)
  src/
    main.jsx, App.jsx     providers + route table + access checks
    router.jsx            small history router (no extra package)
    index.css             Tailwind theme: vivid green, coral, sun yellow, off-white; dark variant
    i18n/                 tr.js, en.js, I18nProvider.jsx
    api/                  index.js (switch), http.js (real), mock/ (demo backend + fixtures)
    context/              Auth, Theme, Toast, Confirm, Network
    lib/                  dates (Istanbul), care, advisories, screening, password, image, validators …
    components/           ui kit, Icon, Layout, DemoPanel, WeatherPanel, PhotoPicker, plant parts
    pages/                auth, Dashboard, plants, Calendar, Weather, cases, expert, swap, Settings
```

## Scope

Messaging, reports, blocking and password reset are **not** in `docs/requirements.md` (FR-01–FR-12) and were removed; the code is kept on the `feat/frontend-ekstra` branch.
These features are in the app but **not** in the requirements; the group still has to decide on them: password change, account deletion, display name, fertilizing and repotting reminders, the monthly calendar page, plant photo and note, listing photo, the KVKK notice page, the login lockout countdown, dark mode and the demo panel.
