# LeafGuard requirements

Proposed baseline for Group 14, 2 December 2026. Repository snapshot reviewed: `3e13c8f9d747fc93cfaa43cebfc13acecf88e772`. Field findings, team approval and feature verification are pending.

## Build order

1. Add owner sign-in and access checks. Persist inventory and the watering log (FR-01–04). Seed two owner fixtures for access checks.

2. Implement optional city preferences and the weather adapter (FR-05–06). Show the source and timestamp for the forecast, or show the unavailable state. Identify offline fixtures in tests and demos.

3. Implement private photo intake, history, deletion and access revocation (FR-07/09). Verify metadata stripping and purge. A valid case shows Screening unavailable when the model is off and the image and species pass earlier checks.

4. Enable FR-08 after the model evidence in NFR-07 is reviewed. Enable FR-10/11 when an authorized expert and the queue are ready. FR-12 remains a later release candidate.

Species metadata enrichment in FR-03 is conditional on an approved provider and mapping. Manual care works with an unknown species, missing data or no API key.

## Functional requirements

| ID | Priority | Requirement | Acceptance criterion | Basis | Use case |
| --- | --- | --- | --- | --- | --- |
| FR-01 | Core | Account and session. Register a plant-owner account, sign in and sign out. Grant the expert role through controlled provisioning only. | A valid owner can sign in. Duplicate registration is handled. Signed-out calls require authentication. A registration request cannot create an expert. | DOC-02/H-05 | UC-01 |
| FR-02 | Core | Plant inventory. Let an owner add, list, edit and archive their plants. Store a name, species or Unknown, and an indoor/outdoor flag. | The created record persists after sign-in. Archiving removes it from active care without breaking its existing photo-case references. Other owners cannot see or edit it. | DOC-02/H-01 | UC-02 |
| FR-03 | Core | Watering interval. Let the owner set a positive interval in whole days and see whether it is manual or suggested. An approved species mapping may prefill a suggestion. Preserve manual overrides. | Unknown species or a source without an interval allows manual entry. An API outage preserves it. Changing the interval recalculates the due date from the latest watering or, if none, creation date. | DOC-02/H-01/[11] | UC-02 |
| FR-04 | Core | Care history and due list. Display today's due and overdue plants in app. Log a watering with its time and recalculate the due date from the latest valid event. | A plant last watered on local Dec. 2 with a 3-day interval is due Dec. 5. Retrying the same log request records one event. Archived plants do not appear in the list. | DOC-02/H-01 | UC-03 |
| FR-05 | Core | Optional city preference. Allow manual selection, change and removal of a city-level location. Enable forecast checks only for a selected city and outdoor plants. | No location permission is requested. Removing the city or archiving the last outdoor plant stops alert checks for that account. The care dashboard remains usable. | DOC-02/H-02/[16] | UC-04 |
| FR-06 | Core | In-app frost and heat advisories. On dashboard load or user refresh, check city forecast samples for the next 24 hours. Show advisory type, time and source. Handle missing and stale data explicitly. | Using provisional demo thresholds, 0 °C produces frost and 35 °C heat. Trigger one card per applicable type. Indoor-only accounts receive no cards. A stale or missing forecast is labeled unavailable and produces no fresh card. | DOC-02/H-02/[16], [17] | UC-04 |
| FR-07 | Core | Private photo intake. On an active plant, accept a valid JPEG or PNG up to 5 MiB after displaying the upload notice. Re-encode without image metadata. Store it privately under its own case ID. | A valid image creates one case per submission key. An invalid, corrupt or oversized image creates no case. The owner can see the intake status. Files have no public URL. | DOC-02/H-03/[6] | UC-05 |
| FR-08 | Conditional | Photo screening. When a validated model is enabled, screen supported plants and publish a possible issue with its model version and provisional status. Withhold a label if the model is unavailable, the species is unsupported, the image is unusable or confidence is insufficient. | Only a usable, supported and sufficiently reliable result displays a possible issue. Unavailable, unsupported, retake and inconclusive paths follow the decision table. No placeholder is displayed as an actual result. | DOC-02/H-03/[3], [4], [5], [6], [7], [8], [9], [10] | UC-05 |
| FR-09 | Core | Case history and deletion. Show the owner each case status and outcome for their plant. Let them delete a case and revoke access to its photo and review workflow. | The owner can reopen an existing case with its current status. Deletion removes the case from both owner view and any expert queue, revokes the photo immediately and starts the purge defined in NFR-05. | DOC-02/H-03/[18] | UC-05 |
| FR-10 | Conditional | Expert request. Let an owner explicitly share an eligible existing case with a provisioned expert queue. Keep a single active request for the same case. | The unshared case is absent from the queue. Repeated requests keep one active entry. Only provisioned experts can view the shared review payload. Expert access ends on deletion. | DOC-02/H-04/[18] | UC-06 |
| FR-11 | Conditional | Expert response. Let a provisioned expert open a shared case and submit a dated response or request another photo. Distinguish the response from the automated result. | The owner sees who provided each type of result and when. A submitted response is recorded once against an active shared case. The expert cannot review a private or deleted case. | DOC-02/H-04/[9] | UC-07 |
| FR-12 | Later | Non-commercial seedling exchange. Let owners list a seedling, browse and request an exchange, and let the listing owner close or accept a request. | A listing shows a city-level area only. One accepted request closes the listing to others. The flow provides no payment field and no public home address. | DOC-02/H-06 | UC-08 |

