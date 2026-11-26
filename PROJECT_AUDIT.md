# BioPhyto Analytics Platform — Comprehensive Project Audit

**Audit Date:** 2026-11-26  
**Repository:** `c:\Biopytho` (`https://github.com/harshavardhanPatil09/Biopytho`)

---

## 1. Existing Architecture

- **Backend (`backend/`)**: FastAPI (`0.115.0`) + SQLAlchemy (`2.0.35`, async) + SQLite (`aiosqlite`) / PostgreSQL (`asyncpg`), Pydantic v2 schemas, `python-jose` JWT authentication, `passlib` (`pbkdf2_sha256`), `pandas`/`numpy`/`scipy`/`scikit-learn` for analytics, `openpyxl` for Excel parsing, and `reportlab` for PDF generation.
  - Entrypoint: `backend/main.py`
  - Routers: `routers/auth.py` (`/api/auth`), `routers/batches.py` (`/api/batches`), `routers/analysis.py` (`/api/analysis`)
  - Models: `User`, `Batch`, `TrialData`, `ChemicalAnalysis`, `FinalReport` (`backend/models.py`)
  - Services: `phytotoxicity.py`, `statistics.py`, `predictions.py`, `compliance.py`, `excel_parser.py`, `certificate.py`
- **Frontend (`frontend/`)**: React (`19.2.4`) + Vite (`8.0.1`) + Tailwind CSS (`4.2.2`) + React Router (`7.14.0`) + Axios (`1.14.0`) + Recharts (`3.8.1`) + Framer Motion (`12.38.0`).
  - Pages: `LoginPage.jsx`, `DashboardPage.jsx`, `BatchesPage.jsx`, `CreateBatchPage.jsx`, `BatchDetailPage.jsx`, `ReportsPage.jsx`
  - Auth state: `contexts/AuthContext.jsx`
  - API client: `lib/api.js`

---

## 2. Implemented Features (Verified Against Source)

- **Authentication (Partial)**: `/api/auth/login`, `/api/auth/register`, `/api/auth/me` exist and issue/verify JWTs (`pbkdf2_sha256`).
- **Batch & Trial CRUD (Unprotected)**: Create/list/get/delete batches, add/list/edit/delete trial records, add/get chemical analysis, upload Excel trial data.
- **GI & Toxicity Analysis**: `POST /api/analysis/{batch_id}/calculate-gi` computes GI and stores `FinalReport`; `GET /api/analysis/{batch_id}/compliance` evaluates chemical parameters; `GET /api/analysis/{batch_id}/certificate` generates a PDF via ReportLab.
- **Forecasting/Predictions**: `predict-future`, `predict-optimal-treatment`, `forecast-growth`, and `forecast-toxicity` endpoints exist and are wired to the `Predictions` tab in `BatchDetailPage.jsx`.

---

## 3. Broken, Mocked, or Incomplete Features

1. **CreateBatchPage (`frontend/src/pages/CreateBatchPage.jsx`)**:
   - The "Bulk Ingestion" drop zone (`onDragEnter`, `onDragLeave`, `onDragOver`) has **no `onDrop`, no `<input type="file">`, and no `onClick` handler** — dropping or clicking does nothing.
   - "Recent Ingestions" displays hardcoded fake files (`seed_assay_group_A.csv`, `root_length_meta_v2.xlsx`).
   - "validated templates" link does nothing.
   - Stepper tabs (`1 Data Source`, `2 Manual Refinement`, `3 Validation`) only toggle local `step` state without corresponding views or logic.
   - "Phase I Control" and "Health: Optimal" / "screened against reference set B-12" / "ISO 11269" are static/fabricated UI claims.
