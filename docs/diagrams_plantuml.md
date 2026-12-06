# LeafGuard — PlantUML Diagram Codes (Sections 5.7 & 5.8)

This file contains the complete **PlantUML** source code for every diagram required in **Section 5.7 (Software Design)** and **Section 5.8 (Technical Architecture)** of the SWE307 Term Project Report, kept strictly synchronized with the `.puml` sources and rendered `.svg` files in [docs/diagrams of architecture/](./diagrams%20of%20architecture/).

### How to Generate the Diagram Images
1. Copy any `@startuml ... @enduml` block below (or open the corresponding `.puml` file under `docs/diagrams of architecture/`).
2. Render with PlantUML (`java -jar plantuml.jar -tsvg -charset UTF-8 <file>.puml`) or the VS Code PlantUML extension (`Alt+D` to preview, export as `.svg` / `.png`).

---

## Diagram 1 (Section 5.7.1): UML Class Diagram

```plantuml
@startuml LeafGuard_Class_Diagram
title LeafGuard — UML Class Diagram (Aligned with Implemented Code — Section 5.7.1)
skinparam classAttributeIconSize 0
skinparam shadowing false

package "Domain Enumerations" {
  enum UserRole {
    owner
    expert
  }

  enum PlantLocation {
    indoor
    outdoor
  }

  enum IntervalSource {
    manual
    suggested
  }

  enum CareEventType {
    water
    fertilize
    repot
  }

  enum OutcomeRule {
    D1
    D2
    D3
    D4
    D5
    D6
  }

  enum OutcomeCode {
    retake
    unsupported
    unavailable
    inconclusive
    provisional
  }

  enum ReviewStatus {
    not_requested
    requested
    reviewed
    another_photo_requested
  }

  enum ReviewDecision {
    response
    another_photo
  }

  enum AlertType {
    frost
    heat
  }

  enum SwapKind {
    seedling
    seed
    cutting
  }

  enum ListingStatus {
    open
    closed
  }

  enum SwapRequestStatus {
    pending
    accepted
    declined
    withdrawn
  }
}

abstract class User {
  # id : int
  # displayName : str
  # email : str
  # passwordHash : str
  # role : UserRole
  # cityId : str
  # kvkkConsent : bool
  # failedLoginCount : int
  # lockedUntil : datetime
  # createdAt : datetime
  + registerOwner(data: RegisterRequest) : AuthResponse
  + login(email: str, password: str) : AuthResponse
  + updateProfile(cityId: str, displayName: str) : UserOut
  + deleteAccount(password: str) : void
}

class PlantOwner {
  + addPlant(data: PlantCreateRequest) : PlantOut
  + archivePlant(plantId: int) : PlantOut
  + logCareEvent(plantId: int, type: CareEventType, idempotencyKey: str) : CareLogResponse
  + createCase(plantId: int, image: bytes, submissionKey: str) : CaseOut
  + replaceCasePhoto(caseId: int, image: bytes, submissionKey: str) : CaseOut
  + requestExpertReview(caseId: int, consent: bool, note: str) : CaseOut
  + deleteCase(caseId: int) : void
  + createListing(data: SwapListingCreateRequest) : SwapListingOut
  + requestSwap(listingId: int) : SwapRequestOut
  + acceptSwapRequest(requestId: int) : SwapRequestOut
}

class AgriculturalExpert {
  - expertiseField : str
  - licenseNumber : str
  + listExpertQueue() : List<ExpertQueueItemOut>
  + getExpertCase(caseId: int) : ExpertCaseDetailOut
  + submitExpertResponse(caseId: int, decision: ReviewDecision, text: str) : void
}

class UserSession {
  - id : int
  - userId : int
  - jti : str
  - expiresAt : datetime
  - revoked : bool
  + revoke() : void
}

class SpeciesMetadata {
  - speciesId : str
  - externalApiId : str
  - commonNameTr : str
  - commonNameEn : str
  - scientificName : str
  - defaultWateringDays : int
  - isScreeningSupported : bool
  - cachedAt : datetime
  - expiresAt : datetime
}

class Plant {
  - id : int
  - ownerId : int
  - speciesId : str
  - name : str
  - location : PlantLocation
  - isArchived : bool
  - wateringIntervalDays : int
  - intervalSource : IntervalSource
  - fertilizeEveryDays : int
  - repotEveryMonths : int
  - photoPath : str
  - lastWateredAt : datetime
  + calculateNextWateringDate() : str
  + setArchived(archived: bool) : void
}

class CareEvent {
  - id : int
  - plantId : int
  - ownerId : int
  - eventType : CareEventType
  - idempotencyKey : str
  - occurredAt : datetime
  - notes : str
}

class DiseaseDiagnosis {
  - id : int
  - plantId : int
  - ownerId : int
  - submissionKey : str
  - imagePath : str
  - photoCount : int
  - outcomeRule : OutcomeRule
  - outcomeCode : OutcomeCode
  - modelVersion : str
  - predictedLabel : str
  - isSharedWithExpert : bool
  - reviewStatus : ReviewStatus
  - isDeleted : bool
  - createdAt : datetime
}

class ExpertReview {
  - id : int
  - diagnosisId : int
  - expertId : int
  - decision : ReviewDecision
  - observationText : str
  - reviewedAt : datetime
}

class ReviewHistoryEvent {
  - id : int
  - diagnosisId : int
  - eventType : str
  - actorName : str
  - note : str
  - text : str
  - createdAt : datetime
}

class MediaPurgeQueue {
  - id : int
  - filePath : str
  - purgeAt : datetime
  - purged : bool
}

class WeatherForecastCache {
  - id : int
  - cityId : str
  - locationLat : float
  - locationLon : float
  - samplesJson : str
  - sourceName : str
  - fetchedAt : datetime
  - expiresAt : datetime
}

class WeatherAlert {
  - id : int
  - userId : int
  - cacheId : int
  - cityId : str
  - alertType : AlertType
  - forecastTempC : float
  - thresholdC : float
  - forecastTime : datetime
  - triggeredAt : datetime
}

class SeedlingSwapListing {
  - id : int
  - ownerId : int
  - title : str
  - kind : SwapKind
  - speciesText : str
  - quantity : int
  - description : str
  - cityId : str
  - photoPath : str
  - status : ListingStatus
  - acceptedRequestId : int
  - createdAt : datetime
}

class SwapRequest {
  - id : int
  - listingId : int
  - requesterId : int
  - status : SwapRequestStatus
  - createdAt : datetime
}

' --- Design Pattern Interfaces & Implementations ---
interface IDiseaseClassificationStrategy <<Strategy>> {
  + predict(imageBytes: bytes, speciesId: str, width: int, height: int, brightness: float, speciesSupported: bool) : ScreeningResult
}

class NullScreeningStrategy {
  + predict(...) : ScreeningResult
}

class ValidatedMLStrategy <<future / NFR-07>> {
  - modelPath : str
  - modelVersion : str
  + predict(...) : ScreeningResult
}

interface IPlantMetadataProvider <<Adapter>> {
  + searchSpecies(db: Session, query: str) : List<SpeciesMetadata>
  + getSpeciesDetails(db: Session, speciesId: str) : SpeciesMetadata
}

class LocalCachedPlantProvider {
  + searchSpecies(db: Session, query: str) : List<SpeciesMetadata>
  + getSpeciesDetails(db: Session, speciesId: str) : SpeciesMetadata
}

interface IWeatherProvider <<Adapter>> {
  + sourceName : str
  + fetchForecast(lat: float, lon: float) : List<ForecastSample>
}

class OpenWeatherMapAdapter {
  - baseUrl : str
  - timeoutSeconds : float = 3.0
  + fetchForecast(lat: float, lon: float) : List<ForecastSample>
}

class CaseService <<Service>> {
  + createCase(db: Session, owner: User, plantId: int, rawBytes: bytes, submissionKey: str) : CaseOut
  + replaceCasePhoto(db: Session, owner: User, caseId: int, rawBytes: bytes, submissionKey: str) : CaseOut
  + deleteCase(db: Session, owner: User, caseId: int) : void
  + requestExpertReview(db: Session, owner: User, caseId: int, data: ReviewRequestCreate) : CaseOut
  + runDuePurges(db: Session) : int
}

class WeatherService <<Service>> {
  + getWeatherAdvisories(db: Session, owner: User, refresh: bool) : WeatherAdvisoriesOut
}

' --- Relationships ---
PlantOwner --|> User
AgriculturalExpert --|> User

User "1" *-- "0..*" UserSession : tracks >
PlantOwner "1" --> "0..*" Plant : owns >
Plant "0..*" --> "0..1" SpeciesMetadata : references >
Plant "1" *-- "0..*" CareEvent : logs >
Plant "1" *-- "0..*" DiseaseDiagnosis : tracks cases >

DiseaseDiagnosis "1" *-- "0..*" ExpertReview : reviewed via (1:N) >
DiseaseDiagnosis "1" *-- "0..*" ReviewHistoryEvent : logs timeline >
AgriculturalExpert "1" --> "0..*" ExpertReview : authors >
CaseService ..> MediaPurgeQueue : schedules 24h purge >

PlantOwner "1" *-- "0..*" WeatherAlert : receives >
WeatherForecastCache "0..1" --> "0..*" WeatherAlert : serves >

PlantOwner "1" --> "0..*" SeedlingSwapListing : publishes >
PlantOwner "1" --> "0..*" SwapRequest : submits >
SeedlingSwapListing "1" *-- "0..*" SwapRequest : receives >

NullScreeningStrategy ..|> IDiseaseClassificationStrategy
ValidatedMLStrategy ..|> IDiseaseClassificationStrategy
CaseService o--> IDiseaseClassificationStrategy : evaluates D1-D6 >
CaseService ..> DiseaseDiagnosis : manages >

LocalCachedPlantProvider ..|> IPlantMetadataProvider
IPlantMetadataProvider ..> SpeciesMetadata : queries >
OpenWeatherMapAdapter ..|> IWeatherProvider
WeatherService o--> IWeatherProvider : queries >
WeatherService ..> WeatherForecastCache : caches >
WeatherService ..> WeatherAlert : generates >

@enduml
```

