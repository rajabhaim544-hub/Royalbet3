from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from core import audit, current_user, db, iso, ledger, new_id, require_roles
from odds_feed import FANCY, MATCHES, snapshot
from realtime import notify_user, sio
from settlement import settle_fancy

router = APIRouter(prefix="/api")
FINANCE = require_roles("super_admin", "finance_manager")


class FancyIn(BaseModel):
    match_id: str
    name: str = Field(min_length=3)
    kind: str = "session"
    line_no: int = Field(ge=0)
    line_yes: int = Field(ge=0)
    rate_no: int = Field(default=100, ge=1, le=1000)
    rate_yes: int = Field(default=100, ge=1, le=1000)


class FancyUpdate(BaseModel):
    line_no: Optional[int] = Field(default=None, ge=0)
    line_yes: Optional[int] = Field(default=None, ge=0)
    rate_no: Optional[int] = Field(default=None, ge=1, le=1000)
    rate_yes: Optional[int] = Field(default=None, ge=1, le=1000)
    status: Optional[str] = None


class FancySettle(BaseModel):
    result: Optional[int] = Field(default=None, ge=0)
    void: bool = False


class FancyBetIn(BaseModel):
    fancy_id: str
    side: str
    line: int
    rate: int
    stake: float = Field(gt=0)


async def load_fancy():
    FANCY.clear()
    async for f in db.fancy_markets.find({"status": {"$ne": "settled"}}, {"_id": 0}):
        FANCY[f["id"]] = f


async def push():
    await sio.emit("odds", snapshot())


@router.get("/admin/fancy")
async def list_fancy(status: str = "active", admin: dict = Depends(FINANCE)):
    q = {"status": {"$ne": "settled"}} if status == "active" else {"status": "settled"}
    rows = await db.fancy_markets.find(q, {"_id": 0}).sort("created_at", -1).to_list(500)
    for r in rows:
        agg = await db.bets.aggregate([{"$match": {"fancy_id": r["id"], "status": "open"}},
                                       {"$group": {"_id": None, "n": {"$sum": 1}, "s": {"$sum": "$stake"}}}]).to_list(1)
        r["open_bets"], r["total_stake"] = (agg[0]["n"], round(agg[0]["s"], 2)) if agg else (0, 0)
    return rows


@router.post("/admin/fancy")
async def create_fancy(body: FancyIn, admin: dict = Depends(FINANCE)):
    m = MATCHES.get(body.match_id)
    if not m or m["sport"] != "cricket":
        raise HTTPException(400, "Pick a live cricket match")
    if body.kind not in ("session", "over"):
        raise HTTPException(400, "Invalid kind")
    if body.line_yes < body.line_no:
        raise HTTPException(400, "Yes line must be >= No line")
    f = {"id": new_id(), **body.model_dump(), "match_name": m["name"], "status": "open", "result": None, "created_at": iso()}
    await db.fancy_markets.insert_one(f)
    f.pop("_id", None)
    FANCY[f["id"]] = f
    await audit(admin, "fancy_created", f["id"], f"{m['name']} / {body.name} {body.line_no}-{body.line_yes}")
    await push()
    return f


@router.patch("/admin/fancy/{fid}")
async def update_fancy(fid: str, body: FancyUpdate, admin: dict = Depends(FINANCE)):
    f = FANCY.get(fid)
    if not f:
        raise HTTPException(404, "Fancy market not active")
    changes = {k: v for k, v in body.model_dump().items() if v is not None}
    if "status" in changes and changes["status"] not in ("open", "suspended"):
        raise HTTPException(400, "Invalid status")
    merged = {**f, **changes}
    if merged["line_yes"] < merged["line_no"]:
        raise HTTPException(400, "Yes line must be >= No line")
    await db.fancy_markets.update_one({"id": fid}, {"$set": changes})
    f.update(changes)
    await push()
    return f


@router.post("/admin/fancy/{fid}/settle")
async def settle_fancy_route(fid: str, body: FancySettle, admin: dict = Depends(FINANCE)):
    if not body.void and body.result is None:
        raise HTTPException(400, "Enter the actual result (runs)")
    try:
        n = await settle_fancy(fid, body.result, body.void, admin)
    except ValueError as e:
        raise HTTPException(400, str(e))
    await push()
    return {"ok": True, "settled_bets": n}


@router.post("/bets/fancy")
async def place_fancy_bet(body: FancyBetIn, user: dict = Depends(current_user)):
    f = FANCY.get(body.fancy_id)
    if not f or f["status"] != "open":
        raise HTTPException(400, "Market is suspended")
    parent = MATCHES.get(f["match_id"])
    if not parent or parent["status"] != "open":
        raise HTTPException(400, "Match is closed or suspended")
    if body.side not in ("yes", "no"):
        raise HTTPException(400, "Invalid side")
    line, rate = (f["line_yes"], f["rate_yes"]) if body.side == "yes" else (f["line_no"], f["rate_no"])
    if line != body.line or rate != body.rate:
        raise HTTPException(409, f"Line changed to {line} @ {rate}. Please confirm again.")
    if body.stake < 100 or body.stake > 500000:
        raise HTTPException(400, "Stake must be between 100 and 5,00,000")
    liability = round(body.stake if body.side == "yes" else body.stake * rate / 100, 2)
    profit = round(body.stake * rate / 100 if body.side == "yes" else body.stake, 2)
    res = await db.users.update_one({"id": user["id"], "balance": {"$gte": liability}},
                                    {"$inc": {"balance": -liability, "exposure": liability, "turnover_done": body.stake}})
    if res.modified_count == 0:
        raise HTTPException(400, "Insufficient balance")
    bet = {"id": new_id(), "user_id": user["id"], "username": user["username"], "market_type": "fancy", "fancy_id": f["id"],
           "match_id": f["match_id"], "match_name": f["match_name"], "sport": "cricket", "league": f["kind"],
           "runner": f["name"], "side": body.side, "line": line, "odds": rate, "stake": round(body.stake, 2),
           "liability": liability, "potential_profit": profit, "status": "open", "pnl": 0.0,
           "is_demo": user.get("is_demo", False), "created_at": iso(), "settled_at": None}
    await db.bets.insert_one(bet)
    await ledger(user["id"], "bet_placed", -liability, bet["id"], f"FANCY {body.side.upper()} {f['name']} {line} @ {rate}")
    await notify_user(user["id"])
    bet.pop("_id", None)
    return bet