2. **DashboardPage (`frontend/src/pages/DashboardPage.jsx`)**:
   - Date filter dropdown (`Last 30 days`, `Last 90 days`, `All time`) and search input (`Search sample...`) have **no state or `onChange` handlers** — they do not filter anything.
   - `doseResponseData` computes `100 - (avgRoot / 50) * 100` with a **hardcoded `50` denominator** and formats `treatment_ratio` as `(v*100).toFixed(0)%`, which produces `NaN%` for string treatments like `"Control"`, `"100% Compost"`, or `"1:1"`.
   - `rootTrendData` fabricates x-axis labels `E122`, `E123`, ... and plots raw array index instead of actual `day_number` or observation dates.
   - `scatterData` computes `(t.germ_count / 20) * 100` assuming 20 seeds per trial and determines toxicity via `t.treatment_ratio > 0.5 ? 'Toxic' : 'Safe'` (which fails for strings like `"100% Compost"` or `"50%"`).
   - `verdictTotal` excludes `MARGINAL` verdicts from the denominator, skewing `safePercent`.
   - Hero stat card hardcodes `"Optimal Stability"` and `"OECD Grade Standard"` regardless of actual data.
3. **LoginPage (`frontend/src/pages/LoginPage.jsx`)**:
   - "Continue with University SSO", "Reset Access", and "Protocol Standards" link are non-functional buttons/links.
   - Claims `"ISO 17025 Certified"`, `"GLP Compliant"`, `"OECD 208 Protocol"`, `"HIPAA Compliant"`, `"AES-256 Bit"`, `"Trusted by 250+ global research units"` without backing.
4. **Layout (`frontend/src/components/Layout.jsx`)**:
   - Sidebar `Settings` button and header `Share` button have **no `onClick` handlers**.
   - User badge hardcodes `"Administrator"` regardless of actual `user.role` (`ADMIN` vs `RESEARCHER`).
   - Header displays unverified `"ISO 17025 Certified"`, `"GLP Compliant"`, `"OECD 208 Protocol"` badges.
5. **ReportsPage (`frontend/src/pages/ReportsPage.jsx`)**:
   - `Filter` button has no `onClick` handler or filter state.
   - Displays `BTH-{report.batch_id}` instead of the actual `batch_code` and `plant_species`.
6. **BatchDetailPage (`frontend/src/pages/BatchDetailPage.jsx`)**:
   - Missing batch edit UI/endpoint (cannot update `batch_code`, `plant_species`, `start_date`, `status`).
   - Missing `GET /api/analysis/{batch_id}/compliance` integration in the Chemical tab (chemical compliance flags/verdict are never displayed in the UI!).
   - Missing chemical analysis edit/update capability (`POST /api/batches/chemical` fails with 500/IntegrityError if a chemical record already exists for that batch).
   - `404` or invalid batch ID on `/batches/:id` causes `batch` to be `null` and crashes (`Cannot read properties of null (reading 'batch_code')`).

---

## 4. Security Vulnerabilities

1. **Unauthenticated & Unauthorized Endpoints (`backend/routers/batches.py`, `backend/routers/analysis.py`)**:
   - **Zero** endpoints in `batches.py` or `analysis.py` depend on `get_current_user`. Any unauthenticated caller can read, create, modify, or delete batches, trials, chemical analyses, and reports.
   - No Role-Based Access Control (RBAC) is enforced on the backend (despite README claiming `ADMIN` role requirements for create/delete/upload/chemical).
   - No user ownership (`user_id`) on `Batch` records; users can access/modify any other user's data.
2. **Hardcoded JWT Secret (`backend/auth.py`)**:
   - `SECRET_KEY = "biophyto-sih-secret-key-2025-phytotoxicity"` is hardcoded in source control.
3. **Unsafe Registration & Weak Password Policy (`backend/routers/auth.py`)**:
   - No password length/complexity validation; empty passwords are accepted.
   - `LoginRequest` is reused for registration without validation.
4. **CORS & Environment Config (`backend/main.py`)**:
   - `allow_origins` is hardcoded; `allow_methods=["*"]` and `allow_headers=["*"]` with `allow_credentials=True`.
