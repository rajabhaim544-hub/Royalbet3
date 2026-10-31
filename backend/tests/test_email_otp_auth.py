# Email OTP auth tests: otp send / register / login (username+email) / forgot-password reset / admin users email
# Run serially: pytest tests/test_email_otp_auth.py -n 0  (classes share state; xdist loadscope splits RUN ids)
# NOTE: real emails are sent via Resend - sends kept minimal. Codes are overwritten directly in Mongo.
import os
import time
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
import pytest
import requests
from dotenv import dotenv_values
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL") or dotenv_values("/app/frontend/.env")["REACT_APP_BACKEND_URL"]
BASE_URL = BASE_URL.rstrip("/")
_env = dotenv_values("/app/backend/.env")
mdb = MongoClient(_env["MONGO_URL"])[_env["DB_NAME"]]

RUN = uuid.uuid4().hex[:6]
EMAIL_A = f"delivered+ta{RUN}@resend.dev"
EMAIL_B = f"delivered+tb{RUN}@resend.dev"
USER_A = f"test_a{RUN}"
PW_A = "TestPass1"
CODE = "123456"
HASH = bcrypt.hashpw(CODE.encode(), bcrypt.gensalt()).decode()


def set_code(email, purpose, **extra):
    r = mdb.otps.update_one({"email": email, "purpose": purpose}, {"$set": {"code_hash": HASH, "tries": 0, **extra}})
    return r.matched_count


def insert_fake_otp(email, purpose, **extra):
    # direct insert (no real email) for security tests
    t = datetime.now(timezone.utc)
    doc = {"email": email, "purpose": purpose, "code_hash": HASH, "tries": 0, "sent_at": t.isoformat(),
           "window_start": t.isoformat(), "count": 1, "expires_at": (t + timedelta(minutes=10)).isoformat()}
    doc.update(extra)
    mdb.otps.update_one({"email": email, "purpose": purpose}, {"$set": doc}, upsert=True)


def post(path, body, token=None):
    h = {"Authorization": f"Bearer {token}"} if token else {}
    return requests.post(f"{BASE_URL}/api{path}", json=body, headers=h, timeout=40)


@pytest.fixture(scope="module", autouse=True)
def cleanup():
    yield
    mdb.users.delete_many({"username": {"$regex": f"^test_.*{RUN}"}})
    mdb.otps.delete_many({"email": {"$regex": RUN}})
    mdb.login_attempts.delete_many({"key": {"$regex": RUN}})


state = {}


class TestOtpSend:
    def test_invalid_email(self):
        r = post("/auth/otp/send", {"email": "not-an-email", "purpose": "register"})
        assert r.status_code == 400 and "valid email" in r.json()["detail"]

    def test_invalid_purpose(self):
        r = post("/auth/otp/send", {"email": EMAIL_A, "purpose": "hack"})
        assert r.status_code == 400

    def test_send_register_real_email_A(self):
        r = post("/auth/otp/send", {"email": EMAIL_A.upper(), "purpose": "register"})  # upper -> normalized
        assert r.status_code == 200, r.text
        assert r.json() == {"sent": True}
        rec = mdb.otps.find_one({"email": EMAIL_A, "purpose": "register"})
        assert rec and rec["code_hash"] and rec["tries"] == 0

    def test_cooldown_429(self):
        r = post("/auth/otp/send", {"email": EMAIL_A, "purpose": "register"})
        assert r.status_code == 429 and "wait" in r.json()["detail"].lower()

    def test_already_registered_email(self):
        u = mdb.users.find_one({"email": {"$type": "string"}, "is_demo": False})
        if not u:
            pytest.skip("no registered user with email")
        r = post("/auth/otp/send", {"email": u["email"], "purpose": "register"})
        assert r.status_code == 400 and r.json()["detail"] == "This email is already registered. Please login."


