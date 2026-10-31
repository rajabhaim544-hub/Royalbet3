import asyncio
import logging
import os
import re
from typing import List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from core import audit, db, iso, require_roles
from odds_feed import MATCHES, SCORES, snapshot
from realtime import sio

log = logging.getLogger("scores")
router = APIRouter(prefix="/api/admin")
FINANCE = require_roles("super_admin", "finance_manager")
SCORE_RE = re.compile(r"^\s*(\d+)(?:\s*/\s*(\d+))?(?:\s*\(?\s*(\d+(?:\.\d)?)\s*(?:ov|overs)?\s*\)?)?")
STATUS = {"last_run": None, "error": None, "credits_left": None}


def parse_score(raw: str) -> dict:
    raw = str(raw or "").strip()
    if "&" in raw:
        raw = raw.split("&")[-1]
    m = SCORE_RE.match(raw)
    if not m:
        return {"runs": None, "wickets": None, "overs": None, "raw": raw}
    return {"runs": int(m.group(1)), "wickets": int(m.group(2)) if m.group(2) else None,
            "overs": float(m.group(3)) if m.group(3) else None, "raw": raw}


async def save(mid: str, card: dict):
    SCORES[mid] = card
    await db.scores.update_one({"match_id": mid}, {"$set": card}, upsert=True)


async def load_scores():
    async for s in db.scores.find({}, {"_id": 0}):
        SCORES[s["match_id"]] = s


async def poll_once(http: httpx.AsyncClient, key: str):
    live = [m for m in MATCHES.values() if m["sport"] == "cricket" and m["in_play"] and m.get("sport_key")
            and SCORES.get(m["id"], {}).get("source") != "admin"]
    for sport_key in {m["sport_key"] for m in live}:
        r = await http.get(f"https://api.the-odds-api.com/v4/sports/{sport_key}/scores", params={"apiKey": key}, timeout=20)
        STATUS["credits_left"] = r.headers.get("x-requests-remaining")
        if r.status_code != 200:
            STATUS["error"] = f"{sport_key}: HTTP {r.status_code}"
            continue
        for ev in r.json():
            if ev["id"] not in MATCHES or not ev.get("scores"):
                continue
            innings = [{"team": s["name"], **parse_score(s.get("score"))} for s in ev["scores"]]
            prev = SCORES.get(ev["id"], {})
            await save(ev["id"], {"match_id": ev["id"], "source": "api", "updated_at": iso(), "innings": innings,
                                  "batting": prev.get("batting"), "target": prev.get("target"), "note": "",
                                  "completed": ev.get("completed", False)})
    STATUS["last_run"] = iso()


async def run_scores():
    await load_scores()
    interval = int(os.environ.get("SCORE_POLL_SECONDS", "300"))
    async with httpx.AsyncClient() as http:
        while True:
            await asyncio.sleep(interval)
            key = os.environ.get("ODDS_API_KEY", "").strip()
            if not key:
                continue
            try:
                await poll_once(http, key)
                STATUS["error"] = None
            except Exception as exc:
                log.exception("score poll failed")
                STATUS["error"] = str(exc)[:200]


class Innings(BaseModel):
    team: str
    runs: int = Field(ge=0)
    wickets: int = Field(ge=0, le=10)
    overs: float = Field(ge=0, le=450)


class ScoreIn(BaseModel):
    innings: List[Innings] = Field(min_length=1, max_length=4)
    batting: Optional[str] = None
    target: Optional[int] = Field(default=None, ge=1)
    note: str = ""


@router.get("/scores/{mid}")
async def get_score(mid: str, admin: dict = Depends(FINANCE)):
    return {"card": SCORES.get(mid), "status": STATUS}


@router.put("/scores/{mid}")
async def put_score(mid: str, body: ScoreIn, admin: dict = Depends(FINANCE)):
    m = MATCHES.get(mid)
    if not m or m["sport"] != "cricket":
        raise HTTPException(400, "Pick a live cricket match")
    for inn in body.innings:
        balls = round((inn.overs % 1) * 10)
        if balls > 5:
            raise HTTPException(400, "Overs must be like 17.3 (max 5 balls after the dot)")
    card = {"match_id": mid, "source": "admin", "updated_at": iso(), "innings": [i.model_dump() for i in body.innings],
            "batting": body.batting, "target": body.target, "note": body.note[:120], "completed": False}
    await save(mid, card)
    await sio.emit("odds", snapshot())
    return card


@router.delete("/scores/{mid}")
async def reset_score(mid: str, admin: dict = Depends(FINANCE)):
    SCORES.pop(mid, None)
    await db.scores.delete_one({"match_id": mid})
    await audit(admin, "score_auto", mid, "Scorecard returned to auto feed")
    await sio.emit("odds", snapshot())
    return {"ok": True}
