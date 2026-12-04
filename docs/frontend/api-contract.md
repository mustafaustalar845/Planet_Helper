# LeafGuard frontend ↔ backend API contract

The frontend calls these endpoints from `frontend/src/api/http.js` when `VITE_USE_MOCK=false`.
`frontend/src/api/mock/mockApi.js` implements the same behaviour in the browser and can be used as a reference implementation.

- Base URL: `VITE_API_URL` (default `http://localhost:8000/api`)
- Auth: `Authorization: Bearer <token>` on every request except register, login and password reset.
- Errors: HTTP status + JSON body `{"code": "<error_code>", "fields": {"<field>": "<i18n key>"}}`.
  FastAPI's `{"detail": {...}}` with the same keys is also accepted. The codes the UI translates are listed in `src/i18n/tr.js → errors`.
- `401` means the session has ended: the UI clears the token and opens the sign-in page.
- Dates are ISO 8601 or epoch milliseconds; calendar dates are calculated in **Europe/Istanbul**.
- CORS must allow `http://localhost:5173`.
- No API key is used by the frontend. The weather provider key stays on the server (NFR-02).

## Auth and account (FR-01)

| Method | Path | Body | Response / rules |
|---|---|---|---|
| POST | `/auth/register` | `{email, password, kvkkAck}` | `{token, user}`. **Role is always `owner`**; a role field in the body must be ignored. Password: 15–128 characters, no composition rules. Duplicate email → `409 registration_failed`. |
| POST | `/auth/login` | `{email, password}` | `{token, user}`. Wrong email **or** password → `401 invalid_credentials` (single generic message). Five failures in a row → `429 too_many_attempts` with `Retry-After` seconds. |
| POST | `/auth/logout` | – | `204` |
| GET | `/auth/me` | – | `user` |
| PATCH | `/auth/me` | `{cityId?: string\|null, displayName?}` | `user`. `cityId: null` removes the city (FR-05). |
| DELETE | `/auth/me` | `{password}` | Deletes the account and its data; photo access is revoked immediately. |
| POST | `/auth/password/change` | `{current, next}` | Other sessions are signed out. |
| POST | `/auth/password-reset/request` | `{email}` | Always `200 {ok:true}` (no account enumeration). Sends an e-mail. |
| POST | `/auth/password-reset/confirm` | `{token, password}` | `400 reset_invalid` for expired or unknown tokens. |

`user = {id, email, role: "owner"|"expert", displayName, cityId, createdAt}`

## Plants and care (FR-02, FR-03, FR-04)

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/plants` | – | Only the caller's plants, both active and archived. |
| GET | `/plants/{id}` | – | Another owner's plant → `404` (do not reveal that it exists). |
| POST | `/plants` | `{name, speciesId, location, wateringIntervalDays, intervalSource, fertilizeEveryDays?, repotEveryMonths?, note?}` | `speciesId` may be `"unknown"`. `location`: `indoor`/`outdoor`. Interval: whole days 1–365. `intervalSource`: `manual`/`suggested`. |
| PATCH | `/plants/{id}` | same fields | A suggested value must never overwrite a `manual` one. |
| POST | `/plants/{id}/archive` / `/restore` | – | Archived plants leave the due list, calendar and weather checks. Their cases stay accessible. |
| PUT/POST | `/plants/{id}/photo` | multipart `image` | Re-encode on the server (strip EXIF). |
| GET / DELETE | `/plants/{id}/photo` | – | Image bytes; owner only. No public URL. |
| GET | `/plants/{id}/care-events` | – | Newest first. |
| POST | `/plants/{id}/care-events` | `{type: "water"\|"fertilize"\|"repot"}` + header `Idempotency-Key` | **The same key returns the same event, with no duplicate.** Archived plant → `409 plant_archived`. Response: `{event, plant}`. |

`plant = {id, name, speciesId, location, wateringIntervalDays, intervalSource, fertilizeEveryDays, repotEveryMonths, note, hasPhoto, archived, createdAt, updatedAt, lastWateredAt, lastFertilizedAt, lastRepottedAt}`

Due date = local date (Europe/Istanbul) of `lastWateredAt`, or of `createdAt` when there is no watering yet, + `wateringIntervalDays`. The frontend computes it in `src/lib/care.js`; the backend should use the same rule.

## Weather (FR-05, FR-06, NFR-03)

`GET /weather/advisories?refresh=1`

```json
{
  "state": "ok | no_city | no_outdoor | unavailable",
  "reason": "missing | stale | gap",
  "providerProblem": "timeout | provider_error | null",
  "cityId": "istanbul", "cityName": "İstanbul",
  "source": "OpenWeather", "demoData": false,
  "fetchedAt": 1764860000000, "ageMinutes": 12, "fromCache": true,
  "advisories": [{ "type": "frost | heat", "at": 1764900000000, "tempC": -2 }],
  "affectedPlants": ["Balkon fesleğeni"],
  "samples": [{ "at": 1764860000000, "tempC": 4 }]
}
```

Server rules:
- Check the forecast only when a city is set **and** at least one active outdoor plant exists.
- Provider timeout is 3 s. A cached forecast may be reused only if it was fetched at most 3 hours ago and still covers the next 24 hours. Otherwise return `unavailable` and **no** advisories.
- Look at the samples for the next 24 hours: frost if any sample is ≤ 0 °C, heat if any sample is ≥ 35 °C. Return at most one advisory per type.

## Photo cases (FR-07, FR-08, FR-09)

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/cases` | – | The caller's cases, including cases of archived plants. |
| GET | `/cases/{id}` | – | `case` |
| GET | `/cases/{id}/photo` | – | Latest photo bytes; owner only. |
| POST | `/cases` | multipart `plant_id`, `image` + header `Idempotency-Key` | Plant must be active (`409 plant_not_active`). JPEG/PNG only, at most 5 MiB, must decode; otherwise `422 invalid_file` and **no case**. Re-encode without metadata. The same key returns the same case. |
| POST | `/cases/{id}/photos` | multipart `image` + `Idempotency-Key` | Replacement for Retake or "another photo requested". |
| DELETE | `/cases/{id}` | – | Removes the case from the owner view and the expert queue and revokes the photo immediately. The stored copy is purged within 24 h (NFR-05). |
| POST | `/cases/{id}/review-request` | `{consent: true, note?}` | Explicit consent is required. Only one active request per case; repeated calls return the same request. |

