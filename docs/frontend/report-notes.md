# Report material — UX/UI Designer & Frontend Developer

Ready-to-paste English text for the group report. Figures are in `docs/frontend/diagrams`, screenshots are in `docs/frontend/screenshots`.

---

## 5.6 Analysis Models — UML Activity diagrams

**Figure – Activity Diagram 1: Adding a plant and logging care** (`ad1_plant_and_watering.png`)
The owner adds a plant with a name, an indoor/outdoor flag and a species, or "Unknown". A suggested interval from the approved species mapping is used only while the owner has not typed a value, so manual overrides are kept (FR-03). The due date is the latest watering, or the creation date if there is none, plus the interval, calculated in Europe/Istanbul. A watering is logged with an idempotency key, so retrying after a lost response records one event (FR-04).

**Figure – Activity Diagram 2: Frost and heat advisories** (`ad2_weather_advisory.png`)
The check runs on dashboard load or refresh, and only when a city is set and an active outdoor plant exists (FR-05). The provider has a 3-second timeout. A cached forecast is used only if it is at most 3 hours old and covers the next 24 hours; otherwise the forecast is labelled unavailable and no card is shown (NFR-03). There is one card per type: frost at ≤ 0 °C and heat at ≥ 35 °C (FR-06).

**Figure – Activity Diagram 3: Photo intake, screening and expert review** (`ad3_photo_screening.png`)
The diagram has four swimlanes: owner, browser, backend and expert. Files are validated and re-encoded in the browser, which removes EXIF and GPS data. The backend stores the photo privately and evaluates the decision table in the order D1 → D6. Sharing with an expert needs explicit consent and creates a single active request. The expert either responds once or asks for another photo (FR-07 – FR-11).

**Figure – Activity Diagram 4: Seedling swap** (`ad4_seedling_swap.png`)
Listings show the city only and have no payment field. Text containing a phone number, address or price is rejected. Accepting one request closes the listing to everyone else (FR-12, a later-release candidate shown as a preview).

**Figure – UX navigation map** (`ux_navigation_map.png`)

---

## 5.7 / 5.8 — UI design and frontend architecture

The client is a single-page application built with **React 18, Vite 5 and Tailwind CSS 4**. Routing, icons and translations are implemented inside the project, so the only added packages are Tailwind and its Vite plugin.

- **Adapter pattern (data access):** pages call one `api` object. `http.js` (the FastAPI client) and `mockApi.js` (an in-browser demo backend) expose the same methods; `VITE_USE_MOCK` selects one. This allowed the UI to be built and tested before the backend existed.
- **Provider / Context pattern:** authentication, theme, language, notifications, confirmation dialogs and network state are shared through React Context.
- **Pure rule modules:** due dates (`care.js`), advisories (`advisories.js`) and the screening decision table (`screening.js`) are plain functions with unit tests, written so the backend can implement the same rules.
- **Design:** vivid green as the primary colour with coral, sun-yellow and sky-blue accents on an off-white background; rounded cards, soft shadows, skeleton loaders and light animations (disabled when *prefers-reduced-motion* is set). Light theme by default with an optional dark theme. Turkish and English are switchable and the choice is remembered; no text is hard-coded in components.
- **Mobile-first:** a bottom tab bar on phones and a sidebar on desktop; no horizontal scrolling at 360 px.
- **Accessibility:** every action works by keyboard; visible 3 px focus outline; dialogs trap focus and close with Esc; fields have labels and errors are given as text; status is never shown by colour alone (icon + text); click targets are at least 24×24 px.
- **Security and privacy (KVKK):** no API key in the client; the password is never logged; photos are re-encoded in the browser so EXIF and location are removed; no device location is requested (city level only); expert sharing requires explicit consent; swap listings show the city only.

---

## 5.12 Implementation and Testing — frontend test results

Automated tests: `node --test` (21 unit tests) and a Playwright walkthrough (69 checks) run against the demo build. All passed with no browser console errors.

