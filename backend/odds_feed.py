import asyncio
import logging
import os
import random
from datetime import datetime, timedelta, timezone

import httpx

from core import db, now

log = logging.getLogger("odds")

SPORTS = [
    ("cricket", "Cricket"), ("football", "Football"), ("tennis", "Tennis"), ("kabaddi", "Kabaddi"),
    ("basketball", "Basketball"), ("baseball", "Baseball"), ("greyhound", "Greyhound Racing"),
    ("horse-racing", "Horse Racing"), ("volleyball", "Volleyball"), ("darts", "Darts"), ("futsal", "Futsal"),
    ("table-tennis", "Table Tennis"), ("binary", "Binary"), ("politics", "Politics"), ("ice-hockey", "Ice Hockey"),
    ("mma", "MMA"), ("rugby", "Rugby"),
]
API_GROUP_MAP = {
    "Cricket": "cricket", "Soccer": "football", "Tennis": "tennis", "Basketball": "basketball",
    "Baseball": "baseball", "Ice Hockey": "ice-hockey", "Mixed Martial Arts": "mma",
    "Rugby League": "rugby", "Rugby Union": "rugby",
}
GROUP_PRIORITY = ["Cricket", "Soccer", "Tennis", "Basketball", "Ice Hockey", "Mixed Martial Arts", "Baseball", "Rugby Union", "Rugby League"]

MATCHES: dict = {}
FANCY: dict = {}
SCORES: dict = {}
STATE = {"source": "simulated", "last_fetch": None, "requests_remaining": None, "error": None}

SIM_FIXTURES = {
    "cricket": [("Indian T20 League", "Mumbai Strikers", "Chennai Kings"), ("Indian T20 League", "Delhi Capitals XI", "Kolkata Riders"),
                ("Test Series", "India", "Australia"), ("Big Bash", "Sydney Sixers", "Perth Scorchers")],
    "football": [("Premier League", "Arsenal", "Chelsea"), ("La Liga", "Real Madrid", "Barcelona"), ("Serie A", "Inter", "AC Milan")],
    "tennis": [("ATP Tour", "C. Alcaraz", "J. Sinner"), ("WTA Tour", "I. Swiatek", "A. Sabalenka")],
    "kabaddi": [("Pro Kabaddi", "Patna Pirates", "Bengal Warriors"), ("Pro Kabaddi", "Jaipur Panthers", "U Mumba")],
    "basketball": [("NBA", "LA Lakers", "Boston Celtics"), ("EuroLeague", "Real Madrid", "Olympiacos")],
    "baseball": [("MLB", "NY Yankees", "LA Dodgers")],
    "volleyball": [("Nations League", "Brazil", "Poland")],
    "darts": [("Premier League Darts", "L. Humphries", "L. Littler")],
    "futsal": [("Futsal Champions", "Barcelona Futsal", "Sporting CP")],
    "table-tennis": [("WTT Series", "Fan Zhendong", "Ma Long")],
    "ice-hockey": [("NHL", "Toronto Maple Leafs", "Edmonton Oilers")],
    "mma": [("UFC Fight Night", "I. Makhachev", "A. Volkanovski")],
    "rugby": [("Six Nations", "England", "France")],
}
RACES = {
    "horse-racing": ("Ascot 14:30", ["Golden Arrow", "Night Fury", "Royal Crest", "Desert Wind", "Silver Bolt", "Thunder Bay"]),
    "greyhound": ("Romford R4", ["Trap 1 Swift Jet", "Trap 2 Blue Flash", "Trap 3 Dark Star", "Trap 4 Rapid Ray", "Trap 5 Lucky Lad", "Trap 6 Iron Paw"]),
    "politics": ("General Election 2029 - Largest Party", ["Party A", "Party B", "Party C"]),
    "binary": ("NIFTY 50 above 24,500 at close", ["Yes", "No"]),
}


def _lay(back: float) -> float:
    return round(back + max(0.01, back * 0.02), 2)


def _runner(name, price):
    price = round(max(1.01, price), 2)
    return {"name": name, "back": price, "lay": _lay(price),
            "back_size": random.randint(500, 90000), "lay_size": random.randint(500, 90000)}


def _two_way(home, away, draw=False):
    p = random.uniform(1.4, 2.8)
    q = 1 / max(0.12, 1 - 1 / p - (0.27 if draw else 0)) * 0.95
    runners = [_runner(home, p), _runner(away, q)]
    if draw:
        runners.insert(1, _runner("The Draw", random.uniform(3.0, 4.2)))
    return runners