class TestRegister:
    def base(self, **kw):
        b = {"username": USER_A, "email": EMAIL_A, "password": PW_A, "otp": CODE, "phone": "", "campaign_code": "ipl500"}
        b.update(kw)
        return b

    def test_wrong_code(self):
        assert set_code(EMAIL_A, "register") == 1
        r = post("/auth/register", self.base(otp="000000"))
        assert r.status_code == 400 and r.json()["detail"] == "Invalid or expired code"

    def test_bad_phone(self):
        r = post("/auth/register", self.base(phone="98765"))
        assert r.status_code == 400 and "country code" in r.json()["detail"]

    def test_bad_username(self):
        r = post("/auth/register", self.base(username="ab"))
        assert r.status_code == 400 and "Username" in r.json()["detail"]

    def test_duplicate_username(self):
        u = mdb.users.find_one({"is_demo": False})
        r = post("/auth/register", self.base(username=u["username"]))
        assert r.status_code == 400 and r.json()["detail"] == "Username already taken"

    def test_register_success(self):
        r = post("/auth/register", self.base(phone="+91 98765 43210"))
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["token"] and d["user"]["username"] == USER_A and d["user"]["email"] == EMAIL_A
        assert d["user"]["phone"] == "+919876543210" and d["user"]["campaign_code"] == "IPL500"
        assert d["user"]["is_demo"] is False
        state["token_a"] = d["token"]
        me = requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": f"Bearer {d['token']}"}).json()
        assert me["email"] == EMAIL_A
        # single-use: code hash removed
        assert "code_hash" not in mdb.otps.find_one({"email": EMAIL_A, "purpose": "register"})

    def test_code_single_use(self):
        # reuse same OTP for another account on same email record -> blocked
        r = post("/auth/register", self.base(username=f"test_c{RUN}"))
        assert r.status_code == 400  # Email already registered
        # simulate: other email whose code_hash was consumed
        e = f"delivered+tsu{RUN}@resend.dev"
        insert_fake_otp(e, "register")
        r1 = post("/auth/register", self.base(username=f"test_su{RUN}", email=e))
        assert r1.status_code == 200
        mdb.users.update_one({"email": e}, {"$set": {"email": f"x{RUN}@x.dev"}})  # free email
        r2 = post("/auth/register", self.base(username=f"test_su2{RUN}", email=e))
        assert r2.status_code == 400 and r2.json()["detail"] == "Invalid or expired code"


class TestOtpSecurity:
    def test_lockout_after_5_wrong(self):
        e = f"delivered+tlk{RUN}@resend.dev"
        insert_fake_otp(e, "register")
        for i in range(5):
            r = post("/auth/register", {"username": f"test_lk{RUN}", "email": e, "password": PW_A, "otp": "999999"})
            assert r.status_code == 400
        r = post("/auth/register", {"username": f"test_lk{RUN}", "email": e, "password": PW_A, "otp": CODE})
        assert r.status_code == 400 and r.json()["detail"] == "Invalid or expired code"

    def test_expired_code(self):
        e = f"delivered+tex{RUN}@resend.dev"
        past = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
        insert_fake_otp(e, "register", expires_at=past)
        r = post("/auth/register", {"username": f"test_ex{RUN}", "email": e, "password": PW_A, "otp": CODE})
        assert r.status_code == 400 and r.json()["detail"] == "Invalid or expired code"


class TestLogin:
    def test_login_username(self):
        r = post("/auth/login", {"username": USER_A.upper(), "password": PW_A})
        assert r.status_code == 200 and r.json()["user"]["username"] == USER_A

    def test_login_email(self):
        r = post("/auth/login", {"username": EMAIL_A, "password": PW_A})
        assert r.status_code == 200 and r.json()["user"]["email"] == EMAIL_A

    def test_login_wrong_pw(self):
        r = post("/auth/login", {"username": USER_A, "password": "nope123"})
        assert r.status_code == 401 and r.json()["detail"] == "Wrong username/email or password"


