from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from core import (BONUS_TYPES, ROLES, audit, cashable, current_admin, db, hash_pw, iso, ledger, new_id,
                  require_roles, wallet_view)
from odds_feed import MATCHES, STATE
from realtime import notify_admins, notify_user
from routes_auth import OTP_STATE, otp_live
from storage import get_object

router = APIRouter(prefix="/api/admin")
FINANCE = require_roles("super_admin", "finance_manager")
SUPER = require_roles("super_admin")
ANY = Depends(current_admin)
BONUS_TURNOVER_X = 3


class ReasonIn(BaseModel):
    reason: str = Field(min_length=3)


class PayoutIn(BaseModel):
    payout_ref: str = ""


def today_start():
    return datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()


async def _sum(coll, q, field="amount"):
    agg = await db[coll].aggregate([{"$match": q}, {"$group": {"_id": None, "t": {"$sum": f"${field}"}, "n": {"$sum": 1}}}]).to_list(1)
    return (round(agg[0]["t"], 2), agg[0]["n"]) if agg else (0, 0)


@router.get("/dashboard")
async def dashboard(admin: dict = ANY):
    real = {"is_demo": False}
    t0 = today_start()
    bal, users = await _sum("users", real, "balance")
    exp, _ = await _sum("users", real, "exposure")
    dep_today, dep_n = await _sum("deposits", {"status": "approved", "reviewed_at": {"$gte": t0}})
    wd_today, wd_n = await _sum("withdrawals", {"status": "approved", "reviewed_at": {"$gte": t0}})
    active_since = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    return {
        "platform_balance": bal, "platform_exposure": exp, "total_users": users,
        "active_users_24h": await db.users.count_documents({**real, "last_login": {"$gte": active_since}}),
        "new_users_today": await db.users.count_documents({**real, "created_at": {"$gte": t0}}),
        "deposits_today": dep_today, "deposits_today_count": dep_n,
        "withdrawals_today": wd_today, "withdrawals_today_count": wd_n,
        "pending_deposits": await db.deposits.count_documents({"status": "pending"}),
        "pending_withdrawals": await db.withdrawals.count_documents({"status": "pending"}),
        "open_bets": await db.bets.count_documents({"status": "open", "is_demo": False}),
        "odds_source": STATE["source"], "odds_error": STATE.get("error"), "odds_requests_remaining": STATE.get("requests_remaining"),
        "otp_mode": "live" if otp_live() else "test", "otp_error": OTP_STATE["config_error"],
    }


@router.get("/deposits")
async def list_deposits(status: str = "pending", admin: dict = ANY):
    q = {} if status == "all" else {"status": status}
    rows = await db.deposits.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)
    for r in rows:
        r["has_receipt"] = bool(r.pop("receipt_path", None))
    return rows


@router.get("/deposits/{dep_id}/receipt")
async def deposit_receipt(dep_id: str, admin: dict = ANY):
    dep = await db.deposits.find_one({"id": dep_id}, {"_id": 0})
    if not dep or not dep.get("receipt_path"):
        raise HTTPException(404, "No receipt")
    data, ctype = await run_in_threadpool(get_object, dep["receipt_path"])
    return Response(content=data, media_type=dep.get("receipt_content_type") or ctype)


@router.post("/deposits/{dep_id}/approve")
async def approve_deposit(dep_id: str, admin: dict = Depends(FINANCE)):
    dep = await db.deposits.find_one_and_update({"id": dep_id, "status": "pending"},
                                                {"$set": {"status": "approved", "reviewed_at": iso(), "reviewed_by": admin["username"]}})
    if not dep:
        raise HTTPException(400, "Deposit is not pending")
    bonus = round(dep["amount"] * BONUS_TYPES[dep.get("bonus_type", "none")]["pct"] / 100, 2)
    await db.users.update_one({"id": dep["user_id"]}, {"$inc": {"balance": dep["amount"] + bonus, "bonus": bonus,
                              "turnover_required": dep["amount"] + bonus * BONUS_TURNOVER_X}})
    await ledger(dep["user_id"], "deposit", dep["amount"], dep_id, f"{dep['method']} deposit approved")
    if bonus:
        await ledger(dep["user_id"], "bonus", bonus, dep_id, BONUS_TYPES[dep["bonus_type"]]["label"])
    await audit(admin, "deposit_approved", dep_id, f"{dep['username']} +{dep['amount']} bonus {bonus}")
    await notify_user(dep["user_id"])
    await notify_admins("deposit")
    return {"ok": True, "credited": dep["amount"], "bonus": bonus}


@router.post("/deposits/{dep_id}/reject")
async def reject_deposit(dep_id: str, body: ReasonIn, admin: dict = Depends(FINANCE)):
    dep = await db.deposits.find_one_and_update({"id": dep_id, "status": "pending"}, {"$set": {
        "status": "rejected", "reason": body.reason, "reviewed_at": iso(), "reviewed_by": admin["username"]}})
    if not dep:
        raise HTTPException(400, "Deposit is not pending")
    await audit(admin, "deposit_rejected", dep_id, f"{dep['username']} {dep['amount']}: {body.reason}")
    await notify_user(dep["user_id"])
    await notify_admins("deposit")
    return {"ok": True}


