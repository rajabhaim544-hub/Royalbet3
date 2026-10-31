import asyncio
import logging
import random
import re
import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Response
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from core import (BONUS_TYPES, check_pw, check_pw_lenient, current_admin, current_user, db, hash_pw, iso, make_token, new_id, now,
                  wallet_view)
from emailer import otp_email, send_email
from storage import get_object

log = logging.getLogger("auth")
router = APIRouter(prefix="/api")

PHONE_RE = re.compile(r"^\+[1-9]\d{7,14}$")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{4,20}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")
OTP_TTL_MIN = 10
OTP_COOLDOWN_SEC = 60
OTP_MAX_PER_HOUR = 5
OTP_MAX_TRIES = 5


def norm_email(e: str) -> str:
    e = e.strip().lower()
    if not EMAIL_RE.match(e) or len(e) > 120:
        raise HTTPException(400, "Enter a valid email address")
    return e


class OtpSendIn(BaseModel):
    email: str
    purpose: str = "register"


class RegisterIn(BaseModel):
    username: str
    email: str
    password: str = Field(min_length=6)
    otp: str
    phone: str = ""
    campaign_code: str = ""


class ResetIn(BaseModel):
    email: str
    otp: str
    new_password: str = Field(min_length=6)


class LoginIn(BaseModel):
    username: str
    password: str


class ChangePwIn(BaseModel):
    old_password: str
    new_password: str = Field(min_length=6)


def user_out(u: dict) -> dict:
    return {"id": u["id"], "username": u["username"], "email": u.get("email"), "phone": u.get("phone"), "is_demo": u.get("is_demo", False),
            "campaign_code": u.get("campaign_code", ""), "created_at": u.get("created_at"),
            "stake_presets": u.get("stake_presets", [100, 500, 1000, 5000, 10000, 25000]), **wallet_view(u)}


async def guard_attempts(key: str):
    rec = await db.login_attempts.find_one({"key": key}, {"_id": 0})
    if rec and rec.get("locked_until") and rec["locked_until"] > iso():
        raise HTTPException(429, "Too many failed attempts. Try again in 15 minutes.")


async def fail_attempt(key: str):
    rec = await db.login_attempts.find_one_and_update({"key": key}, {"$inc": {"count": 1}}, upsert=True, return_document=True)
    if rec and rec.get("count", 0) >= 5:
        await db.login_attempts.update_one({"key": key}, {"$set": {"count": 0, "locked_until": (now() + timedelta(minutes=15)).isoformat()}})


@router.post("/auth/otp/send")
async def otp_send(body: OtpSendIn):
    email = norm_email(body.email)
    if body.purpose not in ("register", "reset"):
        raise HTTPException(400, "Invalid request")
    exists = await db.users.find_one({"email": email}, {"_id": 0, "id": 1})
    if body.purpose == "register" and exists:
        raise HTTPException(400, "This email is already registered. Please login.")
    key = {"email": email, "purpose": body.purpose}
    rec = await db.otps.find_one(key, {"_id": 0})
    t = now()
    if rec and rec.get("sent_at") and (t - datetime.fromisoformat(rec["sent_at"])).total_seconds() < OTP_COOLDOWN_SEC:
        raise HTTPException(429, "Please wait a minute before requesting another code")
    window_start = rec.get("window_start") if rec else None
    count = rec.get("count", 0) if rec else 0
    if not window_start or (t - datetime.fromisoformat(window_start)).total_seconds() > 3600:
        window_start, count = t.isoformat(), 0
    if count >= OTP_MAX_PER_HOUR:
        raise HTTPException(429, "Too many codes requested. Try again in an hour.")
    bookkeeping = {**key, "tries": 0, "sent_at": t.isoformat(), "window_start": window_start, "count": count + 1,
                   "expires_at": (t + timedelta(minutes=OTP_TTL_MIN)).isoformat()}
    if body.purpose == "reset":
        if not exists:
            hash_pw(f"{secrets.randbelow(1000000):06d}")
            await db.otps.update_one(key, {"$set": bookkeeping, "$unset": {"code_hash": ""}}, upsert=True)
            return {"sent": True}
        code = f"{secrets.randbelow(1000000):06d}"
        await db.otps.update_one(key, {"$set": {**bookkeeping, "code_hash": hash_pw(code)}}, upsert=True)
        asyncio.create_task(_send_quiet(email, code, "reset"))
        return {"sent": True}
    code = f"{secrets.randbelow(1000000):06d}"
    subject, html = otp_email(code, body.purpose)
    await send_email(to=email, subject=subject, html=html)
    await db.otps.update_one(key, {"$set": {**bookkeeping, "code_hash": hash_pw(code)}}, upsert=True)
    return {"sent": True}