def build_simulated():
    items = {}
    t = now()
    for slug, fixtures in SIM_FIXTURES.items():
        for i, (league, home, away) in enumerate(fixtures):
            mid = f"sim-{slug}-{i}"
            in_play = i % 2 == 0
            items[mid] = {
                "id": mid, "sport": slug, "league": league, "name": f"{home} v {away}",
                "start_time": (t - timedelta(minutes=40) if in_play else t + timedelta(hours=2 + i * 3)).isoformat(),
                "in_play": in_play, "status": "open", "source": "simulated",
                "runners": _two_way(home, away, draw=slug in ("football", "futsal") or league == "Test Series"),
                "score": f"{random.randint(80, 190)}/{random.randint(1, 7)} ({random.randint(10, 19)}.{random.randint(0, 5)} ov)" if slug == "cricket" and in_play else None,
            }
    for slug, (title, names) in RACES.items():
        mid = f"sim-{slug}-0"
        items[mid] = {
            "id": mid, "sport": slug, "league": title.split(" - ")[0], "name": title,
            "start_time": (t + timedelta(minutes=25)).isoformat(), "in_play": slug == "binary",
            "status": "open", "source": "simulated",
            "runners": [_runner(n, random.uniform(1.8, 9.0)) for n in names], "score": None,
        }
    return items


def tick_simulated():
    changed = 0
    for m in MATCHES.values():
        if m["status"] != "open" or random.random() > (0.6 if m["in_play"] else 0.2):
            continue
        r = random.choice(m["runners"])
        r["back"] = round(min(50, max(1.01, r["back"] * random.uniform(0.96, 1.04))), 2)
        r["lay"] = _lay(r["back"])
        r["back_size"] = random.randint(500, 90000)
        r["lay_size"] = random.randint(500, 90000)
        changed += 1
    return changed


async def persist_matches():
    for m in MATCHES.values():
        await db.matches.update_one({"id": m["id"]}, {"$set": {
            "id": m["id"], "sport": m["sport"], "league": m["league"], "name": m["name"],
            "start_time": m["start_time"], "source": m["source"],
            "runners": [r["name"] for r in m["runners"]], "sport_key": m.get("sport_key"),
        }, "$setOnInsert": {"settled": False}}, upsert=True)


async def fetch_real(http: httpx.AsyncClient, key: str):
    max_sports = int(os.environ.get("ODDS_MAX_SPORTS", "6"))
    resp = await http.get("https://api.the-odds-api.com/v4/sports", params={"apiKey": key}, timeout=15)
    resp.raise_for_status()
    sports = [s for s in resp.json() if s.get("active") and not s.get("has_outrights") and s.get("group") in API_GROUP_MAP]
    sports.sort(key=lambda s: GROUP_PRIORITY.index(s["group"]) if s["group"] in GROUP_PRIORITY else 99)
    items = {}
    for s in sports[:max_sports]:
        r = await http.get(f"https://api.the-odds-api.com/v4/sports/{s['key']}/odds",
                           params={"apiKey": key, "regions": "eu", "markets": "h2h", "oddsFormat": "decimal"}, timeout=15)
        STATE["requests_remaining"] = r.headers.get("x-requests-remaining")
        if r.status_code != 200:
            continue
        for ev in r.json():
            best = {}
            for book in ev.get("bookmakers", []):
                for mk in book.get("markets", []):
                    for o in mk.get("outcomes", []):
                        best[o["name"]] = max(best.get(o["name"], 0), o["price"])
            if not best:
                continue
            start = datetime.fromisoformat(ev["commence_time"].replace("Z", "+00:00"))
            items[ev["id"]] = {
                "id": ev["id"], "sport": API_GROUP_MAP[s["group"]], "league": s["title"],
                "name": f"{ev['home_team']} v {ev['away_team']}", "start_time": start.isoformat(),
                "in_play": start <= datetime.now(timezone.utc), "status": "open", "source": "live_api", "sport_key": s["key"],
                "runners": [_runner(n, p) for n, p in best.items()], "score": None,
            }
    return items


async def settled_ids():
    return {d["id"] async for d in db.matches.find({"settled": True}, {"_id": 0, "id": 1})}


async def run_feed(sio):
    poll = int(os.environ.get("ODDS_POLL_SECONDS", "900"))
    last_real = None
    async with httpx.AsyncClient() as http:
        while True:
            key = os.environ.get("ODDS_API_KEY", "").strip()
            try:
                if key and (last_real is None or (now() - last_real).total_seconds() >= poll):
                    items = await fetch_real(http, key)
                    last_real = now()
                    STATE.update(source="live_api", last_fetch=last_real.isoformat(), error=None)
                    for mid, it in items.items():
                        if MATCHES.get(mid, {}).get("status") == "suspended":
                            it["status"] = "suspended"
                    MATCHES.clear()
                    MATCHES.update(items)
                    await persist_matches()
                elif not key and (STATE["source"] != "simulated" or not MATCHES):
                    MATCHES.clear()
                    MATCHES.update(build_simulated())
                    STATE.update(source="simulated", last_fetch=now().isoformat())
                    await persist_matches()
                elif not key:
                    tick_simulated()
                done = await settled_ids()
                for mid in list(MATCHES):
                    if mid in done:
                        MATCHES.pop(mid)
            except Exception as exc:
                log.exception("odds feed error")
                STATE["error"] = str(exc)[:200]
                last_real = now()
            await sio.emit("odds", snapshot())
            await asyncio.sleep(3)


def snapshot():
    fancy = [f for f in FANCY.values() if f["status"] != "settled"]
    return {"source": STATE["source"], "updated_at": now().isoformat(), "matches": list(MATCHES.values()), "fancy": fancy,
            "scores": {k: v for k, v in SCORES.items() if k in MATCHES}}
