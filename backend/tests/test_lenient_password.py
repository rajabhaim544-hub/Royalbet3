# Lenient password matching (check_pw_lenient) for admin + user login: invisible chars, whitespace, fullwidth chars
import os
import uuid
import bcrypt
import pytest
import requests
from datetime import datetime, timezone
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
ADMIN_U, ADMIN_P = "superadmin", "Royal@Admin2026"
MONGO = MongoClient("mongodb://localhost:27017")["test_database"]


def admin_login(pw):
    return requests.post(f"{BASE_URL}/api/admin/auth/login", json={"username": ADMIN_U, "password": pw})


# Admin: variant passwords must succeed
@pytest.mark.parametrize("pw", [
    "Royal@Admin2026",
    "Royal@Admin2026 ",
    " Royal@Admin2026",
    "Royal@Admin2026\u200b",
    "Royal\uff20Admin2026",
    "\ufeffRoyal@Admin2026\u00ad",
    "Royal@Admin2026\n",
    "Royal@Ad\u200dmin2026",
])
def test_admin_variant_ok(pw):
    r = admin_login(pw)
    assert r.status_code == 200, f"{pw!r}: {r.text}"
    assert r.json()["admin"]["username"] == "superadmin"
    assert r.json()["token"]


# Admin: wrong passwords still 401 (each followed by a success to reset counter -> no lockout)
@pytest.mark.parametrize("pw", ["Royal@Admin2025", "royal@admin2026"])
def test_admin_wrong_401(pw):
    r = admin_login(pw)
    assert r.status_code == 401
    assert r.json()["detail"] == "Wrong username or password"
    assert admin_login(ADMIN_P).status_code == 200


# User login with real (non-demo) user seeded in Mongo
@pytest.fixture(scope="module")
def real_user():
    uname = f"test_len{uuid.uuid4().hex[:6]}"
    pw = "Secret@123"
    now = datetime.now(timezone.utc).isoformat()
    MONGO.users.insert_one({"id": str(uuid.uuid4()), "username": uname, "email": f"{uname}@example.com",
                            "password_hash": bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode(), "phone": None,
                            "campaign_code": "", "is_demo": False, "balance": 0.0, "exposure": 0.0, "bonus": 0.0,
                            "turnover_required": 0.0, "turnover_done": 0.0, "status": "active", "created_at": now, "last_login": now})
    yield uname, pw
    MONGO.users.delete_one({"username": uname})
    MONGO.login_attempts.delete_many({"key": {"$regex": f"^user:{uname}"}})


def user_login(ident, pw):
    return requests.post(f"{BASE_URL}/api/auth/login", json={"username": ident, "password": pw})


def test_user_exact(real_user):
    u, p = real_user
    r = user_login(u, p)
    assert r.status_code == 200, r.text
    assert r.json()["user"]["username"] == u
    me = requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": f"Bearer {r.json()['token']}"})
    assert me.status_code == 200 and me.json()["username"] == u


@pytest.mark.parametrize("variant", ["{} ", " {}", "{}\u200b", "FW"])
def test_user_variant_ok(real_user, variant):
    u, p = real_user
    pw = variant.format(p) if "{}" in variant else p.replace("@", "\uff20")
    r = user_login(u, pw)
    assert r.status_code == 200, f"{pw!r}: {r.text}"


def test_user_email_trailing_space(real_user):
    u, p = real_user
    r = user_login(f"{u}@example.com", p + " ")
    assert r.status_code == 200, r.text


def test_user_wrong_401(real_user):
    u, p = real_user
    r = user_login(u, "Secret@124")
    assert r.status_code == 401
    r = user_login(u, "secret@123")
    assert r.status_code == 401
    assert user_login(u, p).status_code == 200
