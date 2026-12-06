# LeafGuard — Backend Handover Document

> **Amaç:** Bu doküman, SWE307 Group 14 **LeafGuard** projesinin `/backend` geliştirme sürecinde farklı oturumlarda veya araçlarda bağlam kaybı olmadan devam edebilmek için tek doğruluk kaynağıdır. Yalnızca mevcut repo durumu, doğrulanmış dokümanlar ve onaylanmış kararlar yer alır.

---

## 1. Project Overview

**LeafGuard**, ev ve balkon bitkisi sahipleri için geliştirilen modüler bir bitki bakım, hava durumu uyarı, yaprak hastalığı ön tarama, uzman incelemesi ve ticari olmayan fide/tohum takası platformudur (`docs/requirements.md`, `README.md`).

- **Backend Sorumluluğu (4. Rol — Backend Developer):**
  - FastAPI tabanlı REST API, kimlik doğrulama ve rol bazlı yetkilendirme (RBAC).
  - SQLite + SQLAlchemy kalıcı veri katmanı.
  - Bitki envanteri, bakım/sulama takvimi (`Europe/Istanbul`) ve idempotent bakım kayıtları.
  - Dış API entegrasyonları (hava durumu uyarıları ve bitki türü verisi) ile önbellekleme.
  - EXIF/GPS temizlenmiş özel yaprak fotoğrafı depolama, 24 saatlik imha kuyruğu ve ML tarama entegrasyonu (D1–D6 karar tablosu).
  - Uzman inceleme kuyruğu ve fide/tohum takası iş mantığı.
- **Diğer Modüllerle İlişkisi:**
  - **Frontend (`origin/feat/frontend`):** React 18 + Vite 5 + Tailwind CSS 4 istemcisi `VITE_USE_MOCK=false` modunda `frontend/src/api/http.js` üzerinden `http://localhost:8000/api` adresine istek atar.
  - **AI Modülü (3. Rol — System Architect & AI Engineer):** `LeafGuard_Deployment_Diagram.puml` uyarınca aynı `leafguard_backend` konteyneri içinde Python modülü (`DiseaseDetection` / `ml_model.pkl`) olarak çağrılacaktır (henüz repoda kodu yoktur).

---

## 2. Technology Stack

### Onaylanmış Teknolojiler (Mevcut Repo)
- **Dil ve Çalışma Zamanı:** Python 3.11 (`backend/Dockerfile`: `python:3.11-slim`).
- **Web Framework:** FastAPI `0.115.0`, Uvicorn `0.30.6`, Pydantic `2.9.2`, `python-multipart==0.0.12`.
- **Veritabanı ve ORM:** SQLite (`DATABASE_URL=sqlite:///./leafguard.db`), SQLAlchemy `2.0.35`.
- **HTTP İstemci ve Test:** `requests==2.32.3`, `pytest==8.3.3`, `httpx==0.27.2`.
- **Konteynerizasyon:** Docker + `docker-compose.yml` (`leafguard_backend` `:8000`, `leafguard_frontend` `:5173`).

### Onaylanmış Mimari Kararlar
- **API Ön Eki:** `/api/...` (frontend `http.js` ve `docs/frontend/api-contract.md` ile uyumlu).
- **Kimlik ve Oturum:** Bearer JWT + veritabanında oturum takibi (`user_sessions` / `jti` ile `logout` ve şifre değişiminde diğer oturumları iptal desteği).
- **Tasarım Desenleri (`LeafGuard_Class_Diagram.puml`):** `Repository` (`IDataRepository` → `SQLiteRepository`), `Adapter` (`IWeatherProvider`, `IPlantMetadataProvider`), `Strategy` (`IDiseaseClassificationStrategy`).

### Henüz Kesinleşmemiş Teknolojik Tercihler
- `[Karar verildi]` **Şifre Hashleme:** Python standart kütüphanesindeki `hashlib.scrypt` kullanıldı (rastgele 16 baytlık tuz, ek bağımlılık yok).
- `[Karar verildi]` **Görsel İşleme / EXIF Temizleme:** `Pillow` (`PIL`) ile sunucuda JPEG/PNG doğrulama ve yeniden kodlama; `requirements.txt` içinde mevcut.
- `[Karar verildi]` **ML Bağımlılıkları:** Model teslim edilmedi. `requirements.txt` OpenCV / Scikit-Learn / PyTorch içermez; `docs/architecture.md` de bunları artık öngörmez. Yerine `backend/app/integrations/ml_screening.py` içindeki yer tutucu (`NullScreeningStrategy`) her zaman `D4` (tarama kullanılamıyor) döner.