---

## Diagram 2 (Section 5.7.2): UML Sequence Diagram — Cache-First City Weather Advisories

```plantuml
@startuml LeafGuard_Seq_Weather_Alerts
mainframe sd LeafGuard_Weather_Advisories_Cache_First
hide footbox
skinparam shadowing false
skinparam responseMessageBelowArrow true

actor ":PlantOwner" as Owner
participant ":WebFrontend" as UI
participant ":WeatherService" as Service
participant ":SQLAlchemySession" as DB
participant ":OpenWeatherMapAdapter" as Adapter
participant ":OpenWeatherMapAPI" as OWM

Owner -> UI : openOrRefreshDashboard()
activate UI

UI -> Service : GET /api/weather/advisories?refresh=0|1 (Bearer JWT)
activate Service

Service -> DB : getOwnerCityAndOutdoorPlants(owner.id)
activate DB
DB --> Service : city_id (CITIES lat/lon), outdoor_plants[]
deactivate DB

alt [city_id missing or invalid]
    Service --> UI : 200 OK (state = "no_city")
    UI --> Owner : showCitySetupPrompt()
else [no active outdoor plants]
    Service --> UI : 200 OK (state = "no_outdoor")
    UI --> Owner : showNoOutdoorNotice()
else [city set AND active outdoor plant exists]
    Service -> DB : query WeatherForecastCache(city_id)
    activate DB
    DB --> Service : cache (or None)
    deactivate DB

    alt [refresh == 0 AND cache != None AND (now - fetched_at) <= 1h]
        Service -> Service : fromCache = true (zero external API calls)
    else [refresh == 1 OR cache is None OR (now - fetched_at) > 1h]
        Service -> Adapter : fetch_forecast(lat, lon) [timeout = 3.0s]
        activate Adapter
        Adapter -> OWM : GET /data/2.5/forecast?lat={lat}&lon={lon}&units=metric
        activate OWM
        OWM --> Adapter : ForecastSample[] or Timeout/Error
        deactivate OWM
        Adapter --> Service : samples[] or WeatherProviderError
        deactivate Adapter

        alt [fetch succeeded]
            Service -> DB : upsert WeatherForecastCache(city_id, samples_json, expires_at = now + 3h)
            activate DB
            DB --> Service : saved cache
            deactivate DB
        else [WeatherProviderError: timeout | provider_error]
            Service -> Service : keep existing cache if present (fromCache = true)
        end
    end

    Service -> Service : _evaluate_samples(samples, fetched_ms, now_ms) [NFR-03]
    alt [fetched_at <= 3h AND 24h samples complete (gap <= 3h)]
        Service -> Service : detect frost (<= 0.0 C) and heat (>= 35.0 C)
        opt [advisories detected]
            Service -> DB : insert WeatherAlert rows
            activate DB
            DB --> Service : committed
            deactivate DB
        end
        Service --> UI : 200 OK (state = "ok", advisories[], affectedPlants[], samples[])
        UI --> Owner : displayAdvisoryCards()
    else [missing OR age > 3h ("stale") OR 24h coverage gap ("gap")]
        Service --> UI : 200 OK (state = "unavailable", reason, providerProblem, advisories = [])
        UI --> Owner : showUnavailableNoticeNoCard()
    end
end
deactivate Service
deactivate UI

@enduml
```

