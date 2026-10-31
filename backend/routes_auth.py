import logging
import os
import random
import re
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from core import (BONUS_TYPES, check_pw, current_admin, current_user, db, hash_pw, iso, make_token, new_id, now,
                  wallet_view)

log = logging.getLogger("auth")
router = APIRouter(prefix="/api")

PHONE_RE = re.compile(r"^\+[1-9]\d{7,14}$")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{4,20}$")


def twilio_ready():
    return all(os.environ.get(k) for k in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_VERIFY_SERVICE"))


TWILIO_CONFIG_ERRORS = {20003, 20404, 20008}
OTP_STATE = {"config_error": None}


def otp_live():
    return twilio_ready() and not OTP_STATE["config_error"]


def check_twilio():
    if not twilio_ready():
        return
    try:
        twilio_verify().fetch()
        OTP_STATE["config_error"] = None
    except Exception as exc:
        OTP_STATE["config_error"] = str(getattr(exc, "msg", exc))[:200]
        log.warning("Twilio config invalid, OTP falls back to test mode: %s", OTP_STATE["config_error"])


def twilio_verify():
    from twilio.rest import Client
    c = Client(os.environ["TWILIO_ACCOUNT_SID"], os.environ["TWILIO_AUTH_TOKEN"])
    return c.verify.v2.services(os.environ["TWILIO_VERIFY_SERVICE"])


class OtpSendIn(BaseModel):
    phone: str
    channel: str = "sms"


class RegisterIn(BaseModel):
    username: str
    password: str = Field(min_length=6)
    phone: str
    otp: str
    campaign_code: str = ""


class LoginIn(BaseModel):
    username: str
    password: str


class ChangePwIn(BaseModel):
    old_password: str
    new_password: str = Field(min_length=6)


def user_out(u: dict) -> dict:
    return {"id": u["id"], "username": u["username"], "phone": u.get("phone"), "is_demo": u.get("is_demo", False),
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
    if not PHONE_RE.match(body.phone):
        raise HTTPException(400, "Enter phone with country code, e.g. +919876543210")
    if body.channel not in ("sms", "whatsapp"):
        raise HTTPException(400, "Invalid channel")
    if await db.users.find_one({"phone": body.phone}):
        raise HTTPException(400, "This phone number is already registered")
    if twilio_ready() and not OTP_STATE["config_error"]:
        try:
            twilio_verify().verifications.create(to=body.phone, channel=body.channel)
            return {"sent": True, "channel": body.channel, "mode": "live"}
        except Exception as exc:
            log.warning("twilio send failed: %s", exc)
            if getattr(exc, "code", None) not in TWILIO_CONFIG_ERRORS:
                raise HTTPException(400, "Could not send OTP to this number. Check the number and try again.")
            OTP_STATE["config_error"] = str(getattr(exc, "msg", exc))[:200]
    code = f"{random.randint(0, 999999):06d}"
    await db.otps.update_one({"phone": body.phone}, {"$set": {"phone": body.phone, "code_hash": hash_pw(code),
                             "expires_at": (now() + timedelta(minutes=10)).isoformat()}}, upsert=True)
    return {"sent": True, "channel": body.channel, "mode": "test", "test_code": code}


async def verify_otp(phone: str, code: str) -> bool:
    if otp_live():
        try:
            return twilio_verify().verification_checks.create(to=phone, code=code).status == "approved"
        except Exception as exc:
            log.warning("twilio check failed: %s", exc)
            return False
    rec = await db.otps.find_one({"phone": phone}, {"_id": 0})
    if not rec or rec["expires_at"] < iso() or not check_pw(code, rec["code_hash"]):
        return False
    await db.otps.delete_one({"phone": phone})
    return True


@router.post("/auth/register")
async def register(body: RegisterIn):
    username = body.username.strip().lower()
    if not USERNAME_RE.match(username):
        raise HTTPException(400, "Username: 4-20 letters, numbers or underscore")
    if not PHONE_RE.match(body.phone):
        raise HTTPException(400, "Invalid phone number")
    if await db.users.find_one({"username": username}):
        raise HTTPException(400, "Username already taken")
    if await db.users.find_one({"phone": body.phone}):
        raise HTTPException(400, "Phone already registered")
    if not await verify_otp(body.phone, body.otp.strip()):
        raise HTTPException(400, "Invalid or expired OTP")
    user = {"id": new_id(), "username": username, "password_hash": hash_pw(body.password), "phone": body.phone,
            "phone_verified": True, "campaign_code": body.campaign_code.strip().upper(), "is_demo": False,
            "balance": 0.0, "exposure": 0.0, "bonus": 0.0, "turnover_required": 0.0, "turnover_done": 0.0,
            "status": "active", "created_at": iso(), "last_login": iso()}
    await db.users.insert_one(user)
    return {"token": make_token(user["id"], "user"), "user": user_out(user)}


@router.post("/auth/login")
async def login(body: LoginIn):
    username = body.username.strip().lower()
    key = f"user:{username}"
    await guard_attempts(key)
    user = await db.users.find_one({"username": username, "is_demo": False})
    if not user or not check_pw(body.password, user["password_hash"]):
        await fail_attempt(key)
        raise HTTPException(401, "Wrong username or password")
    if user.get("status") == "blocked":
        raise HTTPException(403, "Account blocked. Contact support.")
    await db.login_attempts.delete_one({"key": key})
    await db.users.update_one({"id": user["id"]}, {"$set": {"last_login": iso()}})
    return {"token": make_token(user["id"], "user"), "user": user_out(user)}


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
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_pw(body.new_password)}})
    return {"ok": True}


@router.get("/config")
async def public_config():
    s = await db.settings.find_one({"id": "payment"}, {"_id": 0}) or {}
    return {"bonus_types": [{"key": k, **v} for k, v in BONUS_TYPES.items()],
            "otp_mode": "live" if otp_live() else "test",
            "whatsapp_number": s.get("whatsapp_number", ""), "apk_url": s.get("apk_url", ""),
            "upi_options": s.get("upi_options", []), "bank": s.get("bank", {}), "crypto": s.get("crypto", {}),
            "min_deposit": s.get("min_deposit", 100), "min_withdraw": s.get("min_withdraw", 500)}


@router.post("/admin/auth/login")
async def admin_login(body: LoginIn):
    username = body.username.strip().lower()
    key = f"admin:{username}"
    await guard_attempts(key)
    admin = await db.admins.find_one({"username": username, "active": True})
    if not admin or not check_pw(body.password, admin["password_hash"]):
        await fail_attempt(key)
        raise HTTPException(401, "Wrong username or password")
    await db.login_attempts.delete_one({"key": key})
    await db.admins.update_one({"id": admin["id"]}, {"$set": {"last_login": iso()}})
    return {"token": make_token(admin["id"], "admin"),
            "admin": {"id": admin["id"], "username": admin["username"], "role": admin["role"]}}


@router.get("/admin/auth/me")
async def admin_me(admin: dict = Depends(current_admin)):
    return admin