5. **File Upload Vulnerabilities (`backend/routers/batches.py`, `backend/services/excel_parser.py`)**:
   - No file size limit, no extension or MIME type check on `upload-excel`.
   - Raw exception strings (`str(e)`) leaked in HTTP 400/500 responses.
6. **Frontend Session Handling (`frontend/src/lib/api.js`)**:
   - No Axios response interceptor to handle `401 Unauthorized` (expired/invalid token) and redirect/clear session.

---

## 5. Backend Problems

1. **Missing Batch Update Endpoint**: No `PUT`/`PATCH /api/batches/{batch_id}` endpoint.
2. **Chemical Analysis Duplicate Crash**: `POST /api/batches/chemical` inserts a new `ChemicalAnalysis` row even though `batch_id` is `UNIQUE`, causing an unhandled `IntegrityError` if one already exists. Should upsert or provide `PUT`, and validate `batch_id` exists.
3. **Missing Foreign Key Existence Checks**: `add_trial`, `upload_excel`, `add_chemical` do not verify that `batch_id` exists before inserting, causing SQLite/PostgreSQL FK or orphan issues (SQLite doesn't enforce FKs unless `PRAGMA foreign_keys=ON`).
4. **Excel Parser Silent Data Corruption (`backend/services/excel_parser.py`)**:
   - Missing `day_number` silently defaults to `0`, missing `treatment_ratio` silently defaults to `"control"`, missing `germ_count`/`root_length`/`shoot_height` silently default to `0`.
   - Negative measurements (`germ_count < 0`, `root_length < 0`, `shoot_height < 0`, `day_number < 0`) are accepted without error.
   - Duplicate rows in the same spreadsheet are silently inserted.
   - Non-numeric values or malformed files are not clearly reported per-row/column.
5. **Deprecated `datetime.utcnow()`** in `backend/auth.py`.

---

## 6. Frontend Problems

1. **Hardcoded API URL**: `baseURL: "http://localhost:8000/api"` in `frontend/src/lib/api.js` instead of `import.meta.env.VITE_API_URL || "http://localhost:8000/api"`.
2. **Error Handling Gaps**: `DashboardPage`, `BatchesPage`, `ReportsPage`, `BatchDetailPage` swallow errors in `try/finally` without showing error states to the user.
3. **Auth Token Expiry**: No 401 interceptor in `api.js`; expired tokens leave the user stuck on broken pages.
4. **Unused/Dead UI Controls**: Filter dropdowns, search box, Settings, Share, SSO, Reset Access, Stepper steps, Bulk Dropzone on CreateBatchPage.

---

## 7. Database Problems

1. **SQLite Foreign Keys Disabled by Default**: `PRAGMA foreign_keys=ON` is not enabled on SQLite connections.
2. **Missing Ownership & Timestamps**: `batches` lacks `user_id` (creator/owner), `created_at`, `updated_at`; `trial_data` lacks `replicate`, `seeds_total`, `observation_date`, `created_at`; `final_reports` lacks `generated_at` and detailed statistical metadata.
3. **Missing Indexes**: `trial_data.batch_id`, `trial_data.day_number`, `batches.user_id`, `batches.start_date` lack indexes.
4. **No Migration Strategy**: `alembic` is in `requirements.txt` but no `alembic/` configuration or safe schema upgrade path exists. (Must preserve existing `biophyto.db` rows!)

---

## 8. Scientific Calculation & Reporting Issues

1. **Positional Pairing in `calculate_r_squared_from_trials` (`backend/services/phytotoxicity.py`)**:
   - Slices `control_lengths[:min_len]` and `test_lengths[:min_len]` by arbitrary DB row order! This is scientifically invalid: pairing unrelated replicates by position produces meaningless `R²` (and with 2 points always yields `R² = 1.0`).
   - `R²` is mislabeled as `"R² (Confidence)"` / `"Confidence Score (R²)"` in `certificate.py`, `BatchDetailPage.jsx`, and `README.md`. `R²` is the **coefficient of determination** (goodness-of-fit of a regression model), NOT a confidence score.
2. **Combining Unrelated Observations Across Days & Concentrations in `calculate_gi_from_trials`**:
   - Averages all non-control rows across all days and all treatment concentrations into one grand mean, and averages all control rows across all days into one grand mean.
   - Comparing Day 1 treatment against Day 10 control, or averaging 25% + 50% + 75% into a single number without per-treatment / per-day breakdown, distorts Germination Index.
   - Standard Zucconi et al. (1981) Germination Index:
     `RSG (%) = (G_treatment / G_control) * 100`, `RRG (%) = (L_treatment / L_control) * 100`, `GI (%) = (RSG * RRG) / 100`
     computed per treatment & per day (matching treatment to same-day control, with clear per-treatment, per-day, and replicate-level statistics: mean, SD, 95% CI).
3. **Hardcoded Arbitrary Normalization in `forecast-growth` / `forecast-toxicity` (`backend/routers/analysis.py`)**:
   - `germ_normalized = min(100.0, germ_count * 5.0)` (assumes 20 seeds) and `root_length * 10.0` (assumes 10 cm max), mixing control and treatment rows together into one linear regression!
   - `TimeSeriesForecastService` (`backend/services/predictions.py`) fits a linear regression on all rows (including multiple treatments/controls at the same day) without separating treatment vs control or evaluating residual diagnostics.
4. **Unsubstantiated Regulatory Claims (`backend/services/certificate.py`, frontend)**:
   - Claims `"Official Digital Safety Certificate"`, `"FCO 1985 & OECD 208 Compliance Report"`, `"Verified against FCO 1985 standards and OECD 208 protocol."`, `"ISO 17025 Certified"`, `"GLP Compliant"`, `"HIPAA Compliant"`, `"AES-256 Bit"`.
   - Must be replaced with accurate naming (`"BioPhyto Analytical Test Report"`), explicit calculation methodology, units, assumptions, raw/summary data, generation timestamp, and appropriate disclaimers.

---

## 9. Testing Gaps

- Only `backend/tests/test_gi_calculations.py` exists (unit tests for GI functions).
- No tests for: FastAPI startup, auth/JWT/RBAC, ownership isolation, batch CRUD, trial CRUD, Excel validation (malformed, negative, missing cols, size limit, MIME), chemical analysis, PDF generation, statistical/scientific edge cases, or end-to-end integration.
- No frontend tests or build/lint verification in CI.

---

## 10. Deployment & Configuration Issues

- No `.env.example` in `backend/` or `frontend/`.
- `python-dotenv` is not in `requirements.txt` (though `pydantic-settings` is, `database.py` and `auth.py` only read `os.getenv` without loading `.env`).
- No `Dockerfile` / `docker-compose.yml` for reproducible deployment.
- `README.md` references `EXCEL_IMPORT_GUIDE.md` which does not exist, and lists wrong venv path in places.

---

## 11. Prioritized Implementation Plan

1. **Phase 1 (Complete)**: Audit repository and document findings in `PROJECT_AUDIT.md`.
2. **Phase 2 — Backend Security, Auth, DB & CRUD**:
   - Add `backend/.env.example`, centralized settings (`config.py` using `pydantic-settings`), secure `SECRET_KEY` from env, CORS from env.
   - Safe non-destructive SQLite/SQL migration on startup to add `user_id`, `created_at`, `updated_at` to `batches`, `replicate`/`seeds_total`/`observation_date` to `trial_data`, `generated_at`/`methodology_notes` to `final_reports`, plus indexes and `PRAGMA foreign_keys=ON`.
   - Enforce `get_current_user` on all `/api/batches` and `/api/analysis` endpoints, with ownership checks (`batch.user_id == current_user.id` or `current_user.role == "ADMIN"`).
   - Add `PUT /api/batches/{batch_id}` for updating batches, upsert/update for chemical analysis, and strict FK checks.
   - Harden `excel_parser.py` (extension/MIME, max size, required columns, type/non-negative/missing-value validation, duplicate detection, clear row-level errors).
3. **Phase 3 — Scientific Engine & Reporting**:
   - Refactor `phytotoxicity.py` to compute RSG%, RRG%, GI%, Phytotoxicity/Inhibition %, per-treatment & per-day matched to same-day control, plus replicate-level mean, SD, SEM, 95% CI, and dose-response linear/polynomial regression with proper `R²` (labeled as Coefficient of Determination, never "confidence score").
   - Fix `forecast-growth` / `forecast-toxicity` and `predict_future_gi` to group by day & treatment, avoid mixing control and treatment rows, and document model assumptions/limitations.
   - Update `certificate.py` to generate a comprehensive `"BioPhyto Analytical Test Report"` with batch/experiment info, raw & summary observations, treatment vs control comparison, statistical summary, methodology/units/assumptions, generation date, and non-accreditation disclaimer.
4. **Phase 4 — Frontend Integration & Polish**:
   - Use `VITE_API_URL` in `api.js`, add 401 response interceptor for expired sessions.
   - Remove fake data & unverified certification badges (`ISO 17025`, `GLP`, `HIPAA`, `AES-256`, `250+ research units`, fake recent ingestions, hardcoded `50` denominator, `E122` labels).
   - Wire up all broken controls: Dashboard date/species/search filters, CreateBatchPage bulk upload & validation, BatchDetailPage batch editing, chemical compliance display & editing, ReportsPage filtering & batch code display, Layout role display & working Settings/Share actions.
   - Add proper loading, empty, and error states across all pages.
5. **Phase 5 — Testing & Verification**:
   - Write comprehensive `unittest` + `httpx`/`TestClient` FastAPI integration tests covering auth, RBAC, ownership, CRUD, Excel validation, scientific reference calculations, PDF generation, and full E2E workflow.
   - Run frontend `npm run lint` and `npm run build`, plus automated frontend/API verification.
6. **Phase 6 — Production Readiness**:
   - Add `.env.example` files, `Dockerfile` / `docker-compose.yml`, update `README.md`, and run final verification.

---

## 12. Resolution Status (Post-Repair)

| Area | Status | Notes |
|---|---|---|
| JWT Secret & Auth Env Config | Resolved | Added `backend/config.py`, `backend/.env.example`, `frontend/.env.example`; removed hardcoded JWT secret. |
| Endpoint Auth & Ownership Isolation | Resolved | Protected all `/api/batches` and `/api/analysis` endpoints with `get_current_user` and `get_authorized_batch`. |
| Database Migrations & Integrity | Resolved | Enabled SQLite `PRAGMA foreign_keys=ON`, added non-destructive startup migrations, indexes, and timestamps while preserving existing `biophyto.db` rows. |
| Batch Update & Chemical Upsert | Resolved | Added `PUT /api/batches/{id}`, duplicate `batch_code` 409 handling, and chemical upsert. |
| Excel Validation | Resolved | Added extension/MIME/size checks, required column & type checks, non-negative bounds, and duplicate detection. |
| Scientific Engine | Resolved | Enforced same-day control matching, per-treatment GI/RSG/RRG breakdown, replicate SD/SEM/95% CI, and valid `R²` (requiring >= 3 distinct levels; never paired by array position). |
| PDF Analytical Test Report | Resolved | Renamed to "BioPhyto Analytical Test Report", removed unverified ISO/GLP/FCO claims, added raw/summary tables, methodology, units, and disclaimer. |
| Frontend Integration | Resolved | Wired `VITE_API_URL`, 401 session expiry handler, Dashboard filters & real charts, CreateBatchPage Excel dropzone, BatchDetailPage edit/compliance/breakdown, and ReportsPage filters. |
| Testing & Deployment | Resolved | Added 16 backend unit & E2E integration tests, verified frontend ESLint & Vite production build, added Dockerfiles & `docker-compose.yml`. |