## Non-functional requirements

| ID | Priority | Requirement | Verification | Related FRs |
| --- | --- | --- | --- | --- |
| NFR-01 | Core | Authorization. Check role and object ownership or share status server-side on all private reads and writes. | Using two owners and one expert fixture, verify all unrelated owner requests and unshared expert requests are rejected. | FR-01/02/07/09/10/11 |
| NFR-02 | Core | Credentials and secrets. Hash passwords with a framework-supported adaptive password hasher. Store provider keys server-side. Require HTTPS for a shared deployment. | Inspect storage and the built client. Stored credentials are password hashes, provider keys are absent, and the shared deployment redirects or blocks HTTP. | FR-01/06 |
| NFR-03 | Core | Provider isolation. A forecast request has a 3-second provider timeout and may reuse a forecast fetched at most 3 hours earlier, if its samples still cover the advisory period needed for display. Label forecast time and any gap. Keep care and case features available. | With a slow or failed provider, show the last eligible forecast or unavailable. A forecast fetched over 3 hours earlier generates no advisory. Inventory access remains available. | FR-03/04/06/07 |
| NFR-04 | Core | Responsiveness. Local non-upload inventory and due-list endpoints should meet p95 ≤ 750 ms across 30 sequential calls on a documented Compose demo host with 100 plants for the owner. Time network providers separately. | Record host specifications, seed size and measured p95 using a warmed service. Report the measured value in 5.12. | FR-02/04 |
| NFR-05 | Core | Photo lifecycle. Strip EXIF and other input metadata by re-encoding. Do not log images, location metadata or credentials. Revoke access on delete and remove the demo's primary photo copy within 24 hours. Do not include participant images in repo or backups for the demo. | Inspect the stored copy and logs and test immediate access denial plus purge with a simulated clock. Use owned or licensed fixture images. | FR-07/09/10/11 |
| NFR-06 | Core | Usability and accessibility. Make the care and photo-intake flows keyboard operable and usable at a 360 px viewport. Associate fields with labels and give errors in text. | Complete sign-in, adding a plant, logging care and upload using keyboard navigation. Check a 360 px view for inaccessible controls and horizontal scrolling. | FR-01/02/04/07 |
| NFR-07 | Conditional | Model evaluation and transparency. Before showing real predictions, pin model and data versions. Check for duplicate images across splits and document independent phone-image evaluation, supported classes, per-class results, threshold selection and coverage. Never expose an uncalibrated score as a probability. | A recorded release review includes class counts, confusion matrix, macro-F1, abstention coverage and known limits. With missing evidence, keep the demo in screening-unavailable mode. | FR-08/11 |
| NFR-08 | Core | Persistence and recovery. Persist inventory, case metadata and the watering log across a backend restart. Use atomic writes or equivalent reconciliation for photo intake, care logs and any active expert request. | Restart containers and retry interrupted writes. Previously accepted records persist and failed submissions leave neither visible partial records nor accessible orphan photos. | FR-02/04/07/09/10 |

## Screening decision table

Evaluate a valid image in this order. A dash means irrelevant. Store valid submissions privately. A model outage produces the unavailable state, with no fabricated label.

| Rule | File valid | Image usable | Species supported | Model ready | Result adequate | Action |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | No | — | — | — | — | Reject. No case. |
| D2 | Yes | No | — | — | — | Retake. Keep the private case. |
| D3 | Yes | Yes | No | — | — | Unsupported species. |
| D4 | Yes | Yes | Yes | No | — | Screening unavailable. |
| D5 | Yes | Yes | Yes | Yes | No | Inconclusive. |
| D6 | Yes | Yes | Yes | Yes | Yes | Show provisional result. |

Show a provisional result only if the model is enabled and documented, the species and output label are supported, and the approved reliability threshold is met. A review request is a distinct action on an existing case. An unresolved Retake needs a replacement submission. A closed review stays in case history.

## Data and state conventions

- Care due date is the calendar date of the latest watering event plus the saved whole-day interval. Use the local date of record in the proposed classroom timezone, Europe/Istanbul. Before the first event, use the plant's creation date.
- Use the next 24 hours of forecast samples. Demo triggers are frost at or below 0 °C and heat at or above 35 °C. These are advisory parameters to approve. City is optional. In-app advisories apply only when an active outdoor plant exists.
- Album originals stay out of public URLs, the repo and logs. Retain the sanitized copy for active cases within the approved lifecycle. An archived plant is excluded from the due list and existing linked cases remain accessible until deleted.
- Display screening and review separately. Example review states are Not requested, Requested, Reviewed and Another photo requested.

## Evidence and decisions before release

- DOC-02 refers to the supplied repository snapshot, especially README and docs/architecture.md. H-01–H-06 are local hypotheses. The numbered sources in the requirement table refer to the analysis report’s reference list.
- Record confirmed scope, module owners, provider plan, model classes and review staffing. Mark the remaining decisions as pending until approved.
- Link only anonymized research summaries and test outcomes. Update the requirement basis when a survey or interview supports, contradicts or changes it.
