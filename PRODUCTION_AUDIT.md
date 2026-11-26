# BioPhyto Production Readiness Audit

**Audit Date:** 2026-11-26  
**Repository:** https://github.com/harshavardhanPatil09/Biopytho  
**Scope:** Backend (FastAPI / SQLAlchemy / Scientific Engine), Frontend (React / Vite / Tailwind), Database & Migrations, Docker & Nginx, Security, and Vercel + Render Deployment Readiness.

---

## Executive Summary

The core application functionality, scientific Germination Index (GI) math, ownership authorization, and UI are functional, but **several critical and high-severity production blockers** prevent safe deployment to Vercel + Render + Managed PostgreSQL:

- Insecure fallback `SECRET_KEY` in `docker-compose.yml` and hardcoded development admin credentials (`password123`) in `backend/seed.py`.
- No rate limiting on `/api/auth/login` and `/api/auth/register`.
- No Alembic migrations or PostgreSQL connection pooling/URL normalization (`postgres://` → `postgresql+asyncpg://`).
- Missing `/health` and `/ready` database readiness endpoints; Swagger `/docs` left enabled in production.
- Excel uploads read entire files into memory before size checks and do not verify binary magic bytes.
- Frontend defaults `VITE_API_URL` to `http://localhost:8000/api` even in production builds, lacks route code-splitting (`746 kB` single JS chunk), and has unused dependencies (`canvas-confetti`, `framer-motion`).
- Frontend Dockerfile uses default Nginx config without SPA fallback (`try_files $uri $uri/ /index.html`), causing `404` on direct refreshes of `/dashboard`, `/batches`, and `/reports`.
- `.gitignore` does not exclude `.env`, `logs/`, or temporary upload artifacts.

---

## Identified Issues & Remediation Plan