---

## Diagram 3 (Section 5.7.3): UML State Machine Diagram — Photo Case & Screening Lifecycle

```plantuml
@startuml LeafGuard_State_DiseaseDiagnosis
title LeafGuard — State Machine Diagram: Photo Case & Screening Lifecycle (Section 5.7.3)
hide empty description
skinparam shadowing false

[*] --> ValidatingIntake : createCase(plant_id, image, Idempotency-Key)

ValidatingIntake --> [*] : [D1: file invalid / >5 MiB / plant archived]\n/ raise 422 invalid_file or 409 plant_not_active
ValidatingIntake --> PrivateCaseCreated : [JPEG/PNG valid] / sanitize_image_bytes() + save_private_jpeg()

PrivateCaseCreated --> Screening : _evaluate_screening()
Screening : entry / check species_supported & image usability
Screening : do / screening_strategy.predict() -> decide_screening(D2..D6)

state quality_gate <<choice>>
Screening --> quality_gate : outcome_evaluated()

quality_gate --> RetakeRequired : [D2: minDim < 256 or brightness out of range]\n/ outcome_code = "retake"
quality_gate --> EligiblePrivateCase : [image usable]

RetakeRequired : entry / promptRetake() (409 not_eligible on share)
RetakeRequired --> Screening : replaceCasePhoto() [POST /api/cases/{id}/photos]\n/ queue old image to MediaPurgeQueue (24h)
RetakeRequired --> Deleted : deleteCase()

state "EligiblePrivateCase (Private by Default, review_status = not_requested)" as EligiblePrivateCase {
  state outcome_gate <<choice>>
  [*] --> outcome_gate
  outcome_gate --> UnsupportedSpecies : [D3: species_supported == false]\n/ outcome_code = "unsupported"
  outcome_gate --> ScreeningUnavailable : [D4: model_ready == false (NullScreeningStrategy)]\n/ outcome_code = "unavailable"
  outcome_gate --> Inconclusive : [D5: result_adequate == false]\n/ outcome_code = "inconclusive"
  outcome_gate --> ProvisionalResult : [D6: result_adequate == true]\n/ outcome_code = "provisional"
}

EligiblePrivateCase --> Screening : replaceCasePhoto() [POST /api/cases/{id}/photos]
EligiblePrivateCase --> ExpertReviewProcess : requestExpertReview(consent=true)\n/ is_shared_with_expert = true, status = "requested"
EligiblePrivateCase --> Deleted : deleteCase()

state "ExpertReviewProcess (Explicitly Shared)" as ExpertReviewProcess {
  [*] --> Requested
  Requested : entry / visible in GET /api/expert/queue (ownerAlias)
  Requested --> ExpertResponded : submit_expert_response(kind="response")\n/ status = "reviewed", append ExpertReview
  Requested --> AnotherPhotoRequested : submit_expert_response(kind="another_photo")\n/ status = "another_photo_requested", append ExpertReview
  AnotherPhotoRequested --> Requested : replaceCasePhoto() [POST /api/cases/{id}/photos]\n/ re-run screening + append "photo_replaced"
  ExpertResponded --> Requested : requestExpertReview(consent=true)\n/ optional follow-up review request
}

ExpertReviewProcess --> Deleted : deleteCase() [DELETE /api/cases/{id}]

Deleted : entry / is_deleted=true, is_shared_with_expert=false,\nqueue photo to MediaPurgeQueue (24h)
Deleted --> [*]

@enduml
```