class TestReset:
    # FIX 1: enumeration - unregistered emails throttled identically, no code_hash stored
    def test_unregistered_throttled_same(self):
        e = f"nobody{RUN}@example.com"
        t0 = time.time()
        r = post("/auth/otp/send", {"email": e, "purpose": "reset"})
        state["unreg_t"] = time.time() - t0
        assert r.status_code == 200 and r.json() == {"sent": True}
        rec = mdb.otps.find_one({"email": e, "purpose": "reset"})
        assert rec is not None and "code_hash" not in rec and rec["count"] == 1
        r2 = post("/auth/otp/send", {"email": e, "purpose": "reset"})
        assert r2.status_code == 429, r2.text
        assert "code_hash" not in mdb.otps.find_one({"email": e, "purpose": "reset"})
        # reset attempt against unregistered email must fail generically
        bad = post("/auth/password/reset", {"email": e, "otp": CODE, "new_password": "NewPass9"})
        assert bad.status_code == 400 and bad.json()["detail"] == "Invalid or expired code"

    # FIX 1 + FIX 2 + FIX 3: registered reset, atomic single use, old JWT invalidated
    def test_reset_flow_real_email_A(self):
        old_token = state["token_a"]
        assert requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 200
        t0 = time.time()
        r = post("/auth/otp/send", {"email": EMAIL_A, "purpose": "reset"})
        state["reg_t"] = time.time() - t0
        assert r.status_code == 200 and r.json() == {"sent": True}
        r2 = post("/auth/otp/send", {"email": EMAIL_A, "purpose": "reset"})
        assert r2.status_code == 429
        assert set_code(EMAIL_A, "reset") == 1
        bad = post("/auth/password/reset", {"email": EMAIL_A, "otp": "000000", "new_password": "NewPass9"})
        assert bad.status_code == 400
        ok = post("/auth/password/reset", {"email": EMAIL_A, "otp": CODE, "new_password": "NewPass9"})
        assert ok.status_code == 200 and ok.json() == {"ok": True}
        me = requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": f"Bearer {old_token}"})
        assert me.status_code == 401, me.text
        assert post("/auth/login", {"username": USER_A, "password": PW_A}).status_code == 401
        lg = post("/auth/login", {"username": EMAIL_A, "password": "NewPass9"})
        assert lg.status_code == 200
        tok = lg.json()["token"]
        assert requests.get(f"{BASE_URL}/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 200
        state["token_a2"] = tok
        again = post("/auth/password/reset", {"email": EMAIL_A, "otp": CODE, "new_password": "Other99"})
        assert again.status_code == 400

    def test_reset_short_password(self):
        r = post("/auth/password/reset", {"email": EMAIL_A, "otp": CODE, "new_password": "abc"})
        assert r.status_code == 422

    def test_timing_similar(self):
        print(f"timing unregistered={state.get('unreg_t'):.3f}s registered={state.get('reg_t'):.3f}s")
        assert abs(state["reg_t"] - state["unreg_t"]) < 1.5


class TestChangePassword:
    # FIX 3: change-password returns new working token, old token 401
    def test_change_password_rotates_token(self):
        old = state["token_a2"]
        other = post("/auth/login", {"username": USER_A, "password": "NewPass9"}).json()["token"]
        wrong = post("/auth/change-password", {"old_password": "wrong", "new_password": "Pass777"}, old)
        assert wrong.status_code == 400
        r = post("/auth/change-password", {"old_password": "NewPass9", "new_password": "Pass777"}, old)
        assert r.status_code == 200 and r.json()["ok"] is True and r.json()["token"]
        new = r.json()["token"]
        h = lambda t: {"Authorization": f"Bearer {t}"}
        assert requests.get(f"{BASE_URL}/api/auth/me", headers=h(new)).status_code == 200
        assert requests.get(f"{BASE_URL}/api/auth/me", headers=h(old)).status_code == 401
        assert requests.get(f"{BASE_URL}/api/auth/me", headers=h(other)).status_code == 401
        assert post("/auth/login", {"username": USER_A, "password": "Pass777"}).status_code == 200


class TestAtomicOtp:
    # FIX 2: concurrent correct-code submissions -> exactly one consumes the code
    def test_concurrent_reset_single_use(self):
        from concurrent.futures import ThreadPoolExecutor
        insert_fake_otp(EMAIL_A, "reset")
        def go(i):
            return post("/auth/password/reset", {"email": EMAIL_A, "otp": CODE, "new_password": f"Conc{i}xx"}).status_code
        with ThreadPoolExecutor(8) as ex:
            codes = list(ex.map(go, range(8)))
        print("concurrent codes", codes)
        assert codes.count(200) == 1, codes


class TestAdmin:
    def test_admin_users_email_and_overview(self):
        r = post("/admin/auth/login", {"username": "superadmin", "password": "Royal@Admin2026"})
        assert r.status_code == 200
        h = {"Authorization": f"Bearer {r.json()['token']}"}
        rows = requests.get(f"{BASE_URL}/api/admin/users", params={"q": f"ta{RUN}@RESEND"}, headers=h).json()
        assert len(rows) == 1 and rows[0]["email"] == EMAIL_A and "password_hash" not in rows[0]
        ov = requests.get(f"{BASE_URL}/api/admin/overview", headers=h)
        if ov.status_code == 200:
            assert ov.json()["otp_mode"] == "email"
        cfg = requests.get(f"{BASE_URL}/api/config").json()
        assert cfg["otp_mode"] == "email"
