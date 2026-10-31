# Admin login regression: success, normalization, wrong password, lockout (fake user only), user/demo login
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
ADMIN_U, ADMIN_P = "superadmin", "Royal@Admin2026"


@pytest.fixture
def s():
    return requests.Session()


class TestAdminLogin:
    def test_success(self, s):
        r = s.post(f"{BASE_URL}/api/admin/auth/login", json={"username": ADMIN_U, "password": ADMIN_P})
        assert r.status_code == 200, r.text
        d = r.json()
        assert isinstance(d["token"], str) and d["token"]
        assert d["admin"]["username"] == "superadmin"
        me = s.get(f"{BASE_URL}/api/admin/auth/me", headers={"Authorization": f"Bearer {d['token']}"})
        assert me.status_code == 200
        assert me.json()["username"] == "superadmin"

    def test_spaces_uppercase_normalized(self, s):
        r = s.post(f"{BASE_URL}/api/admin/auth/login", json={"username": "  SuperAdmin ", "password": ADMIN_P})
        assert r.status_code == 200, r.text
        assert r.json()["admin"]["username"] == "superadmin"

    def test_wrong_password_then_success_clears(self, s):
        r = s.post(f"{BASE_URL}/api/admin/auth/login", json={"username": ADMIN_U, "password": "nope-wrong"})
        assert r.status_code == 401
        assert r.json()["detail"] == "Wrong username or password"
        # successful login resets counter
        r = s.post(f"{BASE_URL}/api/admin/auth/login", json={"username": ADMIN_U, "password": ADMIN_P})
        assert r.status_code == 200

    def test_lockout_fake_username(self, s):
        fake = f"test_fake_{uuid.uuid4().hex[:6]}"
        codes = []
        for _ in range(5):
            codes.append(s.post(f"{BASE_URL}/api/admin/auth/login", json={"username": fake, "password": "x"}).status_code)
        assert codes == [401] * 5, codes
        r = s.post(f"{BASE_URL}/api/admin/auth/login", json={"username": fake, "password": "x"})
        assert r.status_code == 429
        assert "15 minutes" in r.json()["detail"]
        # uppercase variant of same fake name also locked
        r = s.post(f"{BASE_URL}/api/admin/auth/login", json={"username": f" {fake.upper()} ", "password": "x"})
        assert r.status_code == 429

    def test_superadmin_still_ok_after_fake_lockout(self, s):
        r = s.post(f"{BASE_URL}/api/admin/auth/login", json={"username": ADMIN_U, "password": ADMIN_P})
        assert r.status_code == 200


class TestUserLoginRegression:
    def test_demo_login(self, s):
        r = s.post(f"{BASE_URL}/api/auth/demo")
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["user"]["is_demo"] is True
        me = s.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": f"Bearer {d['token']}"})
        assert me.status_code == 200

    def test_user_login_wrong(self, s):
        r = s.post(f"{BASE_URL}/api/auth/login", json={"username": f"test_nouser_{uuid.uuid4().hex[:6]}", "password": "x"})
        assert r.status_code in (400, 401)