@router.get("/withdrawals")
async def list_withdrawals(status: str = "pending", admin: dict = ANY):
    q = {} if status == "all" else {"status": status}
    rows = await db.withdrawals.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)
    ids = list({r["user_id"] for r in rows})
    users = {u["id"]: u async for u in db.users.find({"id": {"$in": ids}}, {"_id": 0, "password_hash": 0})}
    for r in rows:
        u = users.get(r["user_id"], {})
        w = wallet_view(u) if u else {}
        r["user_wallet"] = w
        r["turnover_met"] = bool(u) and u.get("turnover_done", 0) >= u.get("turnover_required", 0)
    return rows


@router.post("/withdrawals/{wd_id}/approve")
async def approve_withdrawal(wd_id: str, body: PayoutIn, admin: dict = Depends(FINANCE)):
    wd = await db.withdrawals.find_one_and_update({"id": wd_id, "status": "pending"}, {"$set": {
        "status": "approved", "payout_ref": body.payout_ref, "reviewed_at": iso(), "reviewed_by": admin["username"]}})
    if not wd:
        raise HTTPException(400, "Withdrawal is not pending")
    await audit(admin, "withdrawal_paid", wd_id, f"{wd['username']} {wd['amount']} ref {body.payout_ref}")
    await notify_user(wd["user_id"])
    await notify_admins("withdrawal")
    return {"ok": True}


@router.post("/withdrawals/{wd_id}/reject")
async def reject_withdrawal(wd_id: str, body: ReasonIn, admin: dict = Depends(FINANCE)):
    wd = await db.withdrawals.find_one_and_update({"id": wd_id, "status": "pending"}, {"$set": {
        "status": "rejected", "reason": body.reason, "reviewed_at": iso(), "reviewed_by": admin["username"]}})
    if not wd:
        raise HTTPException(400, "Withdrawal is not pending")
    await db.users.update_one({"id": wd["user_id"]}, {"$inc": {"balance": wd["amount"]}})
    await ledger(wd["user_id"], "withdraw_refund", wd["amount"], wd_id, f"Refund: {body.reason}")
    await audit(admin, "withdrawal_refunded", wd_id, f"{wd['username']} {wd['amount']}: {body.reason}")
    await notify_user(wd["user_id"])
    await notify_admins("withdrawal")
    return {"ok": True}


