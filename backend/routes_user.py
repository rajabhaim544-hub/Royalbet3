import re
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from core import BONUS_TYPES, cashable, current_user, db, iso, ledger, new_id, wallet_view
from odds_feed import MATCHES, SPORTS, snapshot
from realtime import notify_admins, notify_user
from storage import APP_NAME, put_object

router = APIRouter(prefix="/api")
ALLOWED_IMG = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
DEPOSIT_METHODS = {"bank", "crypto", "whatsapp"}
UPI_RE = re.compile(r"^upi_(\d{1,2})$")


def no_demo(user: dict):
    if user.get("is_demo"):
        raise HTTPException(403, "Demo account cannot use real wallet. Please register.")


@router.get("/")
async def root():
    return {"app": "Royalbet API", "ok": True}


@router.get("/sports")
async def sports():
    counts = {}
    for m in MATCHES.values():
        counts[m["sport"]] = counts.get(m["sport"], 0) + 1
    return [{"slug": s, "name": n, "count": counts.get(s, 0)} for s, n in SPORTS]


@router.get("/odds")
async def odds():
    return snapshot()


@router.get("/wallet")
async def wallet(user: dict = Depends(current_user)):
    return wallet_view(user)


@router.post("/wallet/deposit")
async def create_deposit(method: str = Form(...), amount: float = Form(...), reference: str = Form(""),
                         bonus_type: str = Form("none"), receipt: Optional[UploadFile] = File(None),
                         user: dict = Depends(current_user)):
    no_demo(user)
    cfg = await db.settings.find_one({"id": "payment"}, {"_id": 0}) or {}
    upi_snapshot = None
    upi_match = UPI_RE.match(method)
    if upi_match:
        opts = cfg.get("upi_options", [])
        idx = int(upi_match.group(1)) - 1
        if not 0 <= idx < len(opts):
            raise HTTPException(400, "Invalid deposit method")
        upi_snapshot = {"label": opts[idx].get("label"), "upi_id": opts[idx].get("upi_id")}
    elif method not in DEPOSIT_METHODS:
        raise HTTPException(400, "Invalid deposit method")
    if amount < cfg.get("min_deposit", 100) or amount > 1000000:
        raise HTTPException(400, f"Minimum deposit is {cfg.get('min_deposit', 100)}")
    if bonus_type not in BONUS_TYPES:
        raise HTTPException(400, "Invalid bonus type")
    reference = reference.strip()
    if method != "whatsapp" and len(reference) < 6:
        raise HTTPException(400, "Enter a valid UTR / reference / transaction hash")
    if reference and await db.deposits.find_one({"reference": reference, "status": {"$ne": "rejected"}}):
        raise HTTPException(400, "This reference was already submitted")
    receipt_path = None
    if receipt is not None and receipt.filename:
        if receipt.content_type not in ALLOWED_IMG:
            raise HTTPException(400, "Receipt must be JPG, PNG or WEBP")
        data = await receipt.read()
        if len(data) > 5 * 1024 * 1024:
            raise HTTPException(400, "Receipt must be under 5 MB")
        path = f"{APP_NAME}/receipts/{user['id']}/{uuid.uuid4()}.{ALLOWED_IMG[receipt.content_type]}"
        res = await run_in_threadpool(put_object, path, data, receipt.content_type)
        receipt_path = res["path"]
        await db.files.insert_one({"id": new_id(), "storage_path": receipt_path, "user_id": user["id"],
                                   "content_type": receipt.content_type, "is_deleted": False, "created_at": iso()})
    dep = {"id": new_id(), "user_id": user["id"], "username": user["username"], "method": method, "upi": upi_snapshot,
           "amount": round(amount, 2), "reference": reference, "bonus_type": bonus_type, "receipt_path": receipt_path,
           "receipt_content_type": receipt.content_type if receipt_path else None,
           "status": "pending", "reason": "", "created_at": iso(), "reviewed_at": None, "reviewed_by": None}
    await db.deposits.insert_one(dep)
    await notify_admins("deposit")
    dep.pop("_id", None)
    return dep