async def _send_quiet(email: str, code: str, purpose: str):
    try:
        subject, html = otp_email(code, purpose)
        await send_email(to=email, subject=subject, html=html)
    except Exception as exc:
        log.warning("background OTP email failed: %s", exc)


async def verify_otp(email: str, purpose: str, code: str) -> bool:
    key = {"email": email, "purpose": purpose}
    rec = await db.otps.find_one_and_update({**key, "code_hash": {"$exists": True}, "tries": {"$lt": OTP_MAX_TRIES},
                                             "expires_at": {"$gte": iso()}}, {"$inc": {"tries": 1}}, projection={"_id": 0})
    if not rec or not check_pw(code, rec["code_hash"]):
        return False
    used = await db.otps.update_one({**key, "code_hash": rec["code_hash"]}, {"$unset": {"code_hash": ""}})
    return used.modified_count == 1


@router.post("/auth/register")
async def register(body: RegisterIn):
    username = body.username.strip().lower()
    email = norm_email(body.email)
    phone = body.phone.replace(" ", "").strip()
    if not USERNAME_RE.match(username):
        raise HTTPException(400, "Username: 4-20 letters, numbers or underscore")
    if phone and not PHONE_RE.match(phone):
        raise HTTPException(400, "WhatsApp number must include country code, e.g. +919876543210")
    if await db.users.find_one({"username": username}):
        raise HTTPException(400, "Username already taken")
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already registered")
    if not await verify_otp(email, "register", body.otp.strip()):
        raise HTTPException(400, "Invalid or expired code")
    user = {"id": new_id(), "username": username, "email": email, "email_verified": True,
            "password_hash": hash_pw(body.password), "phone": phone or None,
            "campaign_code": body.campaign_code.strip().upper(), "is_demo": False,
            "balance": 0.0, "exposure": 0.0, "bonus": 0.0, "turnover_required": 0.0, "turnover_done": 0.0,
            "status": "active", "created_at": iso(), "last_login": iso()}
    await db.users.insert_one(user)
    return {"token": make_token(user["id"], "user"), "user": user_out(user)}


@router.post("/auth/password/reset")
async def reset_password(body: ResetIn):
    email = norm_email(body.email)
    if not await verify_otp(email, "reset", body.otp.strip()):
        raise HTTPException(400, "Invalid or expired code")
    user = await db.users.find_one_and_update({"email": email, "is_demo": False},
                                              {"$set": {"password_hash": hash_pw(body.new_password)}, "$inc": {"token_version": 1}})
    if not user:
        raise HTTPException(400, "Invalid or expired code")
    await db.login_attempts.delete_many({"key": {"$in": [f"user:{email}", f"user:{user['username']}"]}})
    return {"ok": True}


@router.post("/auth/login")
async def login(body: LoginIn):
    ident = body.username.strip().lower()
    key = f"user:{ident}"
    await guard_attempts(key)
    field = "email" if "@" in ident else "username"
    user = await db.users.find_one({field: ident, "is_demo": False})
    if not user or not check_pw_lenient(body.password, user["password_hash"]):
        await fail_attempt(key)
        raise HTTPException(401, "Wrong username/email or password")
    if user.get("status") == "blocked":
        raise HTTPException(403, "Account blocked. Contact support.")
    await db.login_attempts.delete_one({"key": key})
    await db.users.update_one({"id": user["id"]}, {"$set": {"last_login": iso()}})
    return {"token": make_token(user["id"], "user", user.get("token_version", 0)), "user": user_out(user)}


