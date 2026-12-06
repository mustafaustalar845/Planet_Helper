# LeafGuard frontend ↔ backend API contract

This file lists, one to one, the endpoints that `frontend/src/api/http.js` calls when `VITE_USE_MOCK=false`.
If a path, field or status code here changes, `http.js` must change too, and the other way round.
`frontend/src/api/mock/mockApi.js` implements the same rules in the browser and can serve as a reference implementation.

## General rules

| Topic | Rule |
|---|---|
| Base URL | `VITE_API_URL`, default `http://localhost:8000/api`. All paths below are relative to it. |
| Auth | `Authorization: Bearer <token>` on every request except `POST /auth/register` and `POST /auth/login`. |
| Body | JSON (`Content-Type: application/json`), except photo uploads, which are `multipart/form-data`. |
| Upload field | The file field is always called `image` (sent as `photo.jpg`, JPEG, already re-encoded by the browser). |
| Idempotency | `POST /plants/{id}/care-events`, `POST /cases` and `POST /cases/{id}/photos` send an `Idempotency-Key` header. **The same key must return the same record and never create a second one** (FR-04, FR-07). |
| Errors | Non-2xx response with JSON `{"code": "<code>", "fields": {"<field>": "<i18n key>"}}`. FastAPI's `{"detail": {"code": ..., "fields": ...}}` is also read. Without `code`, the frontend maps the status: 400 `bad_request`, 401 `session_expired`, 403 `forbidden`, 404 `not_found`, 409 `conflict`, 413/415 `invalid_file`, 422 `validation`, 429 `too_many_attempts`, anything else `server_error`. |
| 401 | The token is dropped and the sign-in page opens with "session ended". |
| 429 | The `Retry-After` header (seconds) is shown as a countdown. |
| Timestamps | Epoch milliseconds (number). Calendar dates are calculated by the client in **Europe/Istanbul**. |
| Photos | Photo endpoints return image bytes (`image/jpeg`) with no public URL; the client turns them into a temporary `blob:` URL. |
| CORS | Allow origin `http://localhost:5173` with the `Authorization`, `Content-Type` and `Idempotency-Key` headers. |
| Secrets | The frontend holds no API key. The OpenWeather key stays on the server (NFR-02). |
| Authorization | Role, ownership and share status must be checked **on the server** for every read and write (NFR-01). Another owner's record returns `404`, not `403`. |

Error codes the UI translates (`src/i18n/tr.js → errors`): `network`, `session_expired`, `forbidden`, `not_found`, `validation`, `invalid_credentials`, `too_many_attempts`, `registration_failed`, `storage_full`, `plant_archived`, `plant_not_active`, `invalid_file`, `not_eligible`, `expert_unavailable`, `not_shared`, `review_closed`, `feature_off`, `listing_closed`, `provider_timeout`, `provider_error`, `bad_request`, `conflict`, `server_error`.

Field error values are i18n keys, for example `validation.required`, `validation.email`, `validation.passwordMin`, `validation.wholeDays`, `validation.intervalRange`, `validation.kvkk`, `validation.consent`, `validation.textLength`, `validation.titleLength`, `validation.quantity`, `swap.err.phone`, `swap.err.address`, `swap.err.price`.

## Data shapes

```
User    = { id, email, role: "owner"|"expert", displayName, cityId: string|null, createdAt }
Plant   = { id, name, speciesId, location: "indoor"|"outdoor", wateringIntervalDays, intervalSource: "manual"|"suggested",
            fertilizeEveryDays: int|null, repotEveryMonths: int|null, note, hasPhoto, archived,
            createdAt, updatedAt, lastWateredAt|null, lastFertilizedAt|null, lastRepottedAt|null }
CareEvent = { id, plantId, type: "water"|"fertilize"|"repot", at }
Case    = { id, plantId, plantName, plantArchived, speciesId, location, createdAt, photoCount, lastPhotoAt,
            outcome: { rule: "D2".."D6", code: "retake"|"unsupported"|"unavailable"|"inconclusive"|"provisional",
                       at, modelVersion|null, label|null, simulated: false },
            review: { status: "not_requested"|"requested"|"reviewed"|"another_photo_requested",
                      history: [ { type: "requested"|"response"|"another_photo"|"photo_replaced", at, by?, note?, text? } ] } }
Listing = { id, ownerId, ownerName, title, kind: "seedling"|"seed"|"cutting", speciesText, quantity, cityId,
            description, hasPhoto, status: "open"|"closed", createdAt }
SwapRequest = { id, listingId, requesterId, status: "pending"|"accepted"|"declined"|"withdrawn", createdAt }
```

