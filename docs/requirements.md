# LeafGuard requirements

This document is based on the team’s README and architecture notes. The supplied starter version is `3e13c8f`. These requirements describe what the app should do. Before the demo, the team checks which features work.

## Product scope

- **Accounts and roles.** Plant owners and plant-care experts have different account permissions.
- **Plant list and watering.** Owners keep a plant list. A plant-data API (a connection to another service) can suggest how often to water each plant type.
- **Frost and heat alerts.** LeafGuard uses an OpenWeatherMap forecast to warn about expected frost or heat.
- **Leaf photo and expert review.** A private photo record can show a possible problem and care advice. The owner can ask an expert to review it.
- **Seedling exchange.** Owners offer or request young plants without buying or selling them.

## Functional requirements

| Requirement | Expected behavior |
| --- | --- |
| FR-01 Account access | Register and sign in. Only expert accounts can use expert features. |
| FR-02 Plant list | Add, view, edit and archive plants. Record whether each plant is indoors or outdoors. Owners see their own records. |
| FR-03 Watering interval | Suggest how many days to wait between watering when plant data is available. Let owners enter or change this number. |
| FR-04 Care history | Show the next watering date. Saving a watering record updates this date and keeps the record in the care history. |
| FR-05 Weather location | Let the owner choose, change or clear the location used for weather alerts on outdoor plants. |
| FR-06 Frost and heat alerts | Show a frost or heat alert and its forecast time when the temperature crosses the agreed limits. Explain when no forecast is available. |
| FR-07 Photo upload | Accept a leaf photo that the app can open and link it to the owner’s plant. Show a clear error if the file cannot be accepted. |
| FR-08 Photo screening | If the model is ready, check the photo and show a possible problem and next step. Otherwise, explain whether a new photo is needed, the plant is unsupported, the service is unavailable or the result is uncertain. |
| FR-09 Case history | Let owners open or delete their saved private photo cases. A deleted photo must no longer be accessible. |
| FR-10 Request review | Add a case to the expert’s review list only when its owner asks. Keep only one open review request for each case. |
| FR-11 Expert reply | Let an expert reply to a shared case or request a clearer photo. Show the reply separately from the model result. |
| FR-12 Seedling exchange | Let owners list or request a seedling. The lister can accept a request or close the listing. The exchange has no payments. |

## Non-functional requirements

| Requirement | Expected behavior |
| --- | --- |
| NFR-01 Access | Use two owner accounts and an expert account to check that private records and unshared photos stay private. |
| NFR-02 Credentials | Keep API keys (service access keys) on the server. Store password hashes, not readable passwords. |
| NFR-03 Provider outage | Confirm that plant records still open when a provider is down and the app explains which data is unavailable. |
| NFR-04 Response feedback | Show a progress message while loading a forecast or checking a photo. Explain any failure and what the user can do next. |
| NFR-05 Photo privacy | Remove hidden photo details, such as GPS location. Check that users cannot open a deleted case. |
| NFR-06 Usability | Check that the main care steps work on a narrow screen and with a keyboard. Use clear labels and error messages. |
| NFR-07 Model limits | List supported plants, check the model with separate photos, and show uncertainty when a result is unreliable. |
| NFR-08 Saved records | After a restart, check that saved plants, watering events and case history are still available. |

## Demo walkthrough

Add one plant, check its watering interval, log a watering, check the forecast and open a leaf photo case. Show an expert reply or seedling exchange if the team has integrated those flows.

The plant-data provider is selected from the options in the architecture notes. Exact forecast limits, supported species and demo coverage follow the team’s implementation decisions.

See [the project README](../README.md), [architecture notes](architecture.md), and [analysis diagrams](diagrams/leafguard-analysis.drawio).

## Photo screening decision rules

Read the rules from the top. A dash means that later checks do not affect that outcome. If the team has not yet set the plant types the model supports, use the unavailable result (D4).

| Rule | File valid | Image clear | Plant supported | Model ready | Result reliable | Outcome |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | No | — | — | — | — | Reject the upload. |
| D2 | Yes | No | — | — | — | Ask for a clearer photo. |
| D3 | Yes | Yes | No | — | — | Plant not supported. |
| D4 | Yes | Yes | Yes | No | — | Screening unavailable. |
| D5 | Yes | Yes | Yes | Yes | No | Show an inconclusive result. |
| D6 | Yes | Yes | Yes | Yes | Yes | Show a possible issue and next step. |

The dashes combine cases with the same outcome. The six rules cover 16, 8, 4, 2, 1 and 1 of the 32 possible combinations.