---

## Diagram 4 (Section 5.7.4): UML Component Diagram

```plantuml
@startuml LeafGuard_Component_Diagram
title LeafGuard — UML Component Diagram (Aligned with Implemented Code — Section 5.7.4)
left to right direction
skinparam componentStyle uml2
skinparam shadowing false
skinparam nodesep 25
skinparam ranksep 65
skinparam Padding 6

' Column 1: Entry Interface & Frontend
interface "ILeafGuardUI" as IUI
[WebFrontend\n(React + Vite SPA)] as WebFrontend

' Column 2: API Gateway
interface "IRestAPI\n(/api/*)" as IRest
[BackendAPI\n(FastAPI)] as BackendAPI

' Column 3: Backend Service Connectors
interface "IAuth" as IAuth
interface "ISwap" as ISwap
interface "IExpert" as IExpert
interface "ICase" as ICase
interface "IPlant" as IPlant
interface "IWeather" as IWeather

' Column 4: Backend Services
[AuthService]
[SwapService]
[ExpertService]
[CaseService]
[PlantService]
[WeatherService]

' Column 5: Persistence, Image/ML & Provider Interfaces
interface "ISQLAlchemySession" as IDB
interface "IImageSanitizer" as ISanitize
interface "IDiseaseClassificationStrategy" as IML
interface "IPlantMetadataProvider" as IPlantExt
interface "IWeatherProvider" as IWeatherExt

' Column 6: Concrete Persistence, Strategies & Adapters
[SQLite (leafguard.db)\n17 ORM Tables] as SQLiteDB
[ImageSanitizer & MediaStore\n(Pillow EXIF Strip + Purge Queue)] as MediaStore
[NullScreeningStrategy\n(D1-D6 Gate / Pluggable ML)] as MLStrategy
[LocalCachedPlantProvider\n(Seeded species_metadata)] as PlantProvider
[OpenWeatherMapAdapter\n(3s Timeout)] as WeatherAdapter

' Column 7: External Cloud API
[OpenWeatherMap API] as OWM

' --- Vertical ordering ---
IAuth -[hidden]down- ISwap
ISwap -[hidden]down- IExpert
IExpert -[hidden]down- ICase
ICase -[hidden]down- IPlant
IPlant -[hidden]down- IWeather

[AuthService] -[hidden]down- [SwapService]
[SwapService] -[hidden]down- [ExpertService]
[ExpertService] -[hidden]down- [CaseService]
[CaseService] -[hidden]down- [PlantService]
[PlantService] -[hidden]down- [WeatherService]

IDB -[hidden]down- ISanitize
ISanitize -[hidden]down- IML
IML -[hidden]down- IPlantExt
IPlantExt -[hidden]down- IWeatherExt

SQLiteDB -[hidden]down- MediaStore
MediaStore -[hidden]down- MLStrategy
MLStrategy -[hidden]down- PlantProvider
PlantProvider -[hidden]down- WeatherAdapter

' --- Connections ---
IUI - WebFrontend
WebFrontend -( IRest
IRest - BackendAPI

BackendAPI -( IAuth
IAuth - [AuthService]

BackendAPI -( ISwap
ISwap - [SwapService]

BackendAPI -( IExpert
IExpert - [ExpertService]

BackendAPI -( ICase
ICase - [CaseService]

BackendAPI -( IPlant
IPlant - [PlantService]

BackendAPI -( IWeather
IWeather - [WeatherService]

IDB - SQLiteDB
[AuthService] ..> IDB : <<use>>
[SwapService] ..> IDB : <<use>>
[ExpertService] ..> IDB : <<use>>
[CaseService] ..> IDB : <<use>>
[PlantService] ..> IDB : <<use>>
[WeatherService] ..> IDB : <<use>>

ISanitize - MediaStore
[AuthService] ..> ISanitize : <<use>>
[PlantService] ..> ISanitize : <<use>>
[CaseService] ..> ISanitize : <<use>>
[ExpertService] ..> ISanitize : <<use>>
[SwapService] ..> ISanitize : <<use>>

[CaseService] -( IML
IML - MLStrategy

[PlantService] -( IPlantExt
IPlantExt - PlantProvider
PlantProvider ..> IDB : <<use>>

[WeatherService] -( IWeatherExt
IWeatherExt - WeatherAdapter
WeatherAdapter ..> OWM : <<use>>

@enduml
```