`speciesId` is either one of the ids in `src/lib/species.js` or `"unknown"`. `cityId` is one of the ids in `src/lib/cities.js`.

## 1. Account and session (FR-01)

| Method | Path | Request | Success | Rules |
|---|---|---|---|---|
| POST | `/auth/register` | `{ email, password, kvkkAck: true }` | `200 { token, user: User }` | Role is **always `owner`**; any role field must be ignored. Password: 15–128 characters with no composition rules; store an adaptive hash (the backend uses `hashlib.scrypt`, NFR-02). Duplicate e-mail → `409 registration_failed`. |
| POST | `/auth/login` | `{ email, password }` | `200 { token, user: User }` | A wrong e-mail **or** password → `401 invalid_credentials` (one message for both). After 5 failures → `429 too_many_attempts` with `Retry-After`. |
| POST | `/auth/logout` | – | `204` | Ends the current session. |
| GET | `/auth/me` | – | `200 User` | |
| PATCH | `/auth/me` | `{ cityId }` or `{ displayName }` | `200 User` | `cityId: null` removes the city (FR-05). |
| POST | `/auth/password/change` | `{ current, next }` | `200 { ok: true }` | Wrong current password → `422` with `fields.current = "validation.currentPassword"`. *(Extra feature, not in requirements.)* |
| DELETE | `/auth/me` | `{ password }` | `200 { ok: true }` | Deletes the account; photo access ends immediately. *(Extra feature, not in requirements.)* |

## 2. Plants and care (FR-02, FR-03, FR-04)

| Method | Path | Request | Success | Rules |
|---|---|---|---|---|
| GET | `/plants` | – | `200 Plant[]` | Only the caller's plants, active and archived. |
| GET | `/plants/{id}` | – | `200 Plant` | Not the owner → `404`. |
| POST | `/plants` | `{ name, speciesId, location, wateringIntervalDays, intervalSource, fertilizeEveryDays, repotEveryMonths, note }` | `200 Plant` | `name` 1–40 chars, interval a whole number 1–365, `repotEveryMonths` 1–36 or null, `note` ≤ 500. |
| PATCH | `/plants/{id}` | same body | `200 Plant` | A suggested interval must never overwrite a `manual` one. |
| POST | `/plants/{id}/archive` | – | `200 Plant` | Archived plants leave the due list and weather checks; their cases stay. |
| POST | `/plants/{id}/restore` | – | `200 Plant` | |
| POST | `/plants/{id}/photo` | multipart `image` | `2xx` | Re-encode on the server (strip EXIF/GPS). *(Plant photo is an extra feature.)* |
| GET | `/plants/{id}/photo` | – | `200 image/jpeg` | `404` when there is no photo (the UI shows a placeholder). |
| DELETE | `/plants/{id}/photo` | – | `204` | |
| GET | `/plants/{id}/care-events` | – | `200 CareEvent[]` | Newest first, at most 50. |
| POST | `/plants/{id}/care-events` | `{ type }` + `Idempotency-Key` | `200 { event: CareEvent, plant: Plant }` | Same key → same event. Archived plant → `409 plant_archived`. `fertilize` and `repot` are extra features. |

Due date (computed by the client, `src/lib/care.js`) = Istanbul calendar date of `lastWateredAt`, or of `createdAt` when there is no watering yet, + `wateringIntervalDays`.

## 3. Weather advisories (FR-05, FR-06, NFR-03)

`GET /weather/advisories` (`?refresh=1` when the user presses Refresh) → `200`

```json
{
  "state": "ok | no_city | no_outdoor | unavailable",
  "reason": "missing | stale | gap",
  "providerProblem": "timeout | provider_error | null",
  "cityId": "istanbul", "cityName": "İstanbul",
  "source": "OpenWeather", "demoData": false,
  "fetchedAt": 1764860000000, "ageMinutes": 12, "fromCache": false,
  "advisories": [ { "type": "frost", "at": 1764900000000, "tempC": -2 } ],
  "affectedPlants": ["Balkon fesleğeni"],
  "samples": [ { "at": 1764860000000, "tempC": 4 } ]
}
```

Rules:
- The forecast is checked only when a city is set **and** at least one active outdoor plant exists. Otherwise return `no_city` or `no_outdoor`.
- The provider timeout is 3 s.
- A cached forecast may be used only if it was fetched at most 3 hours ago and its samples cover the next 24 hours. Otherwise return `unavailable` with **no** advisories.
- Use the samples for the next 24 hours: frost if any sample is ≤ 0 °C, heat if any is ≥ 35 °C. Return at most one advisory per type, with the time of the first sample that triggers it.

## 4. Photo cases (FR-07, FR-08, FR-09)