class AccountIn(BaseModel):
    type: str
    holder_name: str = ""
    bank_name: str = ""
    account_number: str = ""
    ifsc: str = ""
    network: str = ""
    address: str = ""


@router.get("/wallet/accounts")
async def list_accounts(user: dict = Depends(current_user)):
    return await db.payout_accounts.find({"user_id": user["id"], "deleted": False}, {"_id": 0}).to_list(50)


@router.post("/wallet/accounts")
async def add_account(body: AccountIn, user: dict = Depends(current_user)):
    no_demo(user)
    if body.type == "bank":
        if not (body.holder_name and body.bank_name and len(body.account_number) >= 6 and len(body.ifsc) == 11):
            raise HTTPException(400, "Fill holder name, bank, account number and 11-char IFSC")
    elif body.type == "crypto":
        if not (body.network and len(body.address) >= 20):
            raise HTTPException(400, "Enter network and a valid wallet address")
    else:
        raise HTTPException(400, "Invalid account type")
    acc = {"id": new_id(), "user_id": user["id"], **body.model_dump(), "ifsc": body.ifsc.upper(),
           "deleted": False, "created_at": iso()}
    await db.payout_accounts.insert_one(acc)
    acc.pop("_id", None)
    return acc


@router.delete("/wallet/accounts/{acc_id}")
async def remove_account(acc_id: str, user: dict = Depends(current_user)):
    res = await db.payout_accounts.update_one({"id": acc_id, "user_id": user["id"]}, {"$set": {"deleted": True}})
    if res.matched_count == 0:
        raise HTTPException(404, "Account not found")
    return {"ok": True}


class WithdrawIn(BaseModel):
    account_id: str
    amount: float = Field(gt=0)


@router.post("/wallet/withdraw")
async def create_withdraw(body: WithdrawIn, user: dict = Depends(current_user)):
    no_demo(user)
    cfg = await db.settings.find_one({"id": "payment"}, {"_id": 0}) or {}
    acc = await db.payout_accounts.find_one({"id": body.account_id, "user_id": user["id"], "deleted": False}, {"_id": 0})
    if not acc:
        raise HTTPException(404, "Select a linked account")
    if body.amount < cfg.get("min_withdraw", 500):
        raise HTTPException(400, f"Minimum withdrawal is {cfg.get('min_withdraw', 500)}")
    if body.amount > cashable(user):
        raise HTTPException(400, f"Amount exceeds cashable balance ({cashable(user)})")
    res = await db.users.update_one({"id": user["id"], "balance": {"$gte": body.amount}}, {"$inc": {"balance": -body.amount}})
    if res.modified_count == 0:
        raise HTTPException(400, "Insufficient balance")
    wd = {"id": new_id(), "user_id": user["id"], "username": user["username"], "method": acc["type"],
          "account": {k: acc.get(k) for k in ("holder_name", "bank_name", "account_number", "ifsc", "network", "address")},
          "amount": round(body.amount, 2), "status": "pending", "reason": "", "payout_ref": "",
          "cashable_at_request": cashable(user), "created_at": iso(), "reviewed_at": None, "reviewed_by": None}
    await db.withdrawals.insert_one(wd)
    await ledger(user["id"], "withdraw_request", -body.amount, wd["id"], f"{acc['type']} withdrawal on hold")
    await notify_admins("withdrawal")
    wd.pop("_id", None)
    return wd


class BetIn(BaseModel):
    match_id: str
    runner: str
    side: str
    odds: float
    stake: float = Field(gt=0)


