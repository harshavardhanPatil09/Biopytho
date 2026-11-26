# BioPhyto Production Deployment Guide

This guide covers deploying BioPhyto to **Vercel (Frontend)**, **Render (Backend)**, and **Managed PostgreSQL**, as well as **Docker Compose** as an alternative self-hosted deployment path.

---

## 1. Required Production Environment Variables

### Backend (Render / Docker)
| Variable | Required | Example / Notes |
|---|---|---|
| `ENVIRONMENT` | **Yes** | `production` (disables `/docs`, `/redoc`, `/openapi.json`, enforces strict secret & CORS validation) |
| `DATABASE_URL` | **Yes** | Managed PostgreSQL connection string (`postgresql+asyncpg://...` or Render's `postgres://...`, auto-normalized) |
| `SECRET_KEY` | **Yes** | Cryptographically random string, `>= 32` characters (`python -c "import secrets; print(secrets.token_urlsafe(48))"`) |
| `CORS_ORIGINS` | **Yes** | Comma-separated exact frontend origins, e.g. `https://your-app.vercel.app,https://biophyto.example.com` (never `*`) |
| `ALGORITHM` | No | `HS256` (default) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | `60` (default) |
| `MAX_UPLOAD_SIZE_MB` | No | `5` (default) |
| `AUTH_RATE_LIMIT_PER_MINUTE` | No | `15` (default per client IP) |
| `TRUSTED_PROXIES` | No | Comma-separated proxy IPs/CIDRs allowed to supply `X-Forwarded-For` (e.g. `127.0.0.1,10.0.0.0/8,172.16.0.0/12` on Render) |
| `REDIS_URL` | No | Optional Redis connection URL for distributed rate limiting across multiple workers/instances (defaults to process-local in-memory limiter if omitted) |

### Frontend (Vercel / Docker Build Arg)
| Variable | Required | Example / Notes |
|---|---|---|
| `VITE_API_URL` | **Yes** | Full Render backend API base URL including `/api`, e.g. `https://your-api.onrender.com/api` |

---

## 2. Managed PostgreSQL Setup

1. Provision a PostgreSQL 15/16 instance (via Render Managed PostgreSQL, Neon, Supabase, or RDS).
2. Copy the **Internal Database URL** (if on Render in the same region) or **External Database URL** (ensure `?sslmode=require` or SSL is enabled for external connections).
3. BioPhyto automatically normalizes `postgres://` and `postgresql://` URLs to `postgresql+asyncpg://` at runtime and `postgresql+psycopg2://` for Alembic migrations.
4. Run database migrations before starting the API:
   ```bash
   cd backend
   alembic upgrade head
   ```
   > **Data Safety:** `alembic upgrade head` is non-destructive and never drops existing tables or data. Do **not** run `seed.py` in production (it is blocked when `ENVIRONMENT=production`).

---

## 3. Backend Deployment on Render

1. Connect your GitHub repository to Render, or deploy via the included [render.yaml](file:///c:/Biopytho/render.yaml) Blueprint.
2. Configure the **Web Service**:
   - **Root Directory:** `backend`
   - **Runtime:** Python 3.11
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `alembic upgrade head && uvicorn main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/ready`
3. Add all required backend environment variables (`ENVIRONMENT=production`, `SECRET_KEY`, `DATABASE_URL`, `CORS_ORIGINS`).
4. Verify deployment by checking:
   - `GET https://<your-render-service>/health` → `{"status":"ok","environment":"production",...}`
   - `GET https://<your-render-service>/ready` → `{"status":"ready","database":"connected"}`

---

## 4. Initial Administrator Provisioning

Do **not** ship a default admin password. After the first migration succeeds, provision your initial administrator once via the Render Shell (or locally against the target `DATABASE_URL`):

```bash
cd backend
ADMIN_USERNAME="admin@your-org.com" python create_admin.py
```

`create_admin.py` prompts securely for a password (`>= 8` characters with at least one letter and one digit) without echoing it to logs or shell history.

---

## 5. Frontend Deployment on Vercel

1. Import the GitHub repository in Vercel.
2. Set **Root Directory** to `frontend`.
3. Vercel auto-detects Vite:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add Environment Variable:
   - `VITE_API_URL` = `https://<your-render-service>/api`
5. [frontend/vercel.json](file:///c:/Biopytho/frontend/vercel.json) is already configured with SPA rewrites (`/(.*) -> /index.html`) so refreshing `/dashboard`, `/batches`, or `/reports` never returns `404`, plus immutable caching for `/assets/*` and security headers.
6. After Vercel assigns your production URL (and/or custom domain), add that exact `https://...` origin to `CORS_ORIGINS` on Render and redeploy/restart the backend.

---

## 6. Custom Domain & HTTPS Guidance

- **Vercel:** Add your custom apex/subdomain (`app.yourdomain.com`) in Vercel Project Settings → Domains. Vercel provisions Let's Encrypt TLS automatically.
- **Render:** Add your API subdomain (`api.yourdomain.com`) in Render Service Settings → Custom Domains. Render provisions TLS automatically.
- Update `VITE_API_URL` on Vercel to `https://api.yourdomain.com/api` and trigger a rebuild (Vite embeds `VITE_*` variables at build time).
- Update `CORS_ORIGINS` on Render to `https://app.yourdomain.com`.

---

## 7. Alternative: Docker Compose Deployment

1. Export required secrets in your shell or a local `.env` file (never commit `.env`):
   ```bash
   export POSTGRES_PASSWORD="<strong-db-password>"
   export SECRET_KEY="<strong-32+-char-random-secret>"
   export CORS_ORIGINS="https://your-domain.com"
   export VITE_API_URL="https://api.your-domain.com/api"
   ```
2. Build and start PostgreSQL, FastAPI, and Nginx:
   ```bash
   docker compose up -d --build
   ```
3. Check service health:
   ```bash
   docker compose ps
   ```
## 8. Backup & Recovery Considerations

- **Managed PostgreSQL (Render / Neon / RDS):** Enable automated daily snapshots / Point-in-Time Recovery (PITR) on your managed PostgreSQL plan. Before applying new Alembic migrations in production, take a manual snapshot and verify `alembic current` before running `alembic upgrade head`.
- **Docker Compose:** Persistent PostgreSQL data lives in the `pgdata` named volume. Back up with `docker compose exec db pg_dump -U biophyto biophyto > backup.sql` and restore with `psql`.
