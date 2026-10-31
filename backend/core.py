import os
import unicodedata
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv(Path(__file__).parent / ".env")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]
JWT_SECRET = os.environ["JWT_SECRET"]

ROLES = ["super_admin", "finance_manager", "support_agent"]
BONUS_TYPES = {
    "none": {"label": "No Bonus", "pct": 0},
    "welcome": {"label": "Welcome Bonus 10%", "pct": 10},
    "reload": {"label": "Reload Bonus 5%", "pct": 5},
}


def now():
    return datetime.now(timezone.utc)


def iso():
    return now().isoformat()


def new_id():
    return str(uuid.uuid4())


def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def check_pw(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode(), hashed.encode())


_INVISIBLE = dict.fromkeys(map(ord, "\u200b\u200c\u200d\u2060\ufeff\u00ad"), None)


def check_pw_lenient(pw: str, hashed: str) -> bool:
    clean = unicodedata.normalize("NFKC", pw).translate(_INVISIBLE).strip()
    return check_pw(pw, hashed) or (clean != pw and check_pw(clean, hashed))


def make_token(sub: str, kind: str, tv: int = 0) -> str:
    payload = {"sub": sub, "kind": kind, "tv": tv, "exp": now() + timedelta(days=7)}
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Session expired, please login again")


def _bearer(request: Request) -> str:
    auth = request.headers.get("authorization", "")
    if not auth.lower().startswith("bearer "):
        raise HTTPException(401, "Not signed in")
    return auth[7:]


USER_PUBLIC = {"_id": 0, "password_hash": 0}


async def current_user(request: Request) -> dict:
    claims = decode_token(_bearer(request))
    if claims.get("kind") != "user":
        raise HTTPException(401, "Not signed in")
    user = await db.users.find_one({"id": claims["sub"]}, USER_PUBLIC)
    if not user:
        raise HTTPException(401, "Account not found")
    if claims.get("tv", 0) != user.get("token_version", 0):
        raise HTTPException(401, "Session expired, please login again")
    if user.get("status") == "blocked":
        raise HTTPException(403, "Account blocked. Contact support.")
    return user


async def current_admin(request: Request) -> dict:
    claims = decode_token(_bearer(request))
    if claims.get("kind") != "admin":
        raise HTTPException(401, "Admin login required")
    admin = await db.admins.find_one({"id": claims["sub"], "active": True}, {"_id": 0, "password_hash": 0})
    if not admin:
        raise HTTPException(401, "Admin not found")
    return admin


def require_roles(*roles):
    async def check(admin: dict = Depends(current_admin)):
        if admin["role"] not in roles:
            raise HTTPException(403, "Your role cannot perform this action")
        return admin
    return check


def cashable(user: dict) -> float:
    remaining = max(0.0, user.get("turnover_required", 0) - user.get("turnover_done", 0))
    return round(max(0.0, user.get("balance", 0) - remaining), 2)


async def ledger(user_id: str, kind: str, amount: float, ref: str = "", note: str = ""):
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "balance": 1})
    await db.transactions.insert_one({
        "id": new_id(), "user_id": user_id, "type": kind, "amount": round(amount, 2),
        "balance_after": round(user["balance"], 2), "ref": ref, "note": note, "created_at": iso(),
    })


async def audit(admin: dict, action: str, target: str, details: str = ""):
    await db.audit_logs.insert_one({
        "id": new_id(), "admin_id": admin["id"], "admin_username": admin["username"],
        "role": admin["role"], "action": action, "target": target, "details": details, "created_at": iso(),
    })


def wallet_view(user: dict) -> dict:
    return {
        "balance": round(user.get("balance", 0), 2),
        "exposure": round(user.get("exposure", 0), 2),
        "bonus": round(user.get("bonus", 0), 2),
        "cashable": cashable(user),
        "turnover_required": round(user.get("turnover_required", 0), 2),
        "turnover_done": round(user.get("turnover_done", 0), 2),
    }