@router.get("/users")
async def list_users(q: str = "", admin: dict = ANY):
    query = {"is_demo": False}
    if q:
        query["$or"] = [{"username": {"$regex": q.lower(), "$options": "i"}}, {"phone": {"$regex": q.replace("+", "\\+")}}]
    users = await db.users.find(query, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(500)
    return [{**u, "cashable": cashable(u)} for u in users]


class StatusIn(BaseModel):
    status: str


@router.post("/users/{user_id}/status")
async def set_user_status(user_id: str, body: StatusIn, admin: dict = Depends(require_roles("super_admin", "support_agent"))):
    if body.status not in ("active", "blocked"):
        raise HTTPException(400, "Invalid status")
    res = await db.users.update_one({"id": user_id}, {"$set": {"status": body.status}})
    if res.matched_count == 0:
        raise HTTPException(404, "User not found")
    await audit(admin, f"user_{body.status}", user_id)
    return {"ok": True}


class AdjustIn(BaseModel):
    amount: float
    note: str = Field(min_length=3)


@router.post("/users/{user_id}/adjust")
async def adjust_balance(user_id: str, body: AdjustIn, admin: dict = Depends(SUPER)):
    q = {"id": user_id}
    if body.amount < 0:
        q["balance"] = {"$gte": -body.amount}
    res = await db.users.update_one(q, {"$inc": {"balance": body.amount}})
    if res.modified_count == 0:
        raise HTTPException(400, "User not found or insufficient balance")
    await ledger(user_id, "admin_adjust", body.amount, admin["id"], body.note)
    await audit(admin, "balance_adjusted", user_id, f"{body.amount}: {body.note}")
    await notify_user(user_id)
    return {"ok": True}


@router.get("/markets")
async def markets_with_bets(admin: dict = Depends(FINANCE)):
    agg = await db.bets.aggregate([{"$match": {"status": "open"}}, {"$group": {
        "_id": "$match_id", "bets": {"$sum": 1}, "stake": {"$sum": "$stake"}, "liability": {"$sum": "$liability"}}}]).to_list(500)
    out = []
    for a in agg:
        m = await db.matches.find_one({"id": a["_id"]}, {"_id": 0}) or {"id": a["_id"], "name": a["_id"], "runners": []}
        live = MATCHES.get(a["_id"])
        out.append({**m, "open_bets": a["bets"], "total_stake": round(a["stake"], 2), "total_liability": round(a["liability"], 2),
                    "live_status": live["status"] if live else "closed"})
    return out


class SettleIn(BaseModel):
    winner: Optional[str] = None
    void: bool = False


@router.post("/markets/{match_id}/suspend")
async def suspend_market(match_id: str, admin: dict = Depends(FINANCE)):
    m = MATCHES.get(match_id)
    if not m:
        raise HTTPException(404, "Market not live")
    m["status"] = "suspended" if m["status"] == "open" else "open"
    await audit(admin, f"market_{m['status']}", match_id, m["name"])
    return {"status": m["status"]}


@router.post("/markets/{match_id}/settle")
async def settle_market(match_id: str, body: SettleIn, admin: dict = Depends(FINANCE)):
    m = await db.matches.find_one({"id": match_id}, {"_id": 0})
    if not m:
        raise HTTPException(404, "Market not found")
    if not body.void and body.winner not in m["runners"]:
        raise HTTPException(400, "Choose a valid winner")
    bets = await db.bets.find({"match_id": match_id, "status": "open"}, {"_id": 0}).to_list(10000)
    for b in bets:
        if body.void:
            status, pnl, credit = "void", 0.0, b["liability"]
        else:
            wins = (b["runner"] == body.winner) == (b["side"] == "back")
            status = "won" if wins else "lost"
            pnl = b["potential_profit"] if wins else -b["liability"]
            credit = b["liability"] + b["potential_profit"] if wins else 0.0
        done = await db.bets.update_one({"id": b["id"], "status": "open"},
                                        {"$set": {"status": status, "pnl": round(pnl, 2), "settled_at": iso(), "result": body.winner or "VOID"}})
        if done.modified_count == 0:
            continue
        await db.users.update_one({"id": b["user_id"]}, {"$inc": {"balance": round(credit, 2), "exposure": -b["liability"]}})
        if credit:
            await ledger(b["user_id"], "bet_won" if status == "won" else "bet_void", credit, b["id"], f"{b['match_name']} - {status}")
        await notify_user(b["user_id"])
    await db.matches.update_one({"id": match_id}, {"$set": {"settled": True, "result": body.winner or "VOID", "settled_at": iso()}})
    MATCHES.pop(match_id, None)
    await audit(admin, "market_settled", match_id, f"{m['name']} -> {body.winner or 'VOID'} ({len(bets)} bets)")
    return {"ok": True, "settled_bets": len(bets)}


@router.get("/transactions")
async def all_transactions(admin: dict = Depends(FINANCE)):
    rows = await db.transactions.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    names = {u["id"]: u["username"] async for u in db.users.find({"id": {"$in": list({r["user_id"] for r in rows})}}, {"_id": 0, "id": 1, "username": 1})}
    return [{**r, "username": names.get(r["user_id"], "?")} for r in rows]


@router.get("/audit-logs")
async def audit_logs(admin: dict = Depends(FINANCE)):
    return await db.audit_logs.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)


class StaffIn(BaseModel):
    username: str = Field(min_length=4)
    password: str = Field(min_length=8)
    role: str


@router.get("/staff")
async def list_staff(admin: dict = Depends(SUPER)):
    return await db.admins.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", 1).to_list(100)


@router.post("/staff")
async def create_staff(body: StaffIn, admin: dict = Depends(SUPER)):
    if body.role not in ROLES:
        raise HTTPException(400, "Invalid role")
    uname = body.username.strip().lower()
    if await db.admins.find_one({"username": uname}):
        raise HTTPException(400, "Username exists")
    doc = {"id": new_id(), "username": uname, "password_hash": hash_pw(body.password), "role": body.role,
           "active": True, "created_at": iso()}
    await db.admins.insert_one(doc)
    await audit(admin, "staff_created", doc["id"], f"{uname} as {body.role}")
    return {k: v for k, v in doc.items() if k not in ("_id", "password_hash")}


@router.post("/staff/{staff_id}/toggle")
async def toggle_staff(staff_id: str, admin: dict = Depends(SUPER)):
    if staff_id == admin["id"]:
        raise HTTPException(400, "You cannot deactivate yourself")
    s = await db.admins.find_one({"id": staff_id}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Not found")
    await db.admins.update_one({"id": staff_id}, {"$set": {"active": not s["active"]}})
    await audit(admin, "staff_toggled", staff_id, f"{s['username']} active={not s['active']}")
    return {"active": not s["active"]}


class UpiOpt(BaseModel):
    label: str
    upi_id: str
    payee_name: str = ""


class SettingsIn(BaseModel):
    upi_options: List[UpiOpt] = []
    bank: dict = {}
    crypto: dict = {}
    whatsapp_number: str = ""
    apk_url: str = ""
    min_deposit: float = 100
    min_withdraw: float = 500


@router.get("/settings")
async def get_settings(admin: dict = ANY):
    return await db.settings.find_one({"id": "payment"}, {"_id": 0}) or {}


@router.put("/settings")
async def put_settings(body: SettingsIn, admin: dict = Depends(SUPER)):
    await db.settings.update_one({"id": "payment"}, {"$set": {"id": "payment", **body.model_dump()}}, upsert=True)
    await audit(admin, "settings_updated", "payment")
    return {"ok": True}
