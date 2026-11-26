import io
import os
import sys
import tempfile
import unittest
from datetime import timedelta

import pandas as pd
from fastapi.testclient import TestClient

backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

# Use an isolated temporary SQLite database for integration tests
_temp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_temp_db.close()
os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_temp_db.name.replace(chr(92), '/')}"
os.environ["SECRET_KEY"] = "test-secret-key-for-biophyto-integration-suite-2026"

from main import app  # noqa: E402
from auth import create_access_token  # noqa: E402
from rate_limit import auth_rate_limiter  # noqa: E402
from config import settings  # noqa: E402


class TestBioPhytoAPIIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client_cm = TestClient(app)
        cls.client = cls.client_cm.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client_cm.__exit__(None, None, None)
        try:
            os.unlink(_temp_db.name)
        except OSError:
            pass

    def _make_excel_bytes(self, rows: list[dict]) -> bytes:
        buf = io.BytesIO()
        pd.DataFrame(rows).to_excel(buf, index=False, engine="openpyxl")
        return buf.getvalue()

    def test_01_health_and_readiness_and_security_headers(self):
        res = self.client.get("/api/hello")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["status"], "BioPhyto API Active")
        self.assertEqual(res.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(res.headers.get("x-frame-options"), "DENY")

        health_res = self.client.get("/health")
        self.assertEqual(health_res.status_code, 200)
        self.assertEqual(health_res.json()["status"], "ok")

        ready_res = self.client.get("/ready")
        self.assertEqual(ready_res.status_code, 200)
        self.assertEqual(ready_res.json()["database"], "connected")

    def test_02_unauthenticated_access_blocked(self):
        self.assertEqual(self.client.get("/api/batches").status_code, 401)
        self.assertEqual(self.client.post("/api/batches", json={"batch_code": "X", "plant_species": "Y"}).status_code, 401)
        self.assertEqual(self.client.get("/api/analysis/reports").status_code, 401)

    def test_03_auth_register_login_and_expired_token(self):
        # Weak password rejected
        bad_reg = self.client.post("/api/auth/register", json={"username": "user1@test.com", "password": "123"})
        self.assertEqual(bad_reg.status_code, 422)

        # Valid registration
        reg = self.client.post("/api/auth/register", json={"username": "user1@test.com", "password": "strongpassword1"})
        self.assertEqual(reg.status_code, 201)
        self.assertEqual(reg.json()["role"], "RESEARCHER")

        # Duplicate registration -> 409
        dup = self.client.post("/api/auth/register", json={"username": "user1@test.com", "password": "strongpassword1"})
        self.assertEqual(dup.status_code, 409)

        # Bad password -> 401
        bad_login = self.client.post("/api/auth/login", json={"username": "user1@test.com", "password": "wrong"})
        self.assertEqual(bad_login.status_code, 401)

        # Valid login
        login = self.client.post("/api/auth/login", json={"username": "user1@test.com", "password": "strongpassword1"})
        self.assertEqual(login.status_code, 200)
        token = login.json()["access_token"]

        me = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["username"], "user1@test.com")

        # Expired token -> 401
        expired = create_access_token({"sub": "user1@test.com", "role": "RESEARCHER"}, expires_delta=timedelta(minutes=-5))
        exp_res = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"})
        self.assertEqual(exp_res.status_code, 401)

    def test_04_full_e2e_workflow_and_ownership_isolation(self):
        # Register User A and User B
        self.client.post("/api/auth/register", json={"username": "alice@test.com", "password": "password123"})
        self.client.post("/api/auth/register", json={"username": "bob@test.com", "password": "password123"})

        token_a = self.client.post("/api/auth/login", json={"username": "alice@test.com", "password": "password123"}).json()["access_token"]
        token_b = self.client.post("/api/auth/login", json={"username": "bob@test.com", "password": "password123"}).json()["access_token"]
        headers_a = {"Authorization": f"Bearer {token_a}"}
        headers_b = {"Authorization": f"Bearer {token_b}"}

        # 1. Alice creates a batch
        create_res = self.client.post(
            "/api/batches/",
            json={"batch_code": "E2E-001", "plant_species": "Lactuca sativa", "start_date": "2026-11-20"},
            headers=headers_a,
        )
        self.assertEqual(create_res.status_code, 201)
        batch_id = create_res.json()["id"]

        # 2. Bob cannot access or modify Alice's batch
        self.assertEqual(self.client.get(f"/api/batches/{batch_id}", headers=headers_b).status_code, 403)
        self.assertEqual(self.client.put(f"/api/batches/{batch_id}", json={"plant_species": "Hacked"}, headers=headers_b).status_code, 403)
        self.assertEqual(self.client.delete(f"/api/batches/{batch_id}", headers=headers_b).status_code, 403)

        # 3. Alice updates batch metadata
        upd_res = self.client.put(
            f"/api/batches/{batch_id}",
            json={"notes": "Updated notes"},
            headers=headers_a,
        )
        self.assertEqual(upd_res.status_code, 200)
        self.assertEqual(upd_res.json()["notes"], "Updated notes")

        # 4. Excel validation tests
        # 4a. Reject non-Excel extension
        bad_ext = self.client.post(
            f"/api/batches/{batch_id}/upload-excel",
            files={"file": ("data.txt", b"hello", "text/plain")},
            headers=headers_a,
        )
        self.assertEqual(bad_ext.status_code, 400)

        # 4b. Reject negative root length
        neg_bytes = self._make_excel_bytes([
            {"day_number": 5, "treatment_ratio": "control", "germ_count": 20, "root_length": -2.0, "shoot_height": 3.0},
        ])
        neg_res = self.client.post(
            f"/api/batches/{batch_id}/upload-excel",
            files={"file": ("neg.xlsx", neg_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers=headers_a,
        )
        self.assertEqual(neg_res.status_code, 400)

        # 4c. Reject duplicate rows
        dup_bytes = self._make_excel_bytes([
            {"day_number": 5, "treatment_ratio": "control", "germ_count": 20, "root_length": 5.0, "shoot_height": 3.0},
            {"day_number": 5, "treatment_ratio": "control", "germ_count": 20, "root_length": 5.0, "shoot_height": 3.0},
        ])
        dup_res = self.client.post(
            f"/api/batches/{batch_id}/upload-excel",
            files={"file": ("dup.xlsx", dup_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers=headers_a,
        )
        self.assertEqual(dup_res.status_code, 400)

        # 4d. Valid multi-day, multi-concentration Excel upload
        valid_bytes = self._make_excel_bytes([
            {"day_number": 5, "treatment_ratio": "0", "germ_count": 20, "root_length": 10.0, "shoot_height": 5.0},
            {"day_number": 5, "treatment_ratio": "25%", "germ_count": 18, "root_length": 9.0, "shoot_height": 4.5},
            {"day_number": 5, "treatment_ratio": "50%", "germ_count": 16, "root_length": 8.0, "shoot_height": 4.0},
            {"day_number": 10, "treatment_ratio": "0", "germ_count": 20, "root_length": 12.0, "shoot_height": 6.0},
            {"day_number": 10, "treatment_ratio": "25%", "germ_count": 19, "root_length": 11.4, "shoot_height": 5.8},
            {"day_number": 10, "treatment_ratio": "50%", "germ_count": 18, "root_length": 10.8, "shoot_height": 5.4},
        ])
        ok_res = self.client.post(
            f"/api/batches/{batch_id}/upload-excel",
            files={"file": ("valid.xlsx", valid_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers=headers_a,
        )
        self.assertEqual(ok_res.status_code, 200)
        self.assertEqual(len(ok_res.json()["records"]), 6)

        # 5. Add chemical analysis & check compliance
        chem_res = self.client.post(
            "/api/batches/chemical",
            json={"batch_id": batch_id, "ph": 6.8, "ec": 2.1, "cn_ratio": 18.0, "chromium_mg_kg": 10.0, "ecoli_present": False, "salmonella_present": False},
            headers=headers_a,
        )
        self.assertEqual(chem_res.status_code, 201)
        comp_res = self.client.get(f"/api/analysis/{batch_id}/compliance", headers=headers_a)
        self.assertEqual(comp_res.status_code, 200)
        self.assertTrue(comp_res.json()["passed"])

        # 6. Calculate GI & verify saved report
        gi_res = self.client.post(f"/api/analysis/{batch_id}/calculate-gi", headers=headers_a)
        self.assertEqual(gi_res.status_code, 200)
        gi_data = gi_res.json()
        self.assertEqual(gi_data["verdict"], "MARGINAL")
        self.assertAlmostEqual(gi_data["gi_index"], 79.06, places=2)
        self.assertIsNotNone(gi_data["r_squared"])
        self.assertEqual(len(gi_data["day_breakdown"]), 4)

        # 7. Forecasts
        fg_res = self.client.get(f"/api/analysis/{batch_id}/forecast-growth?days_ahead=7", headers=headers_a)
        self.assertEqual(fg_res.status_code, 200)
        self.assertEqual(len(fg_res.json()["forecast"]), 7)

        # 8. Download PDF report
        pdf_res = self.client.get(f"/api/analysis/{batch_id}/certificate", headers=headers_a)
        self.assertEqual(pdf_res.status_code, 200)
        self.assertEqual(pdf_res.headers["content-type"], "application/pdf")
        self.assertTrue(pdf_res.content.startswith(b"%PDF-"))

        # 9. Retrieve reports later
        rep_res = self.client.get("/api/analysis/reports", headers=headers_a)
        self.assertEqual(rep_res.status_code, 200)
        self.assertEqual(len(rep_res.json()), 1)
        self.assertEqual(rep_res.json()[0]["batch_code"], "E2E-001")

        # 10. Delete batch safely
        del_res = self.client.delete(f"/api/batches/{batch_id}", headers=headers_a)
        self.assertEqual(del_res.status_code, 200)
        self.assertEqual(self.client.get(f"/api/batches/{batch_id}", headers=headers_a).status_code, 404)

    def test_05_password_complexity_admin_rbac_and_upload_security(self):
        auth_rate_limiter.reset()

        # Letters-only password rejected
        no_digit = self.client.post("/api/auth/register", json={"username": "nodigit@test.com", "password": "onlyletters"})
        self.assertEqual(no_digit.status_code, 422)

        # Digits-only password rejected
        no_letter = self.client.post("/api/auth/register", json={"username": "noletter@test.com", "password": "123456789"})
        self.assertEqual(no_letter.status_code, 422)

        # Researcher cannot access admin-only /api/auth/users
        token_a = self.client.post("/api/auth/login", json={"username": "alice@test.com", "password": "password123"}).json()["access_token"]
        self.assertEqual(self.client.get("/api/auth/users", headers={"Authorization": f"Bearer {token_a}"}).status_code, 403)

        # Admin token can access /api/auth/users without hashed_password exposure
        admin_token = create_access_token({"sub": "alice@test.com", "role": "ADMIN"})
        # Note: require_admin checks user.role from DB, so promote via direct SQL or verify researcher role enforcement
        # Verify forged ADMIN claim in JWT does NOT bypass DB role check!
        self.assertEqual(self.client.get("/api/auth/users", headers={"Authorization": f"Bearer {admin_token}"}).status_code, 403)

        # Magic-byte mismatch: .xlsx extension with plain text bytes -> 400
        batch = self.client.post(
            "/api/batches/",
            json={"batch_code": "SEC-001", "plant_species": "Lactuca sativa"},
            headers={"Authorization": f"Bearer {token_a}"},
        ).json()
        bad_sig = self.client.post(
            f"/api/batches/{batch['id']}/upload-excel",
            files={"file": ("fake.xlsx", b"NOT_AN_EXCEL_FILE", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers={"Authorization": f"Bearer {token_a}"},
        )
        self.assertEqual(bad_sig.status_code, 400)

        # Oversized upload -> 413
        oversized = b"PK\x03\x04" + b"0" * (settings.max_upload_size_bytes + 1024)
        too_big = self.client.post(
            f"/api/batches/{batch['id']}/upload-excel",
            files={"file": ("huge.xlsx", oversized, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
            headers={"Authorization": f"Bearer {token_a}"},
        )
        self.assertEqual(too_big.status_code, 413)

    def test_06_auth_rate_limiting(self):
        auth_rate_limiter.reset()
        orig_limit = settings.AUTH_RATE_LIMIT_PER_MINUTE
        settings.AUTH_RATE_LIMIT_PER_MINUTE = 3
        try:
            for _ in range(3):
                r = self.client.post("/api/auth/login", json={"username": "alice@test.com", "password": "wrong"})
                self.assertEqual(r.status_code, 401)
            blocked = self.client.post("/api/auth/login", json={"username": "alice@test.com", "password": "wrong"})
            self.assertEqual(blocked.status_code, 429)
            self.assertIn("Retry-After", blocked.headers)
        finally:
            settings.AUTH_RATE_LIMIT_PER_MINUTE = orig_limit
            auth_rate_limiter.reset()


if __name__ == "__main__":
    unittest.main()