| ID | Requirement | Test | Result |
|---|---|---|---|
| T01 | FR-01 | Wrong password shows one generic message; 5 failures lock sign-in for 30 s | Pass |
| T02 | FR-01 | Registration has no role field; duplicate e-mail is handled; password ≥ 15 characters | Pass |
| T03 | FR-02 / NFR-01 | Another owner's plant URL shows "not found"; the list shows only own plants | Pass |
| T04 | FR-02 | Archive asks for confirmation; archived plant leaves the due list and its case stays listed | Pass |
| T05 | FR-03 | Manual interval (5) is kept after choosing a species with a suggestion (2); 0 and 2.5 are rejected | Pass |
| T06 | FR-04 | Watered Dec 2 with a 3-day interval → due Dec 5 (unit test) | Pass |
| T07 | FR-04 | Response lost, then retried → exactly one watering event | Pass |
| T08 | FR-06 | Frost + heat forecast → exactly one card of each type; 1 °C / 34 °C → no card | Pass |
| T09 | NFR-03 | Provider slower than 3 s → recent cache used and labelled; data older than 3 h → "unavailable", no card | Pass |
| T10 | FR-05 | No city / indoor-only account → no check, care still usable | Pass |
| T11 | FR-07 | Fake JPEG rejected before upload (no case); lost upload response retried → one case | Pass |
| T12 | NFR-05 | Stored photo is a re-encoded JPEG with no EXIF block | Pass |
| T13 | FR-08 | Model off → "screening unavailable" with no label; D2, D3, D5 and D6 paths shown correctly; no score shown as a probability | Pass |
| T14 | FR-10 | Share requires explicit consent; single active request; unshared case absent from the expert queue | Pass |
| T15 | FR-11 | Expert response recorded once and shown to the owner with name and date, separate from the automated result | Pass |
| T16 | FR-09 / NFR-05 | Deleted case is inaccessible at once and leaves the queue; photo purged after +24 h (simulated clock) | Pass |
| T17 | FR-12 | Price text blocked; phone number blocked in chat; accepting a request closes the listing | Pass |
| T18 | NFR-06 | Keyboard-only sign-in, add plant and log watering; visible focus outline | Pass |
| T19 | NFR-06 | No horizontal scroll at 360 px on 14 pages; targets ≥ 24 px | Pass |
| T20 | UI | Language (EN) and dark theme persist after reload; offline banner; expired session goes to sign-in | Pass |

> Note: these tests ran against the demo (mock) mode. The backend parts (password hashing, real storage and purge, the weather provider, the model) must be tested again once the backend is connected.

**Screenshots** (`docs/frontend/screenshots`): 01 sign-in · 03 registration · 04 dashboard · 06 plants · 07 plant form · 08 plant detail · 09 calendar · 10 weather alerts · 11 cached forecast · 12 forecast unavailable · 13 photo intake · 14 screening unavailable · 15 consent dialog · 16 simulated provisional result · 17 retake · 18 cases · 19 expert queue · 20 expert case · 21 reviewed case · 22 delete confirmation · 23 swap · 24 chat · 25/26 dark mode, English · 27 offline · 28–30 mobile · 31 keyboard focus.

---

## 5.13 Contribution matrix — my row

| Field | Content |
|---|---|
| Role | UX/UI Designer & Frontend Developer |
| Report sections | 5.6 (activity diagrams, user flows), UI part of 5.7/5.8, frontend tests and screenshots in 5.12 |
| Diagrams | 4 UML activity diagrams, UX navigation map |
| Code | `/frontend`: all screens, API layer (real + demo), i18n TR/EN, theme, accessibility, unit and E2E tests |

## 5.14 AI usage — my rows

| Part | AI used? | Tool | Purpose | Reviewed by |
|---|---|---|---|---|
| 5.6 Analysis Models (activity diagrams) | Yes | Claude | Drafting Mermaid diagram code from requirements.md | Ekrem Ali Palavar |
| Software – UI design | Yes | Claude | Layout and visual style proposals | Ekrem Ali Palavar |
| Software – source code (frontend) | Yes | Claude | Writing React components, API layer and demo backend | Ekrem Ali Palavar |
| Software – tests | Yes | Claude | Writing unit tests and the Playwright walkthrough | Ekrem Ali Palavar |
