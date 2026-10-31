from core import audit, db, iso, ledger
from odds_feed import FANCY, MATCHES
from realtime import notify_user

SYSTEM = {"id": "system", "username": "auto-settle", "role": "super_admin"}


async def close_bet(b: dict, status: str, pnl: float, credit: float, result: str) -> bool:
    done = await db.bets.update_one({"id": b["id"], "status": "open"},
                                    {"$set": {"status": status, "pnl": round(pnl, 2), "settled_at": iso(), "result": result}})
    if done.modified_count == 0:
        return False
    await db.users.update_one({"id": b["user_id"]}, {"$inc": {"balance": round(credit, 2), "exposure": -b["liability"]}})
    if credit:
        await ledger(b["user_id"], "bet_won" if status == "won" else "bet_void", credit, b["id"], f"{b['match_name']} - {b['runner']} {status}")
    await notify_user(b["user_id"])
    return True


def outcome(b: dict, wins: bool):
    if wins:
        return "won", b["potential_profit"], b["liability"] + b["potential_profit"]
    return "lost", -b["liability"], 0.0


async def settle_match(match_id: str, winner, void: bool, actor: dict) -> int:
    m = await db.matches.find_one({"id": match_id}, {"_id": 0})
    if not m:
        raise ValueError("Market not found")
    if not void and winner not in m["runners"]:
        raise ValueError("Choose a valid winner")
    bets = await db.bets.find({"match_id": match_id, "status": "open", "market_type": {"$ne": "fancy"}}, {"_id": 0}).to_list(10000)
    for b in bets:
        if void:
            await close_bet(b, "void", 0.0, b["liability"], "VOID")
        else:
            status, pnl, credit = outcome(b, (b["runner"] == winner) == (b["side"] == "back"))
            await close_bet(b, status, pnl, credit, winner)
    result = "VOID" if void else winner
    await db.matches.update_one({"id": match_id}, {"$set": {"settled": True, "result": result, "settled_at": iso(), "settled_by": actor["username"]}})
    MATCHES.pop(match_id, None)
    await audit(actor, "market_settled", match_id, f"{m['name']} -> {result} ({len(bets)} bets)")
    return len(bets)


async def settle_fancy(fancy_id: str, result, void: bool, actor: dict) -> int:
    f = await db.fancy_markets.find_one({"id": fancy_id}, {"_id": 0})
    if not f or f["status"] == "settled":
        raise ValueError("Fancy market not found or already settled")
    bets = await db.bets.find({"fancy_id": fancy_id, "status": "open"}, {"_id": 0}).to_list(10000)
    for b in bets:
        if void:
            await close_bet(b, "void", 0.0, b["liability"], "VOID")
        else:
            wins = result >= b["line"] if b["side"] == "yes" else result < b["line"]
            status, pnl, credit = outcome(b, wins)
            await close_bet(b, status, pnl, credit, str(result))
    res = "VOID" if void else result
    await db.fancy_markets.update_one({"id": fancy_id}, {"$set": {"status": "settled", "result": res, "settled_at": iso()}})
    FANCY.pop(fancy_id, None)
    await audit(actor, "fancy_settled", fancy_id, f"{f['match_name']} / {f['name']} -> {res} ({len(bets)} bets)")
    return len(bets)