| Method | Path | Request | Success | Rules |
|---|---|---|---|---|
| GET | `/cases` | – | `200 Case[]` | The caller's cases, newest first, including cases of archived plants. |
| GET | `/cases/{id}` | – | `200 Case` | Not the owner or deleted → `404`. |
| GET | `/cases/{id}/photo` | – | `200 image/jpeg` | Latest photo only; owner only. |
| POST | `/cases` | multipart `plant_id`, `image` + `Idempotency-Key` | `200 Case` | Plant must be active (`409 plant_not_active`). Only JPEG/PNG up to 5 MiB that decodes; otherwise `422 invalid_file` (or 413/415) and **no case** (D1). Re-encode without metadata and store privately. Same key → same case. |
| POST | `/cases/{id}/photos` | multipart `image` + `Idempotency-Key` | `200 Case` | Replacement photo for Retake or "another photo requested". Screening runs again; the review status goes back to `requested` if the expert had asked for another photo. |
| DELETE | `/cases/{id}` | – | `200 { ok: true }` | Removed at once from the owner's list and the expert queue; photo access revoked immediately; stored copy purged within 24 h (NFR-05). |
| POST | `/cases/{id}/review-request` | `{ consent: true, note }` | `200 Case` | Missing consent → `422` with `fields.consent`. Expert review off → `503 expert_unavailable`. Retake case → `409 not_eligible`. **Single active request:** a repeat call returns the same case. |

The screening decision table runs in the order D1 → D6 (`src/lib/screening.js`). While the NFR-07 model evidence is missing, the server must return D4 `unavailable` and never a made-up label. `simulated` is always `false` from the real backend. No score is sent as a probability.

## 5. Expert (FR-10, FR-11) — role `expert` only, otherwise `403`

| Method | Path | Request | Success | Rules |
|---|---|---|---|---|
| GET | `/expert/queue` | – | `200 [{ id, speciesId, location, ownerAlias, requestedAt, outcomeCode }]` | Only cases whose review status is `requested`. The owner is shown as an alias, never by name or e-mail. Feature off → `503 expert_unavailable`. |
| GET | `/expert/cases/{id}` | – | `200 { id, speciesId, location, ownerAlias, requestedAt, note, outcome, history }` | Unshared, already reviewed or deleted case → `403 not_shared` (or `404` if it does not exist). |
| GET | `/expert/cases/{id}/photo` | – | `200 image/jpeg` | Same check. |
| POST | `/expert/cases/{id}/response` | `{ kind: "response" \| "another_photo", text }` | `200 { ok: true }` | `text` 10–2000 chars. Recorded **once**; a second call → `409 review_closed`. Store the expert name and date. |

## 6. Seedling swap (FR-12, later release — preview)

| Method | Path | Request | Success | Rules |
|---|---|---|---|---|
| GET | `/swap/listings?city=&q=` | – | `200 Listing[]` | Open listings, excluding the caller's own. `city` is a cityId; `q` searches title and species. |
| GET | `/swap/listings/mine` | – | `200 (Listing & { pendingCount })[]` | |
| GET | `/swap/listings/{id}` | – | `200 Listing & { isOwner, requests: (SwapRequest & { requesterName })[] }` | The owner sees all requests; a requester sees only their own. A closed listing is visible only to its owner and to people who requested it. |
| GET | `/swap/listings/{id}/photo` | – | `200 image/jpeg` | `404` when there is none. |
| POST | `/swap/listings` | `{ title, kind, speciesText, quantity, cityId, description }` | `200 Listing` | **No price field.** Text containing a phone number, address or price → `422` with `fields.<name> = "swap.err.phone" \| "swap.err.address" \| "swap.err.price"` (same rules as `src/lib/validators.js`). Only the city is stored as location. |
| POST | `/swap/listings/{id}/photo` | multipart `image` | `2xx` | Optional. |
| POST | `/swap/listings/{id}/close` | – | `200 { ok: true }` | Owner only. Pending requests become `declined`. |
| POST | `/swap/listings/{id}/requests` | – (no body) | `200 SwapRequest` | Not on your own listing (`403`). Listing closed → `409 listing_closed`. One active request per user and listing: a repeat call returns the existing one. |
| POST | `/swap/requests/{id}/withdraw` | – | `200 SwapRequest` | Requester only; pending requests only. |
| POST | `/swap/requests/{id}/accept` | – | `200 SwapRequest` | Owner only. **Accepting one request closes the listing**; other pending requests become `declined`. |
| GET | `/swap/requests/mine` | – | `200 (SwapRequest & { listingTitle, cityId, ownerName })[]` | |

Out of scope and removed from the frontend: messaging, reports, blocking, password reset.