```
case = {id, plantId, plantName, plantArchived, speciesId, location, createdAt, photoCount, lastPhotoAt,
        outcome: {rule: "D1".."D6", code: "retake|unsupported|unavailable|inconclusive|provisional",
                  at, modelVersion, label},
        review: {status: "not_requested|requested|reviewed|another_photo_requested",
                 history: [{type: "requested|response|another_photo|photo_replaced", at, by?, note?, text?}]}}
```

The screening decision table is evaluated in the order D1 → D6 (`src/lib/screening.js`). While NFR-07 evidence is missing, the backend must return D4 `unavailable` and never a placeholder label. No score is sent as a probability.

## Expert (FR-10, FR-11), role `expert` only

| Method | Path | Notes |
|---|---|---|
| GET | `/expert/queue` | Cases whose review status is `requested`. Owners appear only as an alias. |
| GET | `/expert/cases/{id}` | Unshared, reviewed or deleted case → `403 not_shared`. |
| GET | `/expert/cases/{id}/photo` | Same check. |
| POST | `/expert/cases/{id}/response` | `{kind: "response"\|"another_photo", text}`, 10–2000 characters. Recorded **once**; a second call → `409 review_closed`. |

## Seedling swap (FR-12, later release, preview)

| Method | Path | Notes |
|---|---|---|
| GET | `/swap/listings?city=&q=` | Open listings, excluding the caller's own and blocked users. |
| GET | `/swap/listings/mine` | Includes `pendingCount`. |
| GET | `/swap/listings/{id}` | Owner sees all requests; a requester sees only their own. |
| POST | `/swap/listings` | `{title, kind, speciesText, quantity, cityId, description}`. There is **no price field**. Reject text that contains a phone number, address or price (`fields.<name> = "swap.err.*"`). |
| POST | `/swap/listings/{id}/close` | Pending requests become `declined`. |
| POST | `/swap/listings/{id}/requests` | `{message?}`. Only one active request per user and listing. |
| POST | `/swap/requests/{id}/accept` | **Accepting one request closes the listing**; other pending requests become `declined`. |
| POST | `/swap/requests/{id}/withdraw` | |
| GET | `/swap/requests/mine` | |
| GET / POST | `/swap/requests/{id}/messages` | Participants only; text 1–500 characters with the same content checks. |
| POST | `/reports` | `{targetType, targetId, reason}` |
| GET / POST / DELETE | `/blocks`, `/blocks/{userId}` | `POST {target}` accepts a user, listing or request id. |
