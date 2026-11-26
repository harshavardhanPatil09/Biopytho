# BioPhyto Analytics Platform

A full-stack **phytotoxicity testing, bioassay batch management, and analytical reporting** platform built with **FastAPI**, **Async SQLAlchemy**, **React (Vite + Tailwind CSS v4)**, and **Recharts**. Designed around **Zucconi Germination Index (GI)** methodology with strict same-day control matching, validated Excel trial ingestion, chemical parameter screening, time-series trend projections, and downloadable PDF analytical test reports.

---

## Table of Contents

- [Visual Overview (UI Screenshots)](#visual-overview-ui-screenshots)
- [System Architecture & Overall Working](#system-architecture--overall-working)
- [Workflow & Sequence Diagrams](#workflow--sequence-diagrams)
- [Database Schema (ER Diagram)](#database-schema-er-diagram)
- [All Operations & API Reference](#all-operations--api-reference)
- [Scientific Engine & Mathematics](#scientific-engine--mathematics)
- [Project Structure](#project-structure)
- [Local Setup, Docker & Deployment](#local-setup-docker--deployment)
- [Testing & Verification](#testing--verification)

---

## Visual Overview (UI Screenshots)


### 1. Authentication & Specimen Entry (`/` — Login & Registration)
![BioPhyto Login Screen](docs/screenshots/login.png)

### 2. Overview Dashboard (`/dashboard`)
![BioPhyto Dashboard Overview](docs/screenshots/dashboard.png)

### 3. Dose-Response, Root Growth & Recent Reports (`/dashboard` — Analytics)
![BioPhyto Dashboard Analytics](docs/screenshots/dashboard-analytics.png)

### 4. Bioassay Batches (`/batches`)
![BioPhyto Batches Listing](docs/screenshots/batches.png)

### 5. Batch Detail — Trial Observations (`/batches/:id` — Trials Tab)
![BioPhyto Batch Trials](docs/screenshots/batch-detail-trials.png)

### 6. Batch Detail — GI Analysis & Threshold Scale (`/batches/:id` — Analysis Tab)
![BioPhyto Batch GI Analysis](docs/screenshots/batch-detail-analysis.png)

### 7. Analytical Reports & PDF Export (`/reports`)
![BioPhyto Reports Table](docs/screenshots/reports.png)

---

## System Architecture & Overall Working

BioPhyto separates presentation, API orchestration, scientific computation, and persistence into clean layers:

```mermaid
flowchart LR
    subgraph Client["Frontend (React + Vite + Tailwind v4)"]
        UI["Pages: Login, Dashboard, Batches, Detail, Reports"]
        AuthCtx["AuthContext (JWT + 401 Expiry Handling)"]
        Axios["Axios API Client (VITE_API_URL)"]
        UI --> AuthCtx --> Axios
    end

    subgraph API["Backend (FastAPI v2.6.0)"]
        AuthR["/api/auth (JWT, PBKDF2-SHA256, RBAC)"]
        BatchR["/api/batches (CRUD, Trials, Excel, Chemical)"]
        AnalysisR["/api/analysis (GI, Compliance, Forecast, PDF)"]
    end

    subgraph Engine["Scientific & Document Services"]
        Phyto["phytotoxicity.py (Day-Matched RSG/RRG/GI, R²)"]
        Excel["excel_parser.py (MIME/Ext, Bounds, Validation)"]
        Pred["predictions.py (Linear Trend & 95% PI)"]
        Comp["compliance.py (Chemical Screening)"]
        Cert["certificate.py (ReportLab PDF Generator)"]
    end

    subgraph DB["Persistence (SQLAlchemy Async)"]
        SQLite["SQLite (biophyto.db) / PostgreSQL"]
    end

    Axios -->|HTTPS + Bearer JWT| AuthR & BatchR & AnalysisR
    BatchR --> Excel
    AnalysisR --> Phyto & Pred & Comp & Cert
    AuthR & BatchR & AnalysisR --> SQLite
```

### How It Works End-to-End

1. **Authentication & Session Security**: Users register (`RESEARCHER` role by default) or sign in via `/api/auth/login`. Passwords are hashed with PBKDF2-SHA256, and FastAPI issues a signed HS256 JWT (`SECRET_KEY` from environment). Every private endpoint enforces ownership checks (`batch.user_id == current_user.id`) unless the user has `ADMIN` role. Expired or `401` tokens automatically clear local session state and redirect to `/`.
2. **Batch & Trial Ingestion**: Researchers create a bioassay batch (`batch_code`, `plant_species`, `start_date`, `notes`) and record observations either **manually** via the UI form or **in bulk** via `.xlsx`/`.xls` Excel upload.
3. **Excel Validation**: `excel_parser.py` validates file extension, MIME type, file size (`<= 5 MB`), required columns (`day_number`, `treatment_ratio`, `germ_count`, `root_length`, `shoot_height`), numeric types, and rejects negative measurements before committing atomically to SQLite/PostgreSQL.
4. **Day-Matched Scientific Analysis**: Running **Calculate GI** groups trials by `day_number` and matches each treatment against the **same-day control** (`control`, `ctrl`, `c`, `0`, `0%`). It computes `RSG%`, `RRG%`, `GI%`, `Inhibition%`, and dose-response `R²`, persists a `FinalReport` record, and updates `batch.status` (`SAFE`, `MARGINAL`, or `TOXIC`).
5. **Chemical Screening & Projections**: Optional chemical parameters (`pH`, `EC`, `C:N ratio`, `chromium_mg_kg`, `E. coli`, `Salmonella`) are screened against reference thresholds. The Projections tab provides future GI projections, treatment comparisons, and 14-day growth/inhibition trend forecasts with 95% prediction intervals.
6. **Analytical PDF Report**: `/api/analysis/{batch_id}/certificate` compiles batch metadata, raw trials, day-matched breakdown, chemical screening, methodology notes, and disclaimers into a downloadable **BioPhyto Analytical Test Report** PDF.

---

## Workflow & Sequence Diagrams

### End-to-End Bioassay Lifecycle

```mermaid
flowchart TD
    A["Sign in / Register (/api/auth)"] --> B["Create Batch (/batches/create)"]
    B --> C{"Ingest Trial Data"}
    C -->|Manual Entry| D["Add Trial Observations (Day, Treatment, Replicate)"]
    C -->|Excel Upload| E["Validate .xlsx/.xls (Size, Columns, Non-Negative)"]
    D & E --> F["Optional: Add Chemical Analysis (pH, EC, C:N, Cr, Pathogens)"]
    F --> G["Run Calculate GI (/api/analysis/:id/calculate-gi)"]
    G --> H{"Same-Day Control Present?"}
    H -->|No| I["400 Error: MISSING_SAME_DAY_CONTROL"]
    H -->|Yes| J["Compute RSG%, RRG%, GI%, Inhibition%, R²"]
    J --> K["Save FinalReport & Update Batch Status (SAFE / MARGINAL / TOXIC)"]
    K --> L["View Dashboard Charts, Projections & Download PDF Report"]
```

### Authentication & Authorized Request Flow

```mermaid
sequenceDiagram
    actor User
    participant FE as React Frontend
    participant API as FastAPI Backend
    participant DB as SQLite / PostgreSQL

    User->>FE: Submit credentials
    FE->>API: POST /api/auth/login
    API->>DB: Query User & verify PBKDF2-SHA256 hash
    DB-->>API: User record (id, role)
    API-->>FE: 200 OK { access_token (JWT), token_type }
    FE->>FE: Store JWT & attach Authorization: Bearer <token>

    User->>FE: Open Batch / Run Analysis
    FE->>API: POST /api/analysis/{batch_id}/calculate-gi
    API->>API: Decode JWT & verify expiration
    API->>DB: get_authorized_batch(batch_id, current_user)
    alt Unauthorized or missing
        API-->>FE: 403 Forbidden / 404 Not Found
    else Authorized
        API->>DB: Fetch TrialData & persist FinalReport
        API-->>FE: 200 OK (GIResult + day_breakdown + statistics)
    end
```

---

## Database Schema (ER Diagram)

```mermaid
erDiagram
    USERS ||--o{ BATCHES : owns
    BATCHES ||--o{ TRIAL_DATA : contains
    BATCHES ||--o| CHEMICAL_ANALYSES : has
    BATCHES ||--o| FINAL_REPORTS : produces

    USERS {
        int id PK
        string username UK
        string hashed_password
        string role
        datetime created_at
    }
    BATCHES {
        int id PK
        string batch_code UK
        string plant_species
        date start_date
        string status
        text notes
        int user_id FK
    }
    TRIAL_DATA {
        int id PK
        int batch_id FK
        int day_number
        string treatment_ratio
        int replicate
        int germ_count
        float root_length
        float shoot_height
    }
    CHEMICAL_ANALYSES {
        int id PK
        int batch_id FK
        float ph
        float ec
        float cn_ratio
        float chromium_mg_kg
        bool ecoli_present
        bool salmonella_present
    }
    FINAL_REPORTS {
        int id PK
        int batch_id FK
        float gi_index
        float inhibition_pct
        float r_squared
        string verdict
        text methodology_notes
        datetime generated_at
    }
```

---

## All Operations & API Reference

All routes except `/api/auth/login`, `/api/auth/register`, and `/api/hello` require a valid `Authorization: Bearer <token>` header.

### Authentication (`/api/auth`)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Register a new `RESEARCHER` account (min 8-char password) |
| `POST` | `/api/auth/login` | Authenticate active user and return HS256 JWT access token |
| `GET` | `/api/auth/me` | Return current authenticated user profile, role, and `is_active` |
| `GET` | `/api/auth/users` | **Admin only:** list accounts without exposing password hashes |
| `PATCH` | `/api/auth/users/{user_id}/deactivate` | **Admin only:** deactivate user account (protects final active admin) |
| `PATCH` | `/api/auth/users/{user_id}/activate` | **Admin only:** reactivate a deactivated user account |

### Batch, Trial, Excel & Chemical Management (`/api/batches`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/batches/` | List authorized batches (`ADMIN` sees all; `RESEARCHER` sees own) |
| `POST` | `/api/batches/` | Create a new bioassay batch with unique `batch_code` |
| `GET` | `/api/batches/{batch_id}` | Get batch metadata (ownership-checked) |
| `PUT` | `/api/batches/{batch_id}` | Update batch metadata (`batch_code`, `plant_species`, `start_date`, `notes`) |
| `DELETE` | `/api/batches/{batch_id}` | Safely delete batch and cascade-remove associated records |
| `GET` | `/api/batches/{batch_id}/trials` | List trial observations ordered by day, treatment, and replicate |
| `POST` | `/api/batches/trials` | Add a single trial observation |
| `PUT` | `/api/batches/trials/{trial_id}` | Update an existing trial observation |
| `DELETE` | `/api/batches/trials/{trial_id}` | Delete a trial observation |
| `POST` | `/api/batches/{batch_id}/upload-excel` | Validate & bulk-import `.xlsx` trial sheet (max 5 MB, ZIP-bomb & dimension guarded) |
| `POST` | `/api/batches/chemical` | Create or update chemical & pathogen analysis for a batch |
| `GET` | `/api/batches/{batch_id}/chemical` | Retrieve chemical analysis for a batch |

### Scientific Analysis, Projections & Reporting (`/api/analysis`)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/analysis/{batch_id}/calculate-gi` | Compute day-matched RSG%, RRG%, GI%, Inhibition%, R², and save `FinalReport` |
| `GET` | `/api/analysis/{batch_id}/compliance` | Screen chemical & pathogen values against reference thresholds |
| `GET` | `/api/analysis/{batch_id}/certificate` | Generate and download **BioPhyto Analytical Test Report** PDF |
| `GET` | `/api/analysis/reports` | List all authorized `FinalReport` summaries |
| `POST` | `/api/analysis/{batch_id}/predict-future` | Project future GI across custom day horizons (`future_days`) |
| `POST` | `/api/analysis/{batch_id}/predict-optimal-treatment` | Rank treatments against a `target_gi` threshold |
| `GET` / `POST` | `/api/analysis/{batch_id}/forecast-growth` | 14-day GI trend forecast with 95% prediction intervals |
| `GET` / `POST` | `/api/analysis/{batch_id}/forecast-toxicity` | 14-day inhibition trend forecast with 95% prediction intervals |

### Health Check
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/hello` | API health and version (`2.6.0`) |

---

## Scientific Engine & Mathematics

Implemented in [backend/services/phytotoxicity.py](file:///c:/Biopytho/backend/services/phytotoxicity.py):

- **Control Matching**: Trials are grouped by `day_number`. Treatments are compared **only against same-day control replicates** (`control`, `ctrl`, `c`, `0`, `0.0`, `0%`). Missing same-day controls fail fast with `MISSING_SAME_DAY_CONTROL`.
- **Relative Seed Germination (RSG%)**:
  $$\text{RSG (\%)} = \left(\frac{\bar{G}_{\text{treatment}}}{\bar{G}_{\text{control}}}\right) \times 100$$
- **Relative Root Growth (RRG%)**:
  $$\text{RRG (\%)} = \left(\frac{\bar{L}_{\text{treatment}}}{\bar{L}_{\text{control}}}\right) \times 100$$
- **Germination Index (GI%)** *(Zucconi et al., 1981)*:
  $$\text{GI (\%)} = \frac{\text{RSG} \times \text{RRG}}{100}$$
- **Phytotoxicity / Inhibition (%)**:
  $$\text{Inhibition (\%)} = \max(0,\; 100 - \text{GI})$$
- **Classification Thresholds**:
  - `SAFE`: `GI >= 80%`
  - `MARGINAL`: `50% <= GI < 80%`
  - `TOXIC`: `GI < 50%`
- **Regression $R^2$**: Coefficient of Determination from ordinary least squares regression across $\ge 3$ distinct concentration/day levels. Reported strictly as goodness-of-fit, never as a confidence probability.
- **Disclaimers**: Generated PDF reports are titled **BioPhyto Analytical Test Report** and explicitly state methodology assumptions, units, and non-accreditation disclaimers.

---

## Project Structure

```
biophyto/
├── backend/
│   ├── main.py                 # FastAPI app, CORS, lifespan migrations, global error handler
│   ├── config.py               # Environment-driven settings (pydantic-settings)
│   ├── database.py             # Async SQLAlchemy engine & safe schema migrations
│   ├── models.py               # ORM models (User, Batch, TrialData, ChemicalAnalysis, FinalReport)
│   ├── schemas.py              # Pydantic v2 request/response validation schemas
│   ├── auth.py                 # JWT auth, PBKDF2-SHA256 hashing, RBAC & ownership guards
│   ├── seed.py                 # Initial admin & sample data seeder
│   ├── routers/                # auth.py, batches.py, analysis.py
│   ├── services/               # phytotoxicity.py, predictions.py, excel_parser.py, certificate.py, compliance.py
│   ├── tests/                  # Unit tests (test_gi_calculations.py) & API integration tests (test_api_integration.py)
│   ├── .env.example
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── assets/             # login-hero.jpg
│   │   ├── components/         # Layout.jsx (Sage sidebar, header, account settings modal)
│   │   ├── contexts/           # AuthContext.jsx (JWT persistence + 401 session expiry handling)
│   │   ├── lib/                # api.js (Axios client configured via VITE_API_URL)
│   │   └── pages/              # LoginPage, DashboardPage, BatchesPage, CreateBatchPage, BatchDetailPage, ReportsPage
│   ├── .env.example
│   ├── Dockerfile
│   ├── index.html
│   └── package.json
├── docs/
│   └── screenshots/            # UI screenshots embedded in README
├── docker-compose.yml
├── PROJECT_AUDIT.md
└── README.md
```

---

## Local Setup, Docker & Deployment

### Prerequisites
- **Python 3.11+**
- **Node.js 18+**

### 1. Environment Configuration

```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

In `backend/.env`, set a strong `SECRET_KEY` (at least 16 characters; 32+ recommended for production) and configure `CORS_ORIGINS` as needed.

### 2. Backend Setup

```powershell
cd backend
python -m venv venv
& .\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python seed.py
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

- **API Base**: `http://127.0.0.1:8000`
- **Swagger Docs**: `http://127.0.0.1:8000/docs`
- **Default Seeded Admin (dev only)**: `admin@biophyto.test` / `password123`

### 3. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

- **Frontend URL**: `http://localhost:5173`

### 4. Production Build, Vercel/Render & Docker Compose

For complete production deployment instructions (**Vercel** frontend, **Render** backend, **Managed PostgreSQL**, **Alembic migrations**, and initial admin provisioning via `create_admin.py`), see:
- **[DEPLOYMENT.md](DEPLOYMENT.md)**
- **[SECURITY.md](SECURITY.md)**
- **[PRODUCTION_AUDIT.md](PRODUCTION_AUDIT.md)**

```powershell
# Frontend production bundle
cd frontend
npm run build

# Or run the full stack via Docker Compose
docker compose up --build
```

---

## Testing & Verification

### Backend Unit & Integration Tests

```powershell
cd backend
& .\venv\Scripts\python.exe -m unittest discover -s tests -v
```

Covers:
- Reference Zucconi GI, RSG%, RRG%, Inhibition%, and $R^2$ math verification (`test_gi_calculations.py`)
- Auth registration/login, JWT validation, cross-user RBAC isolation, batch/trial CRUD, Excel validation, GI calculation, and PDF report download (`test_api_integration.py`)

### Frontend Lint & Production Build

```powershell
cd frontend
npm run lint
npm run build
```
