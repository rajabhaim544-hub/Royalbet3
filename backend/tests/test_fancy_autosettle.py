"""Iteration 2: Fancy markets, auto-settle (pick_winner unit), OTP status, refactored manual settle, regressions."""
import os
import sys
import time
import random

import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

sys.path.insert(0, "/app/backend")
load_dotenv("/app/backend/.env")

BASE = None
with open("/app/frontend/.env") as f:
    for ln in f:
        if ln.startswith("REACT_APP_BACKEND_URL="):
            BASE = ln.split("=", 1)[1].strip().rstrip("/")
API = f"{BASE}/api"
RUN = f"{int(time.time())}{random.randint(100, 999)}"


def H(t):
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def s():
    return requests.Session()


@pytest.fixture(scope="module")
def admin(s):
    r = s.post(f"{API}/admin/auth/login", json={"username": "superadmin", "password": "Royal@Admin2026"})
    assert r.status_code == 200
    return r.json()["token"]


@pytest.fixture(scope="module")
def cricket_match(s):
    snap = s.get(f"{API}/odds").json()
    ms = [m for m in snap["matches"] if m["sport"] == "cricket"]
    if not ms:
        pytest.skip("no cricket match in feed")
    return ms[0]


def new_demo(s):
    r = s.post(f"{API}/auth/demo")
    assert r.status_code == 200
    return r.json()["token"]


def wallet(s, tok):
    return s.get(f"{API}/auth/me", headers=H(tok)).json()


def mk_fancy(s, admin, match_id, name, ln=45, ly=46, rn=100, ry=100, kind="session"):
    r = s.post(f"{API}/admin/fancy", headers=H(admin), json={"match_id": match_id, "name": name, "kind": kind,
               "line_no": ln, "line_yes": ly, "rate_no": rn, "rate_yes": ry})
    assert r.status_code == 200, r.text
    return r.json()


# ---- pick_winner unit tests ----
def test_pick_winner_unit():
    from autosettle import pick_winner
    ev = lambda a, b: {"scores": [{"name": "A", "score": a}, {"name": "B", "score": b}]}
    assert pick_winner(ev("180/5", "175/9"), ["A", "B"]) == "A"
    assert pick_winner(ev("2", "3"), ["A", "Draw", "B"]) == "B"
    assert pick_winner(ev("1", "1"), ["A", "Draw", "B"]) == "Draw"
    assert pick_winner(ev("150/10", "150/7"), ["A", "B"]) == "VOID"
    assert pick_winner(ev("250 & 120/3", "300"), ["A", "B"]) is None
    assert pick_winner({"scores": None}, ["A", "B"]) is None
    assert pick_winner(ev("", "3"), ["A", "B"]) is None
    assert pick_winner(ev("2", "1"), ["X", "Y"]) is None


# ---- OTP status ----
def test_dashboard_otp_mode(s, admin):
    d = s.get(f"{API}/admin/dashboard", headers=H(admin)).json()
    assert d["otp_mode"] == "test"
    assert "autosettle" in d
    print("otp_error:", d["otp_error"])


def test_register_test_mode(s):
    phone = f"+9188{RUN[-8:]}"
    r = s.post(f"{API}/auth/otp/send", json={"phone": phone, "channel": "sms"})
    assert r.status_code == 200 and r.json()["mode"] == "test"
    code = r.json()["test_code"]
    r = s.post(f"{API}/auth/register", json={"username": f"fz{RUN[-8:]}", "password": "pass1234", "phone": phone, "otp": code})
    assert r.status_code == 200, r.text
    assert r.json()["token"]


# ---- Fancy create validation ----
def test_fancy_create_validation(s, admin, cricket_match):
    snap = s.get(f"{API}/odds").json()
    non = next((m for m in snap["matches"] if m["sport"] != "cricket"), None)
    if non:
        r = s.post(f"{API}/admin/fancy", headers=H(admin), json={"match_id": non["id"], "name": "TEST_x", "line_no": 1, "line_yes": 2})
        assert r.status_code == 400
    r = s.post(f"{API}/admin/fancy", headers=H(admin), json={"match_id": cricket_match["id"], "name": "TEST_bad", "line_no": 50, "line_yes": 40})
    assert r.status_code == 400
    r = s.post(f"{API}/admin/fancy", headers=H(admin), json={"match_id": cricket_match["id"], "name": "TEST_bad", "kind": "x", "line_no": 1, "line_yes": 2})
    assert r.status_code == 400