---

## 3. Backend Architecture

### Mevcut Durum vs. Hedef Klasör Yapısı
Mevcut `backend/` dizininde yalnızca `Dockerfile`, `requirements.txt`, `.gitkeep` ve 24 satırlık `main.py` (`/` ve `/health`) vardır. Geliştirme aşamasında `uvicorn main:app` giriş noktası korunarak aşağıdaki modüler yapı `[Onaylandı]` uygulanacaktır:

```text
backend/
├── main.py                    # FastAPI app, CORS, lifespan (DB init), router kayıtları, /, /health
├── requirements.txt
├── Dockerfile
├── BACKEND_HANDOVER.md
├── app/
│   ├── core/                  # config.py (.env), database.py, security.py, exceptions.py
│   ├── models/                # SQLAlchemy 2.0 ORM modelleri
│   ├── schemas/               # Pydantic v2 Request/Response şemaları
│   ├── repositories/          # SQLiteRepository / veri erişim katmanı
│   ├── services/              # İş kuralları (auth, plant_care, weather, photo_case, expert, swap)
│   ├── integrations/          # weather_provider, plant_provider, ml_screening, image_sanitizer
│   ├── api/                   # FastAPI router'ları (/api/auth, /plants, /weather, /cases, /expert, /swap)
│   └── seed.py                # Demo hesapları (2 owner + 1 provisioned expert) ve başlangıç türleri
├── media_store/               # Özel (public URL'siz) EXIF temizlenmiş fotoğraflar (.gitignore içinde)
└── tests/                     # pytest + httpx testleri
```

### Katman Sorumlulukları ve İletişim
- **`api/`:** HTTP routing, `Authorization: Bearer` doğrulama, RBAC bağımlılıkları, `Idempotency-Key` başlığı okuma.
- **`services/`:** Tüm iş kuralları (NFR-01 sahiplik kontrolü, `Europe/Istanbul` tarih hesabı, D1–D6 karar ağacı, hava eşikleri, takas metin kuralları).
- **`repositories/` & `models/`:** SQLAlchemy 2.0 CRUD ve `PRAGMA foreign_keys=ON` bütünlüğü.
- **`integrations/`:** Dış API adaptörleri (3 sn timeout) ve ML strateji arayüzü; frontend ile JSON/Multipart üzerinden haberleşir, dış API anahtarları yalnızca sunucu `.env` dosyasında tutulur (NFR-02).

---

## 4. Database Design

Veritabanı motoru **SQLite** olarak korunmuştur. Temel şema `LeafGuard_ERD.puml` tabanlıdır ve `origin/feat/frontend` (`docs/frontend/api-contract.md`) gereksinimlerini karşılayacak eklemeler onaylanmıştır:

