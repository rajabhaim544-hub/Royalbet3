# UPI ID / QR admin settings: upload/remove QR, validation, public config, role checks, deposit upi_N
import io
import os
import uuid
from datetime import datetime, timezone

import bcrypt
import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
MONGO = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))[os.environ.get("DB_NAME", "test_database")]
A = f"{BASE_URL}/api"

DEFAULT_UPI = [
    {"label": "Option 1", "upi_id": "royalbet.pay@upi", "payee_name": "Royalbet"},
    {"label": "Option 2", "upi_id": "royalbet.collect@upi", "payee_name": "Royalbet"},
]
# 1x1 PNG
PNG = bytes.fromhex("89504e470d0a1a0a0000000d4948445200000001000000010806000000"
                    "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082")


def H(t):
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def tok():
    r = requests.post(f"{A}/admin/auth/login", json={"username": "superadmin", "password": "Royal@Admin2026"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module", autouse=True)
def restore(tok):
    orig = requests.get(f"{A}/admin/settings", headers=H(tok)).json()
    yield
    body = {k: orig.get(k) for k in ("bank", "crypto", "whatsapp_number", "apk_url", "min_deposit", "min_withdraw")}
    body["upi_options"] = DEFAULT_UPI
    r = requests.put(f"{A}/admin/settings", json=body, headers=H(tok))
    assert r.status_code == 200


def put_upi(tok, opts):
    cur = requests.get(f"{A}/admin/settings", headers=H(tok)).json()
    cur.pop("id", None)
    cur["upi_options"] = opts
    return requests.put(f"{A}/admin/settings", json=cur, headers=H(tok))


@pytest.fixture(scope="module")
def staff_tokens(tok):
    toks = {}
    for role in ("finance_manager", "support_agent"):
        u = f"test_{role[:3]}{uuid.uuid4().hex[:5]}"
        r = requests.post(f"{A}/admin/staff", json={"username": u, "password": "Staff@12345", "role": role}, headers=H(tok))
        assert r.status_code == 200, r.text
        lr = requests.post(f"{A}/admin/auth/login", json={"username": u, "password": "Staff@12345"})
        assert lr.status_code == 200, lr.text
        toks[role] = (u, lr.json()["token"])
    yield toks
    for u, _ in toks.values():
        MONGO.admins.delete_one({"username": u})


@pytest.fixture(scope="module")
def user_tok():
    uname = f"test_upi{uuid.uuid4().hex[:6]}"
    now = datetime.now(timezone.utc).isoformat()
    MONGO.users.insert_one({"id": str(uuid.uuid4()), "username": uname, "email": f"{uname}@example.com",
                            "password_hash": bcrypt.hashpw(b"Secret@123", bcrypt.gensalt()).decode(), "phone": None,
                            "campaign_code": "", "is_demo": False, "balance": 0.0, "exposure": 0.0, "bonus": 0.0,
                            "turnover_required": 0.0, "turnover_done": 0.0, "status": "active", "created_at": now, "last_login": now})
    r = requests.post(f"{A}/auth/login", json={"username": uname, "password": "Secret@123"})
    assert r.status_code == 200, r.text
    yield r.json()["token"]
    MONGO.deposits.delete_many({"username": uname})
    MONGO.users.delete_one({"username": uname})


class TestUpiSettings:
    def test_update_upi_reflects_in_config(self, tok):
        r = put_upi(tok, [{"label": "Option 1", "upi_id": "TEST_new@okaxis", "payee_name": "TEST Payee"}, DEFAULT_UPI[1]])
        assert r.status_code == 200, r.text
        c = requests.get(f"{A}/config").json()
        assert c["upi_options"][0]["upi_id"] == "TEST_new@okaxis"
        assert c["upi_options"][0]["payee_name"] == "TEST Payee"
        assert c["upi_options"][0]["qr_url"] is None

    def test_upload_qr_public_and_config(self, tok):
        r = requests.post(f"{A}/admin/settings/upi-qr/0", files={"file": ("q.png", PNG, "image/png")}, headers=H(tok))
        assert r.status_code == 200, r.text
        v1 = r.json()["qr_version"]
        c = requests.get(f"{A}/config").json()
        assert c["upi_options"][0]["qr_url"].startswith("/api/upi-qr/0?v=")
        img = requests.get(f"{BASE_URL}{c['upi_options'][0]['qr_url']}")
        assert img.status_code == 200 and img.content == PNG
        assert img.headers["content-type"].startswith("image/png")
        # change QR -> new version
        r2 = requests.post(f"{A}/admin/settings/upi-qr/0", files={"file": ("q.jpg", PNG, "image/jpeg")}, headers=H(tok))
        assert r2.status_code == 200 and r2.json()["qr_version"] != v1

    def test_saving_other_settings_keeps_qr(self, tok):
        cur = requests.get(f"{A}/admin/settings", headers=H(tok)).json()
        cur.pop("id", None)
        cur["bank"] = {**cur.get("bank", {}), "bank_name": "TEST Bank"}
        assert requests.put(f"{A}/admin/settings", json=cur, headers=H(tok)).status_code == 200
        c = requests.get(f"{A}/config").json()
        assert c["upi_options"][0]["qr_url"] is not None
        assert c["bank"]["bank_name"] == "TEST Bank"

    def test_invalid_file_types(self, tok):
        r = requests.post(f"{A}/admin/settings/upi-qr/0", files={"file": ("a.txt", b"hello", "text/plain")}, headers=H(tok))
        assert r.status_code == 400 and r.json()["detail"] == "QR must be JPG, PNG or WEBP"
        r = requests.post(f"{A}/admin/settings/upi-qr/0", files={"file": ("a.pdf", b"%PDF-1.4", "application/pdf")}, headers=H(tok))
        assert r.status_code == 400

    def test_too_large(self, tok):
        big = PNG + b"0" * (3 * 1024 * 1024 + 10)
        r = requests.post(f"{A}/admin/settings/upi-qr/0", files={"file": ("b.png", big, "image/png")}, headers=H(tok))
        assert r.status_code == 400 and "3 MB" in r.json()["detail"]

    def test_upload_out_of_range(self, tok):
        r = requests.post(f"{A}/admin/settings/upi-qr/9", files={"file": ("q.png", PNG, "image/png")}, headers=H(tok))
        assert r.status_code == 404

    def test_remove_qr(self, tok):
        r = requests.delete(f"{A}/admin/settings/upi-qr/0", headers=H(tok))
        assert r.status_code == 200
        c = requests.get(f"{A}/config").json()
        assert c["upi_options"][0]["qr_url"] is None
        assert requests.get(f"{A}/upi-qr/0").status_code == 404

    def test_delete_out_of_range_does_not_corrupt(self, tok):
        r = requests.delete(f"{A}/admin/settings/upi-qr/5", headers=H(tok))
        n = len(MONGO.settings.find_one({"id": "payment"})["upi_options"])
        cfg = requests.get(f"{A}/config")
        # repair if corrupted, then assert
        if n != 2:
            put_upi(tok, DEFAULT_UPI)
        assert cfg.status_code == 200, f"/api/config broke after DELETE idx 5: {cfg.status_code}"
        assert n == 2, f"DELETE upi-qr/5 returned {r.status_code} and padded upi_options to {n}"
        assert r.status_code == 404
        assert requests.delete(f"{A}/admin/settings/upi-qr/-1", headers=H(tok)).status_code in (404, 422)

    def test_fake_png_magic_bytes(self, tok):
        r = requests.post(f"{A}/admin/settings/upi-qr/0", files={"file": ("fake.png", b"hello world text", "image/png")}, headers=H(tok))
        assert r.status_code == 400, r.text

    def test_put_ignores_arbitrary_qr_path(self, tok):
        assert put_upi(tok, DEFAULT_UPI).status_code == 200
        evil = [{**DEFAULT_UPI[0], "qr_path": "royalbet/receipts/x/evil.png", "qr_type": "image/png", "qr_version": "1"}, DEFAULT_UPI[1]]
        assert put_upi(tok, evil).status_code == 200
        s = MONGO.settings.find_one({"id": "payment"})
        assert s["upi_options"][0].get("qr_path") is None
        assert requests.get(f"{A}/config").json()["upi_options"][0]["qr_url"] is None
        assert requests.get(f"{A}/upi-qr/0").status_code == 404

    def test_qr_survives_reorder_and_removal(self, tok):
        three = DEFAULT_UPI + [{"label": "Option 3", "upi_id": "TEST_three@ybl", "payee_name": "R"}]
        assert put_upi(tok, three).status_code == 200
        r = requests.post(f"{A}/admin/settings/upi-qr/2", files={"file": ("q.png", PNG, "image/png")}, headers=H(tok))
        assert r.status_code == 200
        qp = r.json()["qr_path"]
        cur = requests.get(f"{A}/admin/settings", headers=H(tok)).json()
        opt3 = cur["upi_options"][2]
        # reorder: option3 first, drop option 1
        assert put_upi(tok, [opt3, cur["upi_options"][1]]).status_code == 200
        s = MONGO.settings.find_one({"id": "payment"})
        assert s["upi_options"][0]["qr_path"] == qp and s["upi_options"][0]["upi_id"] == "TEST_three@ybl"
        assert s["upi_options"][1].get("qr_path") is None
        img = requests.get(f"{A}/upi-qr/0")
        assert img.status_code == 200 and img.content == PNG

    def test_replaced_and_removed_files_marked_deleted(self, tok):
        assert put_upi(tok, DEFAULT_UPI).status_code == 200
        p1 = requests.post(f"{A}/admin/settings/upi-qr/1", files={"file": ("q.png", PNG, "image/png")}, headers=H(tok)).json()["qr_path"]
        assert MONGO.files.find_one({"storage_path": p1})["is_deleted"] is False
        p2 = requests.post(f"{A}/admin/settings/upi-qr/1", files={"file": ("q.png", PNG, "image/png")}, headers=H(tok)).json()["qr_path"]
        assert MONGO.files.find_one({"storage_path": p1})["is_deleted"] is True
        assert requests.delete(f"{A}/admin/settings/upi-qr/1", headers=H(tok)).status_code == 200
        assert MONGO.files.find_one({"storage_path": p2})["is_deleted"] is True

    def test_empty_upi_rejected(self, tok):
        r = put_upi(tok, DEFAULT_UPI + [{"label": "Option 3", "upi_id": "", "payee_name": ""}])
        assert r.status_code == 422

    def test_third_option_deposit(self, tok, user_tok):
        r = put_upi(tok, DEFAULT_UPI + [{"label": "Option 3", "upi_id": "TEST_third@ybl", "payee_name": "R"}])
        assert r.status_code == 200
        c = requests.get(f"{A}/config").json()
        assert len(c["upi_options"]) == 3 and c["upi_options"][2]["upi_id"] == "TEST_third@ybl"
        ok = requests.post(f"{A}/wallet/deposit", data={"method": "upi_2", "amount": "500",
                           "reference": f"TEST{uuid.uuid4().hex[:10]}", "bonus_type": "none"}, headers=H(user_tok))
        assert ok.status_code == 200, ok.text
        d = requests.post(f"{A}/wallet/deposit", data={"method": "upi_3", "amount": "500",
                          "reference": f"TEST{uuid.uuid4().hex[:10]}", "bonus_type": "none"}, headers=H(user_tok))
        assert d.status_code == 200, f"upi_3 deposit failed: {d.status_code} {d.text}"
        dep = d.json()
        assert dep["method"] == "upi_3" and dep["upi"] == {"label": "Option 3", "upi_id": "TEST_third@ybl"}
        # history + admin table carry snapshot
        hist = requests.get(f"{A}/reports/deposits", headers=H(user_tok)).json()
        h = next(x for x in hist if x["id"] == dep["id"])
        assert h["upi"]["upi_id"] == "TEST_third@ybl" and "receipt_path" not in h
        adm = requests.get(f"{A}/admin/deposits?status=pending", headers=H(tok)).json()
        a = next(x for x in adm if x["id"] == dep["id"])
        assert a["upi"]["label"] == "Option 3"
        # out-of-range methods
        for m in ("upi_4", "upi_0", "upi_99", "upi_x", "upi_100"):
            bad = requests.post(f"{A}/wallet/deposit", data={"method": m, "amount": "500",
                                "reference": f"TEST{uuid.uuid4().hex[:10]}", "bonus_type": "none"}, headers=H(user_tok))
            assert bad.status_code == 400 and bad.json()["detail"] == "Invalid deposit method", (m, bad.text)

    def test_remove_option(self, tok):
        assert put_upi(tok, DEFAULT_UPI).status_code == 200
        assert len(requests.get(f"{A}/config").json()["upi_options"]) == 2


class TestRoles:
    @pytest.mark.parametrize("role", ["finance_manager", "support_agent"])
    def test_staff_forbidden(self, staff_tokens, role):
        _, t = staff_tokens[role]
        assert requests.get(f"{A}/admin/settings", headers=H(t)).status_code == 200
        r = requests.post(f"{A}/admin/settings/upi-qr/0", files={"file": ("q.png", PNG, "image/png")}, headers=H(t))
        assert r.status_code == 403
        assert requests.delete(f"{A}/admin/settings/upi-qr/0", headers=H(t)).status_code == 403
        assert requests.put(f"{A}/admin/settings", json={"upi_options": DEFAULT_UPI}, headers=H(t)).status_code == 403

    def test_no_token(self):
        r = requests.post(f"{A}/admin/settings/upi-qr/0", files={"file": ("q.png", PNG, "image/png")})
        assert r.status_code in (401, 403)