@router.post("/auth/demo")
async def demo_login():
    user = {"id": new_id(), "username": f"demo_{random.randint(10000, 99999)}", "password_hash": hash_pw(new_id()),
            "phone": None, "campaign_code": "", "is_demo": True, "balance": 10000.0, "exposure": 0.0, "bonus": 0.0,
            "turnover_required": 0.0, "turnover_done": 0.0, "status": "active", "created_at": iso(), "last_login": iso()}
    await db.users.insert_one(user)
    return {"token": make_token(user["id"], "user"), "user": user_out(user)}


@router.get("/auth/me")
async def me(user: dict = Depends(current_user)):
    return user_out(user)


@router.post("/auth/change-password")
async def change_password(body: ChangePwIn, user: dict = Depends(current_user)):
    full = await db.users.find_one({"id": user["id"]})
    if not check_pw(body.old_password, full["password_hash"]):
        raise HTTPException(400, "Current password is wrong")
    updated = await db.users.find_one_and_update({"id": user["id"]}, {"$set": {"password_hash": hash_pw(body.new_password)},
                                                 "$inc": {"token_version": 1}}, return_document=True)
    return {"ok": True, "token": make_token(user["id"], "user", updated["token_version"])}


@router.get("/config")
async def public_config():
    s = await db.settings.find_one({"id": "payment"}, {"_id": 0}) or {}
    upi = [{"label": o.get("label"), "upi_id": o.get("upi_id"), "payee_name": o.get("payee_name", ""),
            "qr_url": f"/api/upi-qr/{i}?v={o['qr_version']}" if o.get("qr_path") and o.get("qr_version") else None}
           for i, o in enumerate(s.get("upi_options", [])) if o]
    return {"bonus_types": [{"key": k, **v} for k, v in BONUS_TYPES.items()],
            "otp_mode": "email",
            "whatsapp_number": s.get("whatsapp_number", ""), "apk_url": s.get("apk_url", ""),
            "upi_options": upi, "bank": s.get("bank", {}), "crypto": s.get("crypto", {}),
            "min_deposit": s.get("min_deposit", 100), "min_withdraw": s.get("min_withdraw", 500)}


@router.get("/upi-qr/{idx}")
async def upi_qr_image(idx: int):
    s = await db.settings.find_one({"id": "payment"}, {"_id": 0}) or {}
    opts = s.get("upi_options", [])
    if idx < 0 or idx >= len(opts) or not opts[idx].get("qr_path"):
        raise HTTPException(404, "No QR image")
    data, ctype = await run_in_threadpool(get_object, opts[idx]["qr_path"])
    return Response(content=data, media_type=opts[idx].get("qr_type") or ctype,
                    headers={"Cache-Control": "public, max-age=86400"})


@router.post("/admin/auth/login")
async def admin_login(body: LoginIn):
    username = body.username.strip().lower()
    key = f"admin:{username}"
    await guard_attempts(key)
    admin = await db.admins.find_one({"username": username, "active": True})
    if not admin or not check_pw_lenient(body.password, admin["password_hash"]):
        await fail_attempt(key)
        raise HTTPException(401, "Wrong username or password")
    await db.login_attempts.delete_one({"key": key})
    await db.admins.update_one({"id": admin["id"]}, {"$set": {"last_login": iso()}})
    return {"token": make_token(admin["id"], "admin"),
            "admin": {"id": admin["id"], "username": admin["username"], "role": admin["role"]}}


@router.get("/admin/auth/me")
async def admin_me(admin: dict = Depends(current_admin)):
    return admin