def test_fancy_requires_finance(s, cricket_match):
    r = s.post(f"{API}/admin/fancy", json={"match_id": cricket_match["id"], "name": "TEST_noauth", "line_no": 1, "line_yes": 2})
    assert r.status_code in (401, 403)


# ---- Fancy full flow ----
def test_fancy_full_flow(s, admin, cricket_match):
    f = mk_fancy(s, admin, cricket_match["id"], f"TEST_6 Over Runs {RUN}")
    fid = f["id"]
    snap = s.get(f"{API}/odds").json()
    assert any(x["id"] == fid for x in snap["fancy"])
    act = s.get(f"{API}/admin/fancy?status=active", headers=H(admin)).json()
    assert any(x["id"] == fid for x in act)

    tok = new_demo(s)
    # YES bet
    r = s.post(f"{API}/bets/fancy", headers=H(tok), json={"fancy_id": fid, "side": "yes", "line": 46, "rate": 100, "stake": 500})
    assert r.status_code == 200, r.text
    b_yes = r.json()
    assert b_yes["liability"] == 500 and b_yes["potential_profit"] == 500 and b_yes["market_type"] == "fancy"
    # NO bet
    r = s.post(f"{API}/bets/fancy", headers=H(tok), json={"fancy_id": fid, "side": "no", "line": 45, "rate": 100, "stake": 500})
    assert r.status_code == 200, r.text
    w = wallet(s, tok)
    assert w["balance"] == 9000 and w["exposure"] == 1000

    # stake min
    r = s.post(f"{API}/bets/fancy", headers=H(tok), json={"fancy_id": fid, "side": "no", "line": 45, "rate": 100, "stake": 50})
    assert r.status_code == 400

    # line update -> old line 409
    r = s.patch(f"{API}/admin/fancy/{fid}", headers=H(admin), json={"line_no": 47, "line_yes": 48})
    assert r.status_code == 200 and r.json()["line_yes"] == 48
    r = s.post(f"{API}/bets/fancy", headers=H(tok), json={"fancy_id": fid, "side": "yes", "line": 46, "rate": 100, "stake": 500})
    assert r.status_code == 409
    snap = s.get(f"{API}/odds").json()
    assert next(x for x in snap["fancy"] if x["id"] == fid)["line_yes"] == 48
    # invalid patch
    r = s.patch(f"{API}/admin/fancy/{fid}", headers=H(admin), json={"line_yes": 10})
    assert r.status_code == 400

    # suspend
    r = s.patch(f"{API}/admin/fancy/{fid}", headers=H(admin), json={"status": "suspended"})
    assert r.status_code == 200
    r = s.post(f"{API}/bets/fancy", headers=H(tok), json={"fancy_id": fid, "side": "yes", "line": 48, "rate": 100, "stake": 500})
    assert r.status_code == 400
    r = s.patch(f"{API}/admin/fancy/{fid}", headers=H(admin), json={"status": "open"})
    assert r.status_code == 200
    # revert lines to 45/46
    s.patch(f"{API}/admin/fancy/{fid}", headers=H(admin), json={"line_no": 45, "line_yes": 46})

    # match-odds aggregation excludes fancy
    mk = s.get(f"{API}/admin/markets", headers=H(admin)).json()
    for m in mk:
        if m["id"] == cricket_match["id"]:
            print("cricket match has match-odds bets too:", m["open_bets"])

    # settle 46 -> yes (line 46) wins, no (line 45) loses
    r = s.post(f"{API}/admin/fancy/{fid}/settle", headers=H(admin), json={})
    assert r.status_code == 400
    r = s.post(f"{API}/admin/fancy/{fid}/settle", headers=H(admin), json={"result": 46})
    assert r.status_code == 200 and r.json()["settled_bets"] == 2
    w = wallet(s, tok)
    assert w["balance"] == 10000 and w["exposure"] == 0
    bets = {b["id"]: b for b in s.get(f"{API}/bets?status=settled", headers=H(tok)).json()}
    assert bets[b_yes["id"]]["status"] == "won" and bets[b_yes["id"]]["result"] == "46"
    nob = [b for b in bets.values() if b["side"] == "no"][0]
    assert nob["status"] == "lost" and nob["pnl"] == -500
    # double settle
    r = s.post(f"{API}/admin/fancy/{fid}/settle", headers=H(admin), json={"result": 46})
    assert r.status_code == 400
    settled = s.get(f"{API}/admin/fancy?status=settled", headers=H(admin)).json()
    assert any(x["id"] == fid and x["result"] == 46 for x in settled)
    snap = s.get(f"{API}/odds").json()
    assert not any(x["id"] == fid for x in snap["fancy"])