---

## Diagram 5 (Section 5.7.5): UML Deployment Diagram

```plantuml
@startuml LeafGuard_Deployment_Diagram
title LeafGuard — UML Deployment Diagram (Aligned with docker-compose.yml — Section 5.7.5)
skinparam componentStyle uml2
skinparam shadowing false
skinparam roundcorner 6
skinparam nodesep 35
skinparam ranksep 45
skinparam ArrowColor #2C3E50

skinparam frame {
  BackgroundColor #F8FAFC
  BorderColor #334155
}
skinparam node {
  BackgroundColor #FFFFFF
  BorderColor #1E293B
}
skinparam artifact {
  BackgroundColor #F1F5F9
  BorderColor #475569
}
skinparam component {
  BackgroundColor #EFF6FF
  BorderColor #2563EB
}

frame "deployment LeafGuard Plant Care & Disease Detection System" {

  node "User Device" <<device>> as user_dev {
    node "Web Browser" <<executionEnvironment>> as web_browser {
      artifact "react_spa_bundle\n(HTML / JS / CSS + Client EXIF Strip)" <<artifact>> as spa_bundle
    }
  }

  node "Application Host Server" <<device>> as app_server {
    node "Docker Engine" <<executionEnvironment>> as docker_engine {

      artifact "docker-compose.yml" <<deployment spec>> as compose_spec

      node "leafguard_backend (:8000)" <<executionEnvironment>> as backend_container {
        node "Python 3.11-slim + Uvicorn Runtime" <<executionEnvironment>> as py_runtime {
          artifact "backend/.env (optional)\n(OPENWEATHER_API_KEY, JWT_SECRET_KEY, CORS_ORIGINS)" <<deployment spec>> as env_spec
          artifact "main.py + app/*" <<artifact>> as main_py
          artifact "leafguard.db\n(SQLite Database — 17 Tables)" <<schema>> as sqlite_db
          artifact "media_store/\n(Private JPEG Files: plants/, cases/, swap/)" <<artifact>> as media_dir
          component "BackendAPI\n(FastAPI /api/* & Services)" <<component>> as backend_api
          component "ml_screening.py\n(NullScreeningStrategy / Pluggable ML)" <<component>> as disease_comp

          env_spec ..> main_py : <<configure>>
          main_py ..> sqlite_db : <<read/write>>
          main_py ..> media_dir : <<private write/purge>>
          main_py ..> backend_api : <<manifest>>
          main_py ..> disease_comp : <<manifest>>
        }
      }

      node "leafguard_frontend (:5173)" <<executionEnvironment>> as frontend_container {
        node "Node.js 20-alpine + Vite Server" <<executionEnvironment>> as vite_runtime {
          artifact "react_vite_app (/app)\n(httpApi / mockApi)" <<artifact>> as react_app
        }
      }

      compose_spec ..> backend_container : <<configure>>
      compose_spec ..> frontend_container : <<configure>>
    }
  }

  node "External Cloud Infrastructure" <<device>> as ext_cloud {
    node "OpenWeatherMap Service" <<executionEnvironment>> as owm_env {
      artifact "OpenWeatherMap API\n(/data/2.5/forecast)" <<artifact>> as owm_api
    }
  }

  user_dev "1..*" -- "1" app_server : <<protocol>> HTTP(S) / REST\n(:5173 SPA, :8000 /api/*)
  app_server -right- ext_cloud : <<protocol>> HTTPS / TLS 1.3\n(:443, 3s timeout)
}

@enduml
```

