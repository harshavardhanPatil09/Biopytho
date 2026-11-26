# BioPhyto Analytics Platform

A full-stack phytotoxicity testing and batch management platform with a FastAPI backend, SQLite/PostgreSQL persistence, scientific Germination Index (GI) calculations, Excel ingestion, and PDF analytical test report generation.

## Project Structure

```
biophyto/
├── backend/
│   ├── main.py                 # FastAPI app, CORS, lifespan migrations
│   ├── config.py               # Environment-driven settings (pydantic-settings)
│   ├── database.py             # Async SQLAlchemy engine & safe schema migrations
│   ├── models.py               # ORM models (User, Batch, TrialData, ChemicalAnalysis, FinalReport)
│   ├── schemas.py              # Pydantic v2 validation schemas
│   ├── auth.py                 # JWT & RBAC / ownership authorization
│   ├── seed.py                 # Initial admin & sample data seeder
│   ├── routers/                # auth.py, batches.py, analysis.py
│   ├── services/               # phytotoxicity.py, predictions.py, excel_parser.py, certificate.py, compliance.py
│   ├── tests/                  # Unit & API integration tests
│   ├── .env.example
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/         # Layout
│   │   ├── contexts/           # AuthContext (JWT + 401 session expiry handling)
│   │   ├── lib/                # Axios API client (VITE_API_URL)
│   │   └── pages/              # LoginPage, DashboardPage, BatchesPage, CreateBatchPage, BatchDetailPage, ReportsPage
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
└── PROJECT_AUDIT.md
```

## Prerequisites

- Python 3.11+
- Node.js 18+

## Local Setup & Execution

### 1. Environment Configuration

Copy the example environment files and set your secrets:

```powershell
copy backend\.env.example backend\.env
copy frontend\.env.example frontend\.env
```

In `backend/.env`, set a strong `SECRET_KEY` (at least 16 characters; 32+ recommended).

### 2. Backend Setup

```powershell
cd backend
python -m venv venv
& .\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python seed.py
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

- API base: `http://127.0.0.1:8000`
- Swagger docs: `http://127.0.0.1:8000/docs`
- Default seeded admin: `admin@biophyto.test` / `password123` (for local development only)

### 3. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

- Frontend URL: `http://localhost:5173`

### 4. Production Build & Docker

```powershell
# Frontend production build
cd frontend
npm run build

# Or run full stack via Docker Compose
docker compose up --build
```

## Scientific Methodology

- **Relative Seed Germination (RSG%)**: `(Mean Treatment Germination / Mean Same-Day Control Germination) × 100`
- **Relative Root Growth (RRG%)**: `(Mean Treatment Root Length / Mean Same-Day Control Root Length) × 100`
- **Germination Index (GI%)** (Zucconi et al., 1981): `(RSG × RRG) / 100`
- **Inhibition (%)**: `max(0, 100 - GI)`
- **Classification Thresholds**:
  - `SAFE`: `GI >= 80%`
  - `MARGINAL`: `50% <= GI < 80%`
  - `TOXIC`: `GI < 50%`
- **R²**: Coefficient of Determination from dose-response or time-trend linear regression across `>= 3` distinct levels (not a confidence probability).

## Running Tests

### Backend Unit & Integration Tests

```powershell
cd backend
& .\venv\Scripts\python.exe -m unittest discover -s tests -v
```

### Frontend Lint & Build

```powershell
cd frontend
npm run lint
npm run build
```