def test_fancy_no_rate_and_void(s, admin, cricket_match):
    f = mk_fancy(s, admin, cricket_match["id"], f"TEST_Over 7 Runs {RUN}", ln=8, ly=9, rn=120, ry=90, kind="over")
    tok = new_demo(s)
    r = s.post(f"{API}/bets/fancy", headers=H(tok), json={"fancy_id": f["id"], "side": "no", "line": 8, "rate": 120, "stake": 500})
    assert r.status_code == 200
    assert r.json()["liability"] == 600 and r.json()["potential_profit"] == 500
    r = s.post(f"{API}/bets/fancy", headers=H(tok), json={"fancy_id": f["id"], "side": "yes", "line": 9, "rate": 90, "stake": 500})
    assert r.json()["liability"] == 500 and r.json()["potential_profit"] == 450
    w = wallet(s, tok)
    assert w["balance"] == 8900 and w["exposure"] == 1100
    r = s.post(f"{API}/admin/fancy/{f['id']}/settle", headers=H(admin), json={"void": True})
    assert r.status_code == 200
    w = wallet(s, tok)
    assert w["balance"] == 10000 and w["exposure"] == 0
    bets = s.get(f"{API}/bets?status=settled", headers=H(tok)).json()
    assert all(b["status"] == "void" for b in bets)


def test_fancy_insufficient_balance(s, admin, cricket_match):
    f = mk_fancy(s, admin, cricket_match["id"], f"TEST_bal {RUN}")
    tok = new_demo(s)
    r = s.post(f"{API}/bets/fancy", headers=H(tok), json={"fancy_id": f["id"], "side": "yes", "line": 46, "rate": 100, "stake": 20000})
    assert r.status_code == 400
    s.post(f"{API}/admin/fancy/{f['id']}/settle", headers=H(admin), json={"void": True})


# ---- Manual match-odds settle via isolated TEST match (not destroying real feed matches) ----
def test_manual_settle_refactored(s, admin):
    tok = new_demo(s)
    me = wallet(s, tok)
    mc = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    mid = f"TEST_match_{RUN}"
    mc.matches.insert_one({"id": mid, "sport": "football", "league": "TEST", "name": "TEST A v TEST B",
                           "start_time": "2020-01-01T00:00:00+00:00", "source": "test", "runners": ["TEST A", "TEST B"], "settled": False})
    bid = f"TEST_bet_{RUN}"
    mc.bets.insert_one({"id": bid, "user_id": me["id"], "username": me["username"], "match_id": mid, "match_name": "TEST A v TEST B",
                        "sport": "football", "runner": "TEST A", "side": "back", "odds": 2.0, "stake": 100, "liability": 100,
                        "potential_profit": 100, "status": "open", "pnl": 0.0, "is_demo": True, "created_at": "2020", "settled_at": None})
    mc.users.update_one({"id": me["id"]}, {"$inc": {"balance": -100, "exposure": 100}})
    mk = s.get(f"{API}/admin/markets", headers=H(admin)).json()
    assert any(m["id"] == mid and m["open_bets"] == 1 for m in mk)
    r = s.post(f"{API}/admin/markets/{mid}/settle", headers=H(admin), json={"winner": "Nope"})
    assert r.status_code == 400
    r = s.post(f"{API}/admin/markets/{mid}/settle", headers=H(admin), json={"winner": "TEST A"})
    assert r.status_code == 200 and r.json()["settled_bets"] == 1
    w = wallet(s, tok)
    assert w["balance"] == 10100 and w["exposure"] == 0
    b = mc.bets.find_one({"id": bid})
    assert b["status"] == "won" and b["result"] == "TEST A"


# ---- Normal back bet on real feed (no settle; demo user) ----
def test_normal_back_bet(s):
    tok = new_demo(s)
    snap = s.get(f"{API}/odds").json()
    m = next(m for m in snap["matches"] if m["status"] == "open")
    rn = m["runners"][0]
    r = s.post(f"{API}/bets", headers=H(tok), json={"match_id": m["id"], "runner": rn["name"], "side": "lay", "odds": rn["lay"], "stake": 100})
    assert r.status_code == 200, r.text
    w = wallet(s, tok)
    assert abs(w["exposure"] - round(100 * (rn["lay"] - 1), 2)) < 0.02


# ---- Auto-settle trigger (single call to save credits) ----
def test_autosettle_run(s, admin):
    r = s.post(f"{API}/admin/autosettle/run", headers=H(admin))
    assert r.status_code == 200, r.text
    j = r.json()
    print("autosettle:", j)
    assert isinstance(j["settled"], int) and j["last_run"]