---

## Diagram 6 (Section 5.8.1): Technical Architecture Diagram (Layered View)

```plantuml
@startuml LeafGuard_Technical_Architecture
title LeafGuard — 4-Layer Technical Architecture Diagram (Aligned — Section 5.8.1)
top to bottom direction
skinparam componentStyle rectangle
skinparam shadowing false

package "Layer 1: Presentation Layer (leafguard_frontend — Port 5173)" #E8F5E9 {
  [WebFrontend (React 18 + Vite 5 + Tailwind CSS 4)] as ReactSPA
  [API Adapter (httpApi vs mockApi via VITE_USE_MOCK)] as UIAdapter
  [Role Views: Plant Owner / Provisioned Expert] as Dashboards
}

package "Layer 2: API, Auth & Validation Layer (leafguard_backend — Port 8000)" #E3F2FD {
  [BackendAPI (FastAPI /api/* + Swagger /docs)] as FastAPIRouter
  [JWT Auth, UserSession (jti), Lockout & RBAC (NFR-01)] as SecurityMW
  [Pydantic Schemas & Pillow EXIF/GPS Stripper (FR-07 / NFR-05)] as Validator
}

package "Layer 3: Application Logic & Screening Layer (Python 3.11)" #FFF8E1 {
  [AuthService\n(scrypt, Lockout, Sessions)] as AuthSvc
  [PlantService\n(Plants, CareEvents, Seeded Species)] as PlantSvc
  [WeatherService\n(1h Refresh, 3h Max Age, 24h Check)] as WeatherSvc
  [CaseService\n(Private Cases, Idempotency, 24h Purge)] as CaseSvc
  [MLScreening\n(D1–D6 Gate + NullScreeningStrategy)] as MLSvc
  [ExpertService\n(Aliased Queue & Multi-Round Review)] as ExpertSvc
  [SwapService\n(City-Only Non-Commercial Exchange)] as SwapSvc
  [OpenWeatherMapAdapter\n(IWeatherProvider, 3s Timeout)] as Adapters
}

package "Layer 4: Data & External Integration Layer" #F3E5F5 {
  database "SQLite Relational DB\n(leafguard.db — 17 ORM Tables)" as SQLiteDB
  folder "Private Media Store\n(MEDIA_STORE_DIR + MediaPurgeQueue)" as MediaStore
  cloud "OpenWeatherMap API\n(HTTPS :443)" as OWMCloud
}

ReactSPA --> UIAdapter
UIAdapter --> FastAPIRouter : "HTTP(S) /api/* REST & Multipart\n(Bearer JWT + Idempotency-Key)"
FastAPIRouter --> SecurityMW
SecurityMW --> Validator

Validator --> AuthSvc
Validator --> PlantSvc
Validator --> WeatherSvc
Validator --> CaseSvc
Validator --> ExpertSvc
Validator --> SwapSvc

CaseSvc --> MLSvc : "D1–D6 screening"

AuthSvc --> SQLiteDB
PlantSvc --> SQLiteDB : "Seeded species_metadata"
WeatherSvc --> SQLiteDB : "Shared city forecast cache"
CaseSvc --> SQLiteDB
CaseSvc --> MediaStore : "Private JPEG write / 24h purge"
PlantSvc --> MediaStore : "Private plant photo"
SwapSvc --> MediaStore : "Optional listing photo"
ExpertSvc --> SQLiteDB
SwapSvc --> SQLiteDB

WeatherSvc --> Adapters : "Cache miss / >1h / refresh=1"
Adapters --> OWMCloud : "HTTPS (:443, 3s timeout)"

@enduml
```

