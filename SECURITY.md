# Security Policy & Architecture

## Security Controls Implemented

1. **Secrets & Environment Validation**
   - `SECRET_KEY` is required via environment variables and validated at startup in production (`>= 32` characters, rejecting placeholder values).
   - `CORS_ORIGINS` must list explicit frontend origins in production (wildcard `*` is rejected).
   - `.env` files, SQLite databases, logs, and temporary uploads are excluded via `.gitignore` and `.dockerignore`.

2. **Authentication, Deactivation & Authorization**
   - Passwords are hashed using **PBKDF2-SHA256** (`passlib`).
   - Registration enforces minimum length (`>= 8` characters) and character complexity (at least one letter and one digit).
   - Public registration (`/api/auth/register`) always assigns the `RESEARCHER` role and `is_active=True`; role escalation via request payloads is ignored.
   - Stateless **HS256 JWT** tokens enforce `exp` expiration and are verified against the active `User` record (`is_active == True`) in the database on every protected request.
   - Administrators can deactivate or reactivate accounts via `PATCH /api/auth/users/{id}/deactivate` and `/activate` (with protection against deactivating the final active administrator). Deactivated accounts are immediately rejected on both login and existing JWTs.
   - Batch-level ownership (`batch.user_id == current_user.id`) is enforced server-side on all batch, trial, chemical, analysis, and PDF report endpoints, with `ADMIN` override checked against the database role.
   - Sliding-window IP rate limiting (`429 Too Many Requests` + `Retry-After`) protects `/api/auth/login` and `/api/auth/register` with separate route buckets. `X-Forwarded-For` is ignored unless the direct peer IP matches `TRUSTED_PROXIES` (walked right-to-left). Supports optional `REDIS_URL` for multi-worker deployments or falls back to a process-local in-memory limiter.

3. **API & HTTP Hardening**
   - Interactive Swagger/ReDoc/OpenAPI documentation (`/docs`, `/redoc`, `/openapi.json`) is disabled when `ENVIRONMENT=production`.
   - Unhandled exceptions return a generic `500` JSON response without stack traces or internal file paths.
   - `SecurityHeadersMiddleware` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.

4. **File Upload Security (`.xlsx` Only)**
   - Excel uploads (`/api/batches/{batch_id}/upload-excel`) stream-read in `64 KB` chunks and abort immediately with `413 Payload Too Large` if `MAX_UPLOAD_SIZE_MB` (default `5 MB`) is exceeded.
   - Only `.xlsx` workbooks are accepted (legacy `.xls` is rejected). Extension, MIME type, and `PK\x03\x04` signature are verified.
   - OOXML ZIP structure is inspected prior to parsing to reject malformed archives, ZIP bombs (`> 25 MB` decompressed or compression ratio `> 100`), excessive ZIP entries (`> 200`), and oversized worksheets (`> 5000` rows or `> 50` columns).

5. **Container & Credential Hygiene**
   - Backend Docker container runs as a non-root user (`appuser`).
   - `seed.py` refuses to execute when `ENVIRONMENT=production`; administrators are provisioned using `create_admin.py` via interactive prompt or environment variables.

## Reporting a Vulnerability

If you discover a security vulnerability in BioPhyto:
1. **Do not** open a public GitHub issue with exploit details.
2. Contact the repository maintainer privately with:
   - Affected endpoint, file, or component
   - Steps to reproduce or proof of concept
   - Potential impact assessment
3. Rotate any potentially exposed `SECRET_KEY` or database credentials immediately.