| ID | Severity | Area | Issue | Affected Files | Recommended Fix | Status |
|---|---|---|---|---|---|---|
| **AUD-01** | **Critical** | Secrets & Auth | `docker-compose.yml` contains an insecure fallback `SECRET_KEY`; `config.py` does not validate placeholder secrets or wildcard CORS in production. | `docker-compose.yml`, `backend/config.py`, `backend/main.py` | Require `SECRET_KEY` (`>=32` chars, non-placeholder) and explicit `CORS_ORIGINS` (no `*`) at production startup; remove Compose fallback. | **Fixed** |
| **AUD-02** | **Critical** | Default Credentials | `backend/seed.py` ships hardcoded `admin@biophyto.test` / `password123`. | `backend/seed.py`, `backend/create_admin.py` | Block `seed.py` in `ENVIRONMENT=production`; add `create_admin.py` CLI using env vars or interactive prompt. | **Fixed** |
| **AUD-03** | **High** | Rate Limiting | `/api/auth/login` and `/api/auth/register` have no brute-force / rate-limiting protection. | `backend/rate_limit.py`, `backend/routers/auth.py` | Add sliding-window IP rate limiting (`429 Too Many Requests` + `Retry-After`). | **Fixed** |
| **AUD-04** | **High** | Database & Migrations | `alembic` is in `requirements.txt` but uninitialized; `database.py` lacks PostgreSQL pooling (`pool_pre_ping`) and `postgres://` URL normalization. | `backend/database.py`, `backend/alembic.ini`, `backend/alembic/` | Initialize Alembic with initial migration `0001_initial_schema.py`, normalize `DATABASE_URL`, and configure async pooling. | **Fixed** |
| **AUD-05** | **High** | Nginx & SPA Routing | `frontend/Dockerfile` uses stock Nginx config; refreshing `/dashboard`, `/batches`, or `/reports` returns `404`. | `frontend/Dockerfile`, `frontend/nginx.conf`, `frontend/vercel.json` | Add `nginx.conf` with `try_files $uri $uri/ /index.html;` and asset caching; add `vercel.json` rewrites. | **Fixed** |
| **AUD-06** | **High** | Frontend API Fallback | `api.js` and `Layout.jsx` fall back to `http://localhost:8000/api` in production builds. | `frontend/src/lib/api.js`, `frontend/src/components/Layout.jsx` | Restrict localhost fallback to `import.meta.env.DEV`; require `VITE_API_URL` in production builds. | **Fixed** |
| **AUD-07** | **High** | Upload Security | `upload_excel` reads full file into RAM before size validation and does not verify file magic bytes. | `backend/routers/batches.py`, `backend/services/excel_parser.py` | Stream-read upload in chunks up to `max_upload_size_bytes` and validate `.xlsx` (`PK\x03\x04`) / `.xls` (`D0CF11E0`) signatures. | **Fixed** |
| **AUD-08** | **Medium** | API Hardening | `/docs` and `/redoc` exposed in production; no `/health` or `/ready` DB check; no security headers middleware. | `backend/main.py` | Disable docs in `ENVIRONMENT=production`, add `/health` and `/ready`, and add `SecurityHeadersMiddleware`. | **Fixed** |
| **AUD-09** | **Medium** | Frontend Bundle | Single `746 kB` JS bundle; unused `canvas-confetti` and `framer-motion` in `package.json`. | `frontend/src/App.jsx`, `frontend/vite.config.js`, `frontend/package.json` | Lazy-load authenticated routes with `React.lazy`, split vendor chunks (`recharts`), and remove unused deps. | **Fixed** |
| **AUD-10** | **Medium** | Docker & Compose | `backend/Dockerfile` runs as `root` with no `HEALTHCHECK`; `docker-compose.yml` lacks PostgreSQL service and persistent volume. | `backend/Dockerfile`, `docker-compose.yml` | Add non-root `appuser` + `HEALTHCHECK`; add `postgres:16-alpine` service with named volume `pgdata` (no public port). | **Fixed** |
| **AUD-11** | **Medium** | Auth & Password Policy | Registration only checks length (`>=8`), lacks letter+digit complexity; no admin-only endpoint test coverage. | `backend/schemas.py`, `backend/routers/auth.py` | Enforce letter+digit complexity on registration; add admin-protected `GET /api/auth/users`. | **Fixed** |
| **AUD-12** | **Low** | Git Hygiene | `.gitignore` missing `.env`, `logs/`, `uploads/`, and temporary artifacts. | `.gitignore` | Update `.gitignore` to exclude `.env*` (except `.env.example`), logs, temp uploads, and reports. | **Fixed** |

---

## Architectural Decision: JWT Token Strategy

BioPhyto uses **stateless HS256 Bearer JWTs** stored in `localStorage` on the client, paired with:
- Automatic `401 Unauthorized` interception (`biophyto:unauthorized` event) that clears the token and redirects to `/`.
- `SecurityHeadersMiddleware` (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) and React's automatic JSX escaping to mitigate XSS.
- Explicit `CORS_ORIGINS` allowlisting.

**Why not migrate to HttpOnly cookies?**  
The target deployment splits the frontend (**Vercel**, `*.vercel.app`) and backend (**Render**, `*.onrender.com`) across separate origins. Cross-origin `HttpOnly` cookies require `SameSite=None; Secure` plus a custom shared parent domain or a CSRF double-submit token flow, and break when third-party cookies are blocked by modern browsers. Keeping Bearer JWT headers avoids cross-site cookie fragility while preserving full stateless compatibility across Vercel, Render, and Docker Compose.

---

## Remaining Known Risks

1. **In-Memory Rate Limiter**: `SlidingWindowRateLimiter` in `backend/rate_limit.py` is process-local. If scaling Render to multiple worker processes/instances, replace the in-memory store with Redis-backed rate limiting.
2. **Managed PostgreSQL Live Smoke Test**: Alembic `0001_initial_schema` and SQLAlchemy models were verified locally against SQLite; live PostgreSQL connectivity (`asyncpg` + `psycopg2`) should be smoke-tested on Render using `/ready` immediately after provisioning the managed database.
3. **Browser Frontend Automated Suite**: Frontend production build (`npm run build`), ESLint (`0 errors, 0 warnings`), and live browser visual checks passed; dedicated headless Vitest/Playwright E2E tests are not yet configured in CI.