---

## Diagram 7 (Section 5.8.3): Entity-Relationship Diagram (SQLite Database Design)

```plantuml
@startuml LeafGuard_ERD
title LeafGuard — Entity-Relationship Diagram (SQLite ORM Schema — Section 5.8.3)
hide circle
skinparam linetype ortho
skinparam shadowing false

package "Identity & Session Management" {
  entity "users" as users {
    * id : INTEGER <<PK>>
    --
    * display_name : VARCHAR(60)
    * email : VARCHAR(255) <<UNIQUE>>
    * password_hash : VARCHAR(255)
    * role : VARCHAR(20)
    city_id : VARCHAR(50)
    * kvkk_consent : BOOLEAN
    * failed_login_count : INTEGER
    locked_until : DATETIME
    expertise_field : VARCHAR(120)
    license_number : VARCHAR(80)
    * created_at : DATETIME
  }

  entity "user_sessions" as sessions {
    * id : INTEGER <<PK>>
    --
    * user_id : INTEGER <<FK>>
    * jti : VARCHAR(64) <<UNIQUE>>
    * expires_at : DATETIME
    * revoked : BOOLEAN
    * created_at : DATETIME
  }

  entity "password_reset_tokens\n<<deferred UI>>" as resets {
    * id : INTEGER <<PK>>
    --
    * user_id : INTEGER <<FK>>
    * token_hash : VARCHAR(128) <<UNIQUE>>
    * expires_at : DATETIME
    * used : BOOLEAN
    * created_at : DATETIME
  }
}

package "Plants & Idempotent Care" {
  entity "species_metadata" as species {
    * species_id : VARCHAR(64) <<PK>>
    --
    external_api_id : VARCHAR(64) <<UNIQUE>>
    * common_name_tr : VARCHAR(120)
    * common_name_en : VARCHAR(120)
    scientific_name : VARCHAR(160)
    * default_watering_days : INTEGER
    sunlight_requirement : VARCHAR(120)
    * is_screening_supported : BOOLEAN
    * cached_at : DATETIME
    expires_at : DATETIME
  }

  entity "plants" as plants {
    * id : INTEGER <<PK>>
    --
    * owner_id : INTEGER <<FK>>
    * species_id : VARCHAR(64)
    * name : VARCHAR(40)
    * location : VARCHAR(20)
    * is_archived : BOOLEAN
    * watering_interval_days : INTEGER
    * interval_source : VARCHAR(20)
    fertilize_every_days : INTEGER
    repot_every_months : INTEGER
    * note : VARCHAR(500)
    photo_path : VARCHAR(255)
    last_watered_at : DATETIME
    last_fertilized_at : DATETIME
    last_repotted_at : DATETIME
    * created_at : DATETIME
    * updated_at : DATETIME
  }

  entity "care_events" as care {
    * id : INTEGER <<PK>>
    --
    * plant_id : INTEGER <<FK>>
    * owner_id : INTEGER <<FK>>
    * event_type : VARCHAR(20)
    idempotency_key : VARCHAR(128) <<UQ(owner_id, key)>>
    * occurred_at : DATETIME
    notes : VARCHAR(500)
  }
}

package "Leaf Cases, Expert Review & Purge" {
  entity "disease_diagnoses" as diagnoses {
    * id : INTEGER <<PK>>
    --
    * plant_id : INTEGER <<FK>>
    * owner_id : INTEGER <<FK>>
    submission_key : VARCHAR(128) <<UQ(owner_id, key)>>
    * image_path : VARCHAR(255)
    * photo_count : INTEGER
    * last_photo_at : DATETIME
    * outcome_rule : VARCHAR(10)
    * outcome_code : VARCHAR(32)
    model_version : VARCHAR(64)
    predicted_label : VARCHAR(120)
    * is_shared_with_expert : BOOLEAN
    * review_status : VARCHAR(32)
    * is_deleted : BOOLEAN
    * created_at : DATETIME
  }

  entity "expert_reviews" as reviews {
    * id : INTEGER <<PK>>
    --
    * diagnosis_id : INTEGER <<FK>>
    * expert_id : INTEGER <<FK>>
    * decision : VARCHAR(32)
    * observation_text : TEXT
    * reviewed_at : DATETIME
  }

  entity "review_history_events" as rhist {
    * id : INTEGER <<PK>>
    --
    * diagnosis_id : INTEGER <<FK>>
    * event_type : VARCHAR(32)
    actor_name : VARCHAR(80)
    note : TEXT
    text : TEXT
    * created_at : DATETIME
  }

  entity "media_purge_queue" as purge {
    * id : INTEGER <<PK>>
    --
    * file_path : VARCHAR(255)
    * purge_at : DATETIME
    * purged : BOOLEAN
  }
}

package "Weather Advisories (Cache-First)" {
  entity "weather_forecast_cache" as wcache {
    * id : INTEGER <<PK>>
    --
    * city_id : VARCHAR(50) <<UNIQUE>>
    * location_lat : FLOAT
    * location_lon : FLOAT
    * samples_json : TEXT
    * source_name : VARCHAR(64)
    * fetched_at : DATETIME
    * expires_at : DATETIME
  }

  entity "weather_alerts" as alerts {
    * id : INTEGER <<PK>>
    --
    * user_id : INTEGER <<FK>>
    cache_id : INTEGER <<FK, NULLABLE>>
    * city_id : VARCHAR(50)
    * alert_type : VARCHAR(16)
    * forecast_temp_c : FLOAT
    * threshold_c : FLOAT
    * forecast_time : DATETIME
    * triggered_at : DATETIME
  }
}

package "Seedling Swap (Preview + Deferred Moderation)" {
  entity "seedling_swap_listings" as listings {
    * id : INTEGER <<PK>>
    --
    * owner_id : INTEGER <<FK>>
    * title : VARCHAR(60)
    * kind : VARCHAR(20)
    * species_text : VARCHAR(120)
    * quantity : INTEGER
    * description : VARCHAR(500)
    * city_id : VARCHAR(50)
    photo_path : VARCHAR(255)
    * status : VARCHAR(20)
    accepted_request_id : INTEGER
    * created_at : DATETIME
  }

  entity "swap_requests" as sreqs {
    * id : INTEGER <<PK>>
    --
    * listing_id : INTEGER <<FK>>
    * requester_id : INTEGER <<FK>>
    * status : VARCHAR(20)
    * created_at : DATETIME
  }

  entity "swap_messages\n<<deferred UI>>" as smsg {
    * id : INTEGER <<PK>>
    --
    * request_id : INTEGER <<FK>>
    * sender_id : INTEGER <<FK>>
    * text : VARCHAR(500)
    * created_at : DATETIME
  }

  entity "reports\n<<deferred UI>>" as reports {
    * id : INTEGER <<PK>>
    --
    * reporter_id : INTEGER <<FK>>
    * target_type : VARCHAR(32)
    * target_id : VARCHAR(64)
    * reason : VARCHAR(500)
    * created_at : DATETIME
  }

  entity "user_blocks\n<<deferred UI>>" as blocks {
    * id : INTEGER <<PK>>
    --
    * blocker_id : INTEGER <<FK>>
    * blocked_user_id : INTEGER <<FK>>
    * created_at : DATETIME
  }
}

users ||--o{ sessions : "holds"
users ||--o{ resets : "requests"
users ||--o{ plants : "owns"
species ..o{ plants : "references species_id"
plants ||--o{ care : "logs"
users ||--o{ care : "records"
plants ||--o{ diagnoses : "tracks cases"
users ||--o{ diagnoses : "owns"
diagnoses ||--o{ reviews : "1:N reviews"
users ||--o{ reviews : "authors"
diagnoses ||--o{ rhist : "timeline"
diagnoses ..> purge : "queues old/deleted files"
users ||--o{ alerts : "receives"
wcache |o--o{ alerts : "serves"
users ||--o{ listings : "publishes"
listings ||--o{ sreqs : "receives"
users ||--o{ sreqs : "submits"
sreqs ||--o{ smsg : "messages"
users ||--o{ smsg : "sends"
users ||--o{ reports : "submits"
users ||--o{ blocks : "blocks / blocked"

@enduml
```