@router.post("/bets")
async def place_bet(body: BetIn, user: dict = Depends(current_user)):
    m = MATCHES.get(body.match_id)
    if not m or m["status"] != "open":
        raise HTTPException(400, "Market is closed or suspended")
    runner = next((r for r in m["runners"] if r["name"] == body.runner), None)
    if not runner or body.side not in ("back", "lay"):
        raise HTTPException(400, "Invalid selection")
    if body.stake < 100 or body.stake > 500000:
        raise HTTPException(400, "Stake must be between 100 and 5,00,000")
    price = runner[body.side]
    if body.side == "back" and price < body.odds - 0.001:
        raise HTTPException(409, f"Odds changed to {price}. Please confirm again.")
    if body.side == "lay" and price > body.odds + 0.001:
        raise HTTPException(409, f"Odds changed to {price}. Please confirm again.")
    liability = round(body.stake if body.side == "back" else body.stake * (price - 1), 2)
    profit = round(body.stake * (price - 1) if body.side == "back" else body.stake, 2)
    res = await db.users.update_one({"id": user["id"], "balance": {"$gte": liability}},
                                    {"$inc": {"balance": -liability, "exposure": liability, "turnover_done": body.stake}})
    if res.modified_count == 0:
        raise HTTPException(400, "Insufficient balance")
    bet = {"id": new_id(), "user_id": user["id"], "username": user["username"], "match_id": m["id"],
           "match_name": m["name"], "sport": m["sport"], "league": m["league"], "runner": runner["name"],
           "side": body.side, "odds": price, "stake": round(body.stake, 2), "liability": liability,
           "potential_profit": profit, "status": "open", "pnl": 0.0, "is_demo": user.get("is_demo", False),
           "created_at": iso(), "settled_at": None}
    await db.bets.insert_one(bet)
    await ledger(user["id"], "bet_placed", -liability, bet["id"], f"{body.side.upper()} {runner['name']} @ {price}")
    await notify_user(user["id"])
    bet.pop("_id", None)
    return bet


@router.get("/bets")
async def my_bets(status: str = "all", user: dict = Depends(current_user)):
    q = {"user_id": user["id"]}
    if status == "open":
        q["status"] = "open"
    elif status == "settled":
        q["status"] = {"$in": ["won", "lost", "void"]}
    return await db.bets.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)


class StakeIn(BaseModel):
    stake_presets: List[int] = Field(min_length=1, max_length=8)


@router.put("/me/stakes")
async def set_stakes(body: StakeIn, user: dict = Depends(current_user)):
    vals = [v for v in body.stake_presets if 100 <= v <= 500000]
    if not vals:
        raise HTTPException(400, "Stakes must be between 100 and 5,00,000")
    await db.users.update_one({"id": user["id"]}, {"$set": {"stake_presets": vals}})
    return {"stake_presets": vals}


@router.get("/reports/{kind}")
async def reports(kind: str, user: dict = Depends(current_user)):
    uid = {"user_id": user["id"]}
    if kind == "deposits":
        return await db.deposits.find(uid, {"_id": 0, "receipt_path": 0}).sort("created_at", -1).to_list(500)
    if kind == "withdrawals":
        return await db.withdrawals.find(uid, {"_id": 0}).sort("created_at", -1).to_list(500)
    if kind == "transactions":
        return await db.transactions.find(uid, {"_id": 0}).sort("created_at", -1).to_list(1000)
    if kind == "statement":
        rows = await db.transactions.find({**uid, "type": {"$in": ["deposit", "withdraw_request", "withdraw_refund", "bonus", "admin_adjust"]}},
                                          {"_id": 0}).sort("created_at", -1).to_list(1000)
        return rows
    if kind == "pl":
        bets = await db.bets.find({**uid, "status": {"$in": ["won", "lost", "void"]}}, {"_id": 0}).sort("settled_at", -1).to_list(1000)
        return {"total": round(sum(b["pnl"] for b in bets), 2), "rows": bets}
    if kind == "turnover":
        bets = await db.bets.find(uid, {"_id": 0}).sort("created_at", -1).to_list(1000)
        return {"total": round(sum(b["stake"] for b in bets), 2), "rows": bets}
    if kind == "deposit-turnover":
        deps = await db.deposits.find({**uid, "status": "approved"}, {"_id": 0, "receipt_path": 0}).sort("created_at", -1).to_list(500)
        return {**wallet_view(user), "rows": deps}
    raise HTTPException(404, "Unknown report")
