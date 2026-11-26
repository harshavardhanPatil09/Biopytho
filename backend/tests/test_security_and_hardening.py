import asyncio
import io
import os
import subprocess
import sys
import tempfile
import unittest
import zipfile
from types import SimpleNamespace

import openpyxl
import pandas as pd
from fastapi.testclient import TestClient

backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

_temp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_temp_db.close()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_temp_db.name.replace(chr(92), '/')}"
os.environ["SECRET_KEY"] = "test-secret-key-for-security-hardening-suite-2026"

from main import app  # noqa: E402
from config import settings  # noqa: E402
from database import async_session  # noqa: E402
from models import User  # noqa: E402
from auth import hash_password  # noqa: E402
from rate_limit import auth_rate_limiter, get_client_ip  # noqa: E402
from sqlalchemy import select  # noqa: E402


class TestSecurityAndHardening(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client_cm = TestClient(app)
        cls.client = cls.client_cm.__enter__()

        # Seed one ADMIN user directly in isolated test DB for RBAC tests
        async def _create_admin():
            async with async_session() as db:
                res = await db.execute(select(User).where(User.username == "sysadmin@test.com"))
                if not res.scalar_one_or_none():
                    db.add(User(
                        username="sysadmin@test.com",
                        hashed_password=hash_password("AdminPass123"),
                        role="ADMIN",
                        is_active=True,
                    ))
                    await db.commit()

        asyncio.run(_create_admin())

        cls.admin_token = cls.client.post(
            "/api/auth/login",
            json={"username": "sysadmin@test.com", "password": "AdminPass123"},
        ).json()["access_token"]
        cls.admin_headers = {"Authorization": f"Bearer {cls.admin_token}"}

        cls.client.post("/api/auth/register", json={"username": "res1@test.com", "password": "UserPass123"})
        cls.res_token = cls.client.post(
            "/api/auth/login",
            json={"username": "res1@test.com", "password": "UserPass123"},
        ).json()["access_token"]
        cls.res_headers = {"Authorization": f"Bearer {cls.res_token}"}

        batch_res = cls.client.post(
            "/api/batches/",
            json={"batch_code": "HARDEN-001", "plant_species": "Lactuca sativa"},
            headers=cls.res_headers,
        )
        cls.batch_id = batch_res.json()["id"]

    @classmethod
    def tearDownClass(cls):
        cls.client_cm.__exit__(None, None, None)
        try:
            os.unlink(_temp_db.name)
        except OSError:
            pass

    def _upload(self, filename: str, content: bytes, content_type: str = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"):
        return self.client.post(
            f"/api/batches/{self.batch_id}/upload-excel",
            files={"file": (filename, content, content_type)},
            headers=self.res_headers,
        )

    # ── Section 2: Excel Validation & Parsing ──────────────────────────────

    def test_excel_valid_xlsx_without_optional_columns(self):
        buf = io.BytesIO()
        pd.DataFrame([
            {"day_number": 5, "treatment_ratio": "control", "germ_count": 20, "root_length": 10.0, "shoot_height": 5.0},
            {"day_number": 5, "treatment_ratio": "50%", "germ_count": 18, "root_length": 9.0, "shoot_height": 4.5},
        ]).to_excel(buf, index=False, engine="openpyxl")
        res = self._upload("valid_no_opt.xlsx", buf.getvalue())
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.json()["records"]), 2)

    def test_excel_rejects_legacy_xls_extension(self):
        res = self._upload("legacy.xls", b"\xd0\xcf\x11\xe0dummy", "application/vnd.ms-excel")
        self.assertEqual(res.status_code, 400)

    def test_excel_rejects_renamed_non_excel_and_bad_signature(self):
        res = self._upload("renamed.xlsx", b"plain text masquerading as xlsx")
        self.assertEqual(res.status_code, 400)

    def test_excel_rejects_malformed_zip(self):
        res = self._upload("corrupt.xlsx", b"PK\x03\x04corrupted_zip_payload")
        self.assertEqual(res.status_code, 400)

    def test_excel_rejects_zip_bomb_high_compression_ratio(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("[Content_Types].xml", "<Types/>")
            zf.writestr("xl/workbook.xml", "<workbook/>")
            # 2 MB of zeros compresses to ~2 KB -> ratio > 100
            zf.writestr("xl/bloat.xml", b"\x00" * (2 * 1024 * 1024))
        res = self._upload("bomb.xlsx", buf.getvalue())
        self.assertEqual(res.status_code, 400)
        self.assertIn("compression ratio", res.json()["detail"].lower())

    def test_excel_rejects_excessive_zip_entries(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("[Content_Types].xml", "<Types/>")
            zf.writestr("xl/workbook.xml", "<workbook/>")
            for i in range(205):
                zf.writestr(f"xl/extra_{i}.xml", "<x/>")
        res = self._upload("many_entries.xlsx", buf.getvalue())
        self.assertEqual(res.status_code, 400)

    def test_excel_rejects_excessive_worksheet_dimensions(self):
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["day_number", "treatment_ratio", "germ_count", "root_length", "shoot_height"])
        # Write a cell at row 5050 without creating 5000 full rows to test sparse dimension guard
        ws.cell(row=5050, column=1, value=1)
        buf = io.BytesIO()
        wb.save(buf)
        res = self._upload("huge_rows.xlsx", buf.getvalue())
        self.assertEqual(res.status_code, 400)
        self.assertIn("rows", res.json()["detail"].lower())

    def test_excel_rejects_oversized_upload(self):
        oversized = b"PK\x03\x04" + b"0" * (settings.max_upload_size_bytes + 512)
        res = self._upload("too_big.xlsx", oversized)
        self.assertEqual(res.status_code, 413)

    # ── Section 3: Rate Limiter & Trusted Proxy Handling ───────────────────

    def test_rate_limiter_spoofed_xff_ignored_and_route_buckets_isolated(self):
        auth_rate_limiter.reset()
        orig_limit = settings.AUTH_RATE_LIMIT_PER_MINUTE
        orig_proxies = settings.TRUSTED_PROXIES
        settings.AUTH_RATE_LIMIT_PER_MINUTE = 2
        settings.TRUSTED_PROXIES = ""
        try:
            # Spoofing X-Forwarded-For must NOT bypass rate limiting when no trusted proxies are configured
            r1 = self.client.post("/api/auth/login", json={"username": "res1@test.com", "password": "wrong"}, headers={"X-Forwarded-For": "1.1.1.1"})
            r2 = self.client.post("/api/auth/login", json={"username": "res1@test.com", "password": "wrong"}, headers={"X-Forwarded-For": "2.2.2.2"})
            r3 = self.client.post("/api/auth/login", json={"username": "res1@test.com", "password": "wrong"}, headers={"X-Forwarded-For": "3.3.3.3"})
            self.assertEqual(r1.status_code, 401)
            self.assertEqual(r2.status_code, 401)
            self.assertEqual(r3.status_code, 429)
            self.assertIn("Retry-After", r3.headers)

            # Register bucket is separate from login bucket
            reg = self.client.post("/api/auth/register", json={"username": "bad", "password": "123"})
            self.assertEqual(reg.status_code, 422)

            # Reset clears buckets
            auth_rate_limiter.reset()
            r4 = self.client.post("/api/auth/login", json={"username": "res1@test.com", "password": "wrong"})
            self.assertEqual(r4.status_code, 401)
        finally:
            settings.AUTH_RATE_LIMIT_PER_MINUTE = orig_limit
            settings.TRUSTED_PROXIES = orig_proxies
            auth_rate_limiter.reset()

    def test_trusted_proxy_right_to_left_ip_resolution(self):
        req_untrusted = SimpleNamespace(
            client=SimpleNamespace(host="203.0.113.5"),
            headers={"x-forwarded-for": "198.51.100.99"},
        )
        self.assertEqual(get_client_ip(req_untrusted, trusted_proxies=["10.0.0.0/8"]), "203.0.113.5")

        # Client spoofs left-most hop (9.9.9.9), trusted edge proxy appends real IP (198.51.100.42) + internal hop (10.0.0.2)
        req_trusted = SimpleNamespace(
            client=SimpleNamespace(host="10.0.0.5"),
            headers={"x-forwarded-for": "9.9.9.9, 198.51.100.42, 10.0.0.2"},
        )
        self.assertEqual(get_client_ip(req_trusted, trusted_proxies=["10.0.0.0/8"]), "198.51.100.42")

    # ── Section 4: User Account Deactivation & Admin Protection ────────────

    def test_user_deactivation_reactivation_and_final_admin_guard(self):
        auth_rate_limiter.reset()
        # Register new researcher -> defaults to is_active=True
        reg = self.client.post("/api/auth/register", json={"username": "victim@test.com", "password": "UserPass123"})
        self.assertEqual(reg.status_code, 201)
        victim_id = reg.json()["id"]
        self.assertTrue(reg.json()["is_active"])

        victim_token = self.client.post(
            "/api/auth/login",
            json={"username": "victim@test.com", "password": "UserPass123"},
        ).json()["access_token"]
        victim_headers = {"Authorization": f"Bearer {victim_token}"}

        # Researcher cannot deactivate accounts
        self.assertEqual(
            self.client.patch(f"/api/auth/users/{victim_id}/deactivate", headers=self.res_headers).status_code,
            403,
        )

        # Admin deactivates victim
        deact = self.client.patch(f"/api/auth/users/{victim_id}/deactivate", headers=self.admin_headers)
        self.assertEqual(deact.status_code, 200)
        self.assertFalse(deact.json()["is_active"])

        # Inactive user cannot log in
        login_blocked = self.client.post("/api/auth/login", json={"username": "victim@test.com", "password": "UserPass123"})
        self.assertEqual(login_blocked.status_code, 403)

        # Existing JWT stops working immediately
        self.assertEqual(self.client.get("/api/auth/me", headers=victim_headers).status_code, 401)
        self.assertEqual(self.client.get("/api/batches/", headers=victim_headers).status_code, 401)

        # Admin reactivates victim
        react = self.client.patch(f"/api/auth/users/{victim_id}/activate", headers=self.admin_headers)
        self.assertEqual(react.status_code, 200)
        self.assertTrue(react.json()["is_active"])
        self.assertEqual(self.client.get("/api/auth/me", headers=victim_headers).status_code, 200)

        # Final active admin cannot be deactivated
        users = self.client.get("/api/auth/users", headers=self.admin_headers).json()
        admin_id = next(u["id"] for u in users if u["username"] == "sysadmin@test.com")
        for u in users:
            self.assertNotIn("hashed_password", u)
        self.assertEqual(
            self.client.patch(f"/api/auth/users/{admin_id}/deactivate", headers=self.admin_headers).status_code,
            400,
        )

    def test_alembic_0001_to_0002_preserves_existing_users_as_active(self):
        mig_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
        mig_db.close()
        try:
            env = os.environ.copy()
            env["DATABASE_URL"] = f"sqlite+aiosqlite:///{mig_db.name.replace(chr(92), '/')}"
            alembic_exe = os.path.join(backend_dir, "venv", "Scripts", "alembic.exe")

            r1 = subprocess.run([alembic_exe, "upgrade", "0001_initial_schema"], cwd=backend_dir, env=env, capture_output=True, text=True)
            self.assertEqual(r1.returncode, 0, r1.stderr)

            # Insert legacy user before 0002 migration
            import sqlite3
            conn = sqlite3.connect(mig_db.name)
            conn.execute("INSERT INTO users (username, hashed_password, role) VALUES ('legacy@test.com', 'hash', 'RESEARCHER')")
            conn.commit()
            conn.close()

            r2 = subprocess.run([alembic_exe, "upgrade", "head"], cwd=backend_dir, env=env, capture_output=True, text=True)
            self.assertEqual(r2.returncode, 0, r2.stderr)

            conn = sqlite3.connect(mig_db.name)
            row = conn.execute("SELECT is_active FROM users WHERE username = 'legacy@test.com'").fetchone()
            conn.close()
            self.assertEqual(row[0], 1)
        finally:
            try:
                os.unlink(mig_db.name)
            except OSError:
                pass

    def test_vercel_cors_preflight_and_login_flow(self):
        auth_rate_limiter.reset()
        vercel_origin = "https://biopytho-9oigsesgo-harshavardhan-patils-projects.vercel.app"

        # Preflight OPTIONS with ngrok-skip-browser-warning + Authorization + Content-Type
        preflight = self.client.options(
            "/api/auth/login",
            headers={
                "Origin": vercel_origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type,authorization,ngrok-skip-browser-warning",
            },
        )
        self.assertEqual(preflight.status_code, 200)
        self.assertEqual(preflight.headers.get("access-control-allow-origin"), vercel_origin)
        self.assertEqual(preflight.headers.get("access-control-allow-credentials"), "true")

        # Actual POST /api/auth/login + GET /api/auth/me from Vercel origin
        login_res = self.client.post(
            "/api/auth/login",
            json={"username": "res1@test.com", "password": "UserPass123"},
            headers={"Origin": vercel_origin},
        )
        self.assertEqual(login_res.status_code, 200)
        self.assertEqual(login_res.headers.get("access-control-allow-origin"), vercel_origin)
        token = login_res.json()["access_token"]

        me_res = self.client.get(
            "/api/auth/me",
            headers={"Origin": vercel_origin, "Authorization": f"Bearer {token}"},
        )
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.json()["username"], "res1@test.com")


if __name__ == "__main__":
    unittest.main()