## Use case descriptions and user stories

### UC-01 Sign in

- **Actor and precondition** Owner or expert. The user has an account and the sign-in screen is open.
- **Trigger** The user enters their login details.
- **Main flow** 1. Enter login details. 2. LeafGuard checks them. 3. Open the dashboard with the correct account permissions.
- **Alternative or error** Wrong login details show an error. The user stays signed out. New owners must register first (FR-01).
- **Result and requirements** The user is signed in with the correct permissions. FR-01.

As an owner, I want a private space for my plants.

### UC-02 Manage a plant

- **Actor and precondition** Signed-in owner. The plant list is open.
- **Trigger** The owner selects Add, Edit or Archive.
- **Main flow** 1. Enter or update plant details. 2. Choose indoor or outdoor care. 3. Review the suggested watering interval and save.
- **Alternative or error** Missing plant data allows a manual interval. The app asks for missing required details before saving. Archiving keeps the history but removes the plant from the watering list.
- **Result and requirements** The owner's plant record is saved or archived. FR-02, FR-03.

As an owner, I want care information for each plant I keep.

### UC-03 Log watering

- **Actor and precondition** Signed-in owner. An active plant and watering interval exist.
- **Trigger** The owner selects Log watering.
- **Main flow** 1. Open the plant. 2. Confirm the watering date. 3. Save the event. LeafGuard updates the next watering date.
- **Alternative or error** An archived plant is excluded from the due list. An invalid date shows an error and no watering record is saved.
- **Result and requirements** The event remains in history and the due date is updated. FR-04.

As an owner, I want to know when I last watered and when it is next due.

### UC-04 Check weather

- **Actor and precondition** Signed-in owner. An outdoor plant exists.
- **Trigger** The owner opens the weather panel.
- **Main flow** 1. Set or confirm the weather location. 2. Get the forecast. 3. Compare it with the configured limits and display any alert with its forecast time.
- **Alternative or error** Without a location, ask the owner to set one. If the weather service fails, show a message. Plant records still work.
- **Result and requirements** The owner sees a forecast, a relevant alert or a clear message that the forecast is unavailable. FR-05, FR-06.

As a balcony grower, I want a warning before frost or heat.

### UC-05 Upload a leaf photo

- **Actor and precondition** Signed-in owner. The owner has an active plant record.
- **Trigger** The owner chooses Upload photo.
- **Main flow** 1. Select a leaf photo. 2. Check that the file can be accepted. 3. Save a private case linked to the plant. 4. Check the photo with the model if available and show the case status.
- **Alternative or error** Reject invalid files. Unclear, unsupported, unavailable and inconclusive results follow decision rules D2-D5. Do not present the result as a certain diagnosis.
- **Result and requirements** An accepted case is available in the owner's history and can be deleted. FR-07, FR-08, FR-09.

As an owner, I want a clear next step when a leaf looks unhealthy.

### UC-06 Request a review

- **Actor and precondition** Signed-in owner. The owner has a saved photo case that has not been deleted.
- **Trigger** The owner selects Request expert review.
- **Main flow** 1. Open the case. 2. Confirm sharing. 3. Create one open request and show the case in the expert’s review list.
- **Alternative or error** If the owner clicks again, show the same open request. Reject requests for another owner's or a deleted case.
- **Result and requirements** The shared case has a pending review request. FR-10.

As an owner, I want to choose when to share a photo.

### UC-07 Review a case

- **Actor and precondition** Signed-in expert. An open review request exists for a shared case.
- **Trigger** The expert selects the request.
- **Main flow** 1. Read the image and plant context. 2. Write feedback or ask for a clearer photo. 3. Save the response with the expert identity and date.
- **Alternative or error** Block access to unshared or deleted cases. An owner account cannot submit an expert response. Empty feedback is not saved.
- **Result and requirements** The owner sees the dated expert response separately from the model output. FR-11.

As an expert, I want the leaf image and plant context before I reply.

### UC-08 Swap a seedling

- **Actor and precondition** Signed-in owners. One owner has a young plant to offer.
- **Trigger** One owner posts a young plant or another owner requests it.
- **Main flow** 1. Publish the seedling details. 2. Another owner submits a request. 3. The owner who posted it accepts a request or closes the listing.
- **Alternative or error** Closed listings do not accept new requests. Only the owner who posted a listing may accept requests or close it. Ask for missing details before posting.
- **Result and requirements** The listing and request status are saved without taking payment. FR-12.

As an owner, I want to exchange spare seedlings locally without payment.