### Temel Tablolar ve İlişkiler
1. **`users`**: `user_id` (PK, `INTEGER`), `display_name` (`TEXT`), `email` (`TEXT`, `UNIQUE`), `password_hash` (`TEXT`), `role` (`TEXT`: `owner` | `expert`), `city_id` (`TEXT`, nullable), `kvkk_consent` (`BOOLEAN`), `failed_login_count` (`INTEGER`), `locked_until` (`DATETIME`, nullable), `expertise_field`, `license_number`, `created_at` (`DATETIME`).
2. **`user_sessions`** *(onaylanan ek)*: `session_id` (PK), `user_id` (FK → `users`), `jti` (`TEXT`, `UNIQUE`), `expires_at` (`DATETIME`), `revoked` (`BOOLEAN`).
3. **`password_reset_tokens`** *(onaylanan ek)*: `token_id` (PK), `user_id` (FK → `users`), `token_hash` (`TEXT`, `UNIQUE`), `expires_at` (`DATETIME`), `used` (`BOOLEAN`).
4. **`species_metadata`**: `species_id` (`TEXT` slug PK veya `INTEGER` + `slug` `[Açık Karar]`), `external_api_id` (`TEXT`, `UNIQUE`, nullable), `common_name`, `scientific_name`, `default_watering_days` (`INTEGER`), `sunlight_requirement`, `is_screening_supported` (`BOOLEAN`), `cached_at`, `expires_at`.
5. **`plants`**: `plant_id` (PK), `owner_id` (FK → `users`), `species_id` (`TEXT`, nullable / `"unknown"`), `name` (`TEXT`), `location` (`TEXT`: `indoor` | `outdoor`), `is_archived` (`BOOLEAN`), `watering_interval_days` (`INTEGER`), `interval_source` (`TEXT`: `manual` | `suggested`), `fertilize_every_days` (`INTEGER`, nullable), `repot_every_months` (`INTEGER`, nullable), `note` (`TEXT`), `photo_path` (`TEXT`, nullable), `last_watered_at`, `last_fertilized_at`, `last_repotted_at`, `created_at`, `updated_at`.
6. **`care_events`** *(ERD'deki `watering_logs` genişletilmiş)*: `event_id` (PK), `plant_id` (FK → `plants`), `owner_id` (FK → `users`), `event_type` (`water` | `fertilize` | `repot`), `idempotency_key` (`TEXT`), `occurred_at` (`DATETIME`), `notes` (`TEXT`). Kısıt: `UNIQUE(owner_id, idempotency_key)`.
7. **`disease_diagnoses`**: `diagnosis_id` (PK), `plant_id` (FK → `plants`), `owner_id` (FK → `users`), `submission_key` (`TEXT`), `image_path` (`TEXT`), `photo_count` (`INTEGER`), `last_photo_at` (`DATETIME`), `outcome_rule` (`D1`..`D6`), `outcome_code`, `model_version`, `predicted_label`, `is_shared_with_expert` (`BOOLEAN`), `review_status` (`not_requested` | `requested` | `reviewed` | `another_photo_requested`), `is_deleted` (`BOOLEAN`), `created_at`. Kısıt: `UNIQUE(owner_id, submission_key)`.
8. **`expert_reviews`**: `review_id` (PK), `diagnosis_id` (FK → `disease_diagnoses`, *ERD'deki `UNIQUE` kısıtı `another_photo` sonrası yeni tur için kaldırılmıştır — onaylı karar*), `expert_id` (FK → `users`), `decision` (`response` | `another_photo`), `observation_text` (`TEXT`), `reviewed_at` (`DATETIME`). Ayrıca `review_history` olayları (`requested`, `response`, `another_photo`, `photo_replaced`) ayrı tabloda veya JSON olarak tutulur.
9. **`media_purge_queue`** *(onaylanan ek)*: `purge_id` (PK), `file_path` (`TEXT`), `purge_at` (`DATETIME`), `purged` (`BOOLEAN`).
10. **`weather_forecast_cache`**: `cache_id` (PK), `city_id` (`TEXT`, `UNIQUE`), `location_lat`, `location_lon`, `samples_json` (`TEXT`), `source_name`, `fetched_at` (`DATETIME`), `expires_at` (`DATETIME`).
11. **`weather_alerts`**: `alert_id` (PK), `user_id` (FK → `users`), `cache_id` (FK → `weather_forecast_cache`, nullable), `city_id`, `alert_type` (`frost` | `heat`), `forecast_temp_c`, `threshold_c`, `forecast_time`, `triggered_at`.
12. **`seedling_swap_listings`**: `listing_id` (PK), `owner_id` (FK → `users`), `title`, `kind` (`seedling` | `seed` | `cutting`), `species_text`, `quantity` (`INTEGER`), `description`, `city_id`, `photo_path`, `status` (`open` | `closed`), `accepted_request_id` (nullable), `created_at`.
13. **`swap_requests`** *(ERD'deki `swap_offers`)*: `request_id` (PK), `listing_id` (FK → `seedling_swap_listings`), `requester_id` (FK → `users`), `status` (`pending` | `accepted` | `declined` | `withdrawn`), `created_at`.
14. **`swap_messages`**, **`reports`**, **`user_blocks`** *(frontend kontratı için onaylanan ek tablolar)*.

---

## 5. API Design

Frontend sözleşmesi (`origin/feat/frontend:docs/frontend/api-contract.md`) esas alınmıştır.
- **Base URL:** `http://localhost:8000/api` (`/` ve `/health` kök dizinde korunur).
- **Auth:** `Authorization: Bearer <token>` (register, login ve password-reset hariç).
- **Hata Formatı:** `{"code": "<error_code>", "fields": {"<field>": "<i18n_key>"}}` (FastAPI `detail` sarmalaması da frontend tarafından kabul edilir).

| Modül | Endpointler | Auth / Rol | Önemli Notlar |
|---|---|---|---|
| **Sistem** | `GET /`, `GET /health` | Açık | Mevcut durum korunur |
| **Auth** | `POST /api/auth/register`, `/login`, `/logout`, `GET/PATCH/DELETE /api/auth/me`, `POST /api/auth/password/change`, `/password-reset/request`, `/password-reset/confirm` | Karma / Bearer | Kayıt her zaman `owner`. 5 yanlış girişte `429 too_many_attempts` + `Retry-After` |
| **Bitki & Bakım** | `GET/POST /api/plants`, `GET/PATCH /api/plants/{id}`, `POST /api/plants/{id}/archive`, `/restore`, `GET/POST/PUT/DELETE /api/plants/{id}/photo`, `GET/POST /api/plants/{id}/care-events`, `GET /api/species` `[Öneri]` | `owner` | Başkasının bitkisi `404`. `care-events` için `Idempotency-Key` zorunlu; arşivli bitkide `409 plant_archived` |
| **Hava Durumu** | `GET /api/weather/advisories?refresh=1` | `owner` | `state`: `ok \| no_city \| no_outdoor \| unavailable`. 3s timeout |
| **Fotoğraf Vakaları** | `GET/POST /api/cases`, `GET/DELETE /api/cases/{id}`, `GET /api/cases/{id}/photo`, `POST /api/cases/{id}/photos`, `POST /api/cases/{id}/review-request` | `owner` | `POST /cases` ve `/photos` için `Idempotency-Key`; geçersiz dosyada `422 invalid_file` (vaka açılmaz) |
| **Uzman** | `GET /api/expert/queue`, `GET /api/expert/cases/{id}`, `GET /api/expert/cases/{id}/photo`, `POST /api/expert/cases/{id}/response` | `expert` | Paylaşılmamış/silinmiş vakada `403 not_shared`; ikinci yanıtta `409 review_closed` |
| **Fide Takası** | `GET/POST /api/swap/listings`, `GET /mine`, `/{id}`, `/{id}/photo`, `POST /{id}/close`, `/{id}/requests`, `POST /api/swap/requests/{id}/accept`, `/withdraw`, `GET /mine`, `GET/POST .../messages`, `POST /api/reports`, `GET/POST/DELETE /api/blocks` | `owner` | Fiyat/telefon/adres metni `422`. Teklif kabulü ilanı kapatır |

---

## 6. Business Rules

- **Auth & RBAC (FR-01, NFR-01, NFR-02):** Şifre 15–128 karakter (kompozisyon kuralı yok), `kvkkAck=true` zorunlu. Tek tip login hatası (`401 invalid_credentials`), 5 denemede 30 sn kilit (`429`). Uzman hesabı yalnızca seed/provisioning ile açılır.
- **Bitki & Sulama (FR-02, FR-03, FR-04):** Sulama aralığı 1–365 tam gün. Manuel girilen değer tür önerisiyle ezilmez. Sonraki tarih `Europe/Istanbul` yerel günüyle `(son bakım veya oluşturulma) + aralık` olarak hesaplanır. Arşivlenen bitki takvim/uyarılardan düşer, vaka geçmişi korunur.
- **Hava Uyarıları (FR-05, FR-06, NFR-03):** Yalnızca şehir seçiliyse ve en az 1 aktif `outdoor` bitki varsa sorgulanır. Don `<= 0 °C`, sıcak `>= 35 °C` (24 saatlik pencerede tür başına en fazla 1 uyarı). Sağlayıcı timeout'u 3 sn; önbellek en fazla 3 saat eskiyse ve sonraki 24 saati kapsıyorsa kullanılır, aksi halde `unavailable` ve boş uyarı listesi döner (onaylı frontend kontratı).
- **Fotoğraf & AI Tarama (FR-07, FR-08, FR-09, NFR-05, NFR-07):** JPEG/PNG magic-byte + `<= 5 MiB` + decode kontrolü; her kabulde sunucuda EXIF/GPS temizlenerek yeniden kodlanır. Karar sırası `D1 → D2 → D3 → D4 → D5 → D6`. Doğrulanmış model yoksa `D4 unavailable` döner. Vaka silinince erişim anında kesilir ve dosya 24 saat içinde imha edilir.
- **Uzman İncelemesi (FR-10, FR-11):** Açık rıza (`consent: true`) olmadan vaka kuyruğa düşmez. Vaka başına tek açık talep. Kuyrukta sahip adı yerine `ownerAlias` gösterilir. Uzman yanıtı (`10–2000` karakter) bir kez kaydedilir ve model sonucundan ayrı gösterilir.
- **Fide Takası (FR-12):** Ödeme/fiyat/IBAN, telefon numarası ve açık adres yasaktır. Kendi ilanına teklif atılamaz; engellenmiş kullanıcılar filtrelenir. Bir teklif kabul edildiğinde ilan kapanır ve diğer bekleyen teklifler `declined` olur.

---

## 7. Implementation Status

| Modül / Bileşen | Durum | Açıklama |
|---|---|---|
| FastAPI İskeleti (`/`, `/health`, CORS) & Docker | `[Tamamlandı]` | `backend/main.py`, `backend/Dockerfile`, `docker-compose.yml` mevcut |
| Database & Core Yapılandırma | `[Tamamlandı]` | `app/core/*`, `app/models/*` (17 tablo), `app/seed.py` ve `tests/test_health_and_db.py` (5/5 pytest geçti) |
| Authentication & Authorization | `[Tamamlandı]` | `/api/auth/*` (9 endpoint), JWT+DB oturum iptali, 5 deneme kilidi, RBAC (`require_owner`/`require_expert`), `tests/test_auth.py` (6/6 geçti) |
| Plant & Watering Management | `[Tamamlandı]` | `/api/plants/*`, `/api/species`, `Europe/Istanbul` sulama hesabı, `Idempotency-Key`, EXIF temizleyen fotoğraf yönetimi, `tests/test_plants_and_care.py` (3/3 geçti) |
| Weather Alert Service | `[Tamamlandı]` | `/api/weather/advisories`, `OpenWeatherMapAdapter` (3s timeout), şehir önbelleği (3 saat tazelik), don/sıcak eşikleri, `tests/test_weather.py` (3/3 geçti) |
| Photo Cases & AI Screening Integration | `[Tamamlandı]` | `/api/cases/*`, EXIF temizleme, `NullScreeningStrategy` (D1–D6), `Idempotency-Key`, 24s imha kuyruğu, `tests/test_cases.py` (2/2 geçti) |
| Expert Review Workflow | `[Tamamlandı]` | `/api/expert/*`, anonim kuyruk (`ownerAlias`), paylaşım/rıza kontrolü (`403 not_shared`), tek seferlik yanıt (`409 review_closed`), `tests/test_expert.py` (2/2 geçti) |
| Seedling / Seed Exchange | `[Tamamlandı]` | `/api/swap/*`, `/api/reports`, `/api/blocks`, fiyat/tel/adres filtresi, kabulde otomatik kapanma, `tests/test_swap.py` (3/3 geçti) |
| AI / ML Model Modülü (3. Kişi) | `[Açık Karar]` | Repoda henüz ML kodu/modeli yok; `NullScreeningStrategy` (`D4`) ile başlanacak |

---

## 8. Integration Points

- **Frontend (`origin/feat/frontend`):**
  - `frontend/src/api/http.js` tüm uçları, multipart form alanlarını (`plant_id`, `image`), `Idempotency-Key` başlığını ve `ApiError` kodlarını (`docs/frontend/api-contract.md`) beklemektedir.
  - Sabit 15 şehir (`frontend/src/lib/cities.js`) ve 12 başlangıç türü (`frontend/src/lib/species.js`) frontend ile birebir eşleşmelidir.
- **AI Modülü (3. Rol):**
  - `app/integrations/ml_screening.py` içinde `IDiseaseClassificationStrategy` arayüzü tanımlanacak; 3. üyenin modeli teslim edilene kadar `NullScreeningStrategy` varsayılan olarak `D4 (unavailable)` dönecektir.
- **Harici API'ler:**
  - **Hava Durumu:** `IWeatherProvider` adaptörü (dokümanlardaki OpenWeatherMap öncelikli, Open-Meteo'ya uyarlanabilir yapı).
  - **Bitki Tür Verisi:** `IPlantMetadataProvider` adaptörü (Perenual / Trefle opsiyonel + yerel 12 tür seed'i).

---

## 9. Known Issues & Open Decisions

1. **`[Kapsam dışı]` AI Modülü:** Model (`DiseaseDetection` / `ml_model.pkl`) teslim edilmedi ve repoda yoktur; bu özellik kapsamda isteğe bağlıydı. Sunucu yer tutucu ile `D4` (tarama kullanılamıyor) döner. Model sonradan eklenirse `ml_screening.py` içindeki strateji değiştirilir; skorun olasılık olarak gösterilmemesi kuralı (`api-contract.md`, NFR-07) geçerlidir.
2. **`[Açık Karar]` Hava Sağlayıcısı Seçimi (OpenWeatherMap vs Open-Meteo):** Tüm teknik dokümanlar (`README.md`, `requirements.md`, `architecture.md`, `LeafGuard_Seq_Weather_Alerts.puml`, `api-contract.md`) OpenWeatherMap belirtirken, başlangıç proje özetinde Open-Meteo geçmiştir. Adapter arayüzü (`IWeatherProvider`) ile esneklik korunacaktır; canlı anahtar seçimi ekipten beklenmektedir.
3. **`[Açık Karar]` Şifre Sıfırlama İletimi:** `POST /api/auth/password-reset/request` için projede SMTP sunucusu tanımlı değildir; geliştirme/demo ortamında sıfırlama token'ının sunucu loguna yazdırılması veya opsiyonel SMTP yapılandırması gerekir.
4. **Doküman Çelişkisi (Çözüldü — Frontend Sözleşmesi Esas Alındı):** `LeafGuard_Seq_Weather_Alerts.puml` bayat önbelleği `stale: true` ile dönerken, frontend kontratı (`api-contract.md`) 3 saatten eski veride `unavailable` ve boş uyarı listesi zorunlu kılar; backend frontend kontratına uyacaktır.
5. **Repo Dalı Durumu:** `origin/feat/frontend` dalı henüz `main` dalına merge edilmemiştir (backend çalışmaları `/backend` ile sınırlı kalacak, `main` üzerindeki diğer dosyalara dokunulmayacaktır).

---

## 10. Development Roadmap

- **Tamamlanan:** Analiz, mimari inceleme, [BACKEND_HANDOVER.md](BACKEND_HANDOVER.md) ve **Aşama 1–7** tüm backend modülleri (`24/24` pytest geçti):
  - **Aşama 1:** Core + 17 SQLAlchemy tablosu + idempotent seed.
  - **Aşama 2:** Auth & Authorization (`/api/auth/*`).
  - **Aşama 3:** Plant & Watering Management (`/api/plants/*`, `/api/species`).
  - **Aşama 4:** Weather Alert Service (`/api/weather/advisories`).
  - **Aşama 5:** Photo Cases & ML Screening (`/api/cases/*`, `NullScreeningStrategy` D1–D6).
  - **Aşama 6:** Expert Review Workflow (`/api/expert/*`).
  - **Aşama 7:** Seedling / Seed Exchange (`/api/swap/*`, `/api/reports`, `/api/blocks`).
- **Kalan / Ekipten Beklenen Adımlar:**
  1. 3. ekip üyesinin `ml_model.pkl` / `DiseaseDetection` modülünü `app/integrations/ml_screening.py` (`IDiseaseClassificationStrategy`) üzerinden bağlamak.
  2. `origin/feat/frontend` dalı `main` ile birleştirildiğinde `VITE_USE_MOCK=false` ile uçtan uca entegrasyon testi yapmak.
  3. **Aşama 3:** `plants` & `care-events` (CRUD, sahiplik, arşiv, `Europe/Istanbul` hesapları, `Idempotency-Key`, bitki fotoğrafı EXIF temizliği, tür adaptörü) + pytest.
  4. **Aşama 4:** `weather` (`IWeatherProvider`, 3s timeout, şehir önbelleği, don/sıcak kuralları) + pytest.
  5. **Aşama 5:** `cases` & `ml_screening` (D1 dosya doğrulama, EXIF temizleme, özel depolama, D1–D6 karar tablosu, `Idempotency-Key`, 24s imha kuyruğu) + pytest.
  6. **Aşama 6:** `expert` (anonim kuyruk, paylaşım/rıza kontrolü, tek seferlik yanıt) + pytest.
  7. **Aşama 7:** `swap` (ilan/talep/mesajlaşma, fiyat/tel/adres filtresi, kabulde kapanma, rapor/engelleme) + pytest.

---

## 11. Development Rules

1. Yalnızca `/backend` klasörü altında çalış; diğer ekip üyelerinin klasör ve dosyalarını (`/frontend`, `/docs`, kök `docker-compose.yml`, `README.md`) kesinlikle değiştirme.
2. Onaylanmamış mimari kararları uygulama; `[Açık Karar]` maddelerinde kullanıcı/ekip onayı bekle.
3. Dokümanlarda olmayan gereksinim uydurma.
4. Önemli mimari değişiklikler ve yeni modül adımları öncesinde onay al.
5. Kod değişikliklerini aşamalı yap; her aşamadan sonra ilgili `pytest` testlerini çalıştırarak doğrula.
