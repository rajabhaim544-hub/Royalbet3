import asyncio
import logging
import os
from datetime import timedelta

import httpx

from core import db, now
from settlement import SYSTEM, settle_match

log = logging.getLogger("autosettle")
AUTO_SPORTS = ["cricket", "football"]
MIN_AGE_HOURS = {"cricket": 3, "football": 2}
STATUS = {"last_run": None, "last_settled": 0, "total_settled": 0, "waiting": 0, "error": None}


def pick_winner(ev: dict, runners: list):
    scores = ev.get("scores") or []
    if len(scores) != 2:
        return None
    vals = {}
    for s in scores:
        raw = str(s.get("score") or "").strip()
        if not raw or "&" in raw:
            return None
        try:
            vals[s["name"]] = int(raw.split("/")[0].strip())
        except ValueError:
            return None
    (a, va), (b, vb) = vals.items()
    if va == vb:
        return "Draw" if "Draw" in runners else "VOID"
    win = a if va > vb else b
    return win if win in runners else None


async def autosettle_once(http: httpx.AsyncClient, key: str) -> int:
    ids = await db.bets.distinct("match_id", {"status": "open", "market_type": {"$ne": "fancy"}})
    matches = await db.matches.find({"id": {"$in": ids}, "settled": False, "source": "live_api", "sport": {"$in": AUTO_SPORTS}},
                                    {"_id": 0}).to_list(1000)
    due = [m for m in matches if m.get("sport_key")
           and m["start_time"] <= (now() - timedelta(hours=MIN_AGE_HOURS[m["sport"]])).isoformat()]
    STATUS["waiting"] = len(matches)
    settled = 0
    by_key = {}
    for m in due:
        by_key.setdefault(m["sport_key"], []).append(m)
    for sport_key, items in by_key.items():
        r = await http.get(f"https://api.the-odds-api.com/v4/sports/{sport_key}/scores",
                           params={"apiKey": key, "daysFrom": 3}, timeout=20)
        if r.status_code != 200:
            STATUS["error"] = f"{sport_key}: HTTP {r.status_code}"
            continue
        events = {e["id"]: e for e in r.json()}
        for m in items:
            ev = events.get(m["id"])
            if not ev or not ev.get("completed"):
                continue
            winner = pick_winner(ev, m["runners"])
            if winner is None:
                continue
            await settle_match(m["id"], None if winner == "VOID" else winner, winner == "VOID", SYSTEM)
            settled += 1
    STATUS.update(last_run=now().isoformat(), last_settled=settled, total_settled=STATUS["total_settled"] + settled)
    await db.settings.update_one({"id": "autosettle"}, {"$set": {"id": "autosettle", **STATUS}}, upsert=True)
    return settled


async def load_status():
    saved = await db.settings.find_one({"id": "autosettle"}, {"_id": 0, "id": 0})
    if saved:
        STATUS.update(saved)


async def run_autosettle():
    await load_status()
    interval = int(os.environ.get("AUTO_SETTLE_SECONDS", "900"))
    async with httpx.AsyncClient() as http:
        while True:
            await asyncio.sleep(interval)
            key = os.environ.get("ODDS_API_KEY", "").strip()
            if not key:
                continue
            try:
                await autosettle_once(http, key)
                STATUS["error"] = None
            except Exception as exc:
                log.exception("auto-settle failed")
                STATUS["error"] = str(exc)[:200]
