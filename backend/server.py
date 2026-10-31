import asyncio
import logging
import os

import socketio
from fastapi import FastAPI
from starlette.middleware.cors import CORSMiddleware

from autosettle import run_autosettle
from core import check_pw, client, db, hash_pw, iso, new_id
from odds_feed import run_feed
from realtime import sio
from routes_admin import router as admin_router
from routes_auth import router as auth_router
from routes_fancy import load_fancy, router as fancy_router
from routes_user import router as user_router
from scores import router as scores_router, run_scores
from storage import init_storage

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
logger = logging.getLogger(__name__)

fastapi_app = FastAPI(title="Royalbet API")
fastapi_app.include_router(auth_router)
fastapi_app.include_router(user_router)
fastapi_app.include_router(admin_router)
fastapi_app.include_router(fancy_router)
fastapi_app.include_router(scores_router)
fastapi_app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

DEFAULT_SETTINGS = {
    "id": "payment",
    "upi_options": [{"label": "Option 1", "upi_id": "royalbet.pay@upi", "payee_name": "Royalbet"},
                    {"label": "Option 2", "upi_id": "royalbet.collect@upi", "payee_name": "Royalbet"}],
    "bank": {"account_name": "Royalbet Payments", "bank_name": "Sample Bank", "account_number": "000000000000", "ifsc": "SMPL0000001"},
    "crypto": {"network": "USDT (TRC20)", "address": "TXsampleAddressReplaceInAdminSettings000"},
    "whatsapp_number": "+910000000000", "apk_url": "", "min_deposit": 100, "min_withdraw": 500,
}


@fastapi_app.on_event("startup")
async def startup():
    await db.users.create_index("username", unique=True)
    await db.users.create_index("id", unique=True)
    await db.admins.create_index("username", unique=True)
    await db.deposits.create_index([("status", 1), ("created_at", -1)])
    await db.bets.create_index([("match_id", 1), ("status", 1)])
    await db.transactions.create_index([("user_id", 1), ("created_at", -1)])
    uname = os.environ["ADMIN_USERNAME"].lower()
    existing = await db.admins.find_one({"username": uname})
    if not existing:
        await db.admins.insert_one({"id": new_id(), "username": uname, "password_hash": hash_pw(os.environ["ADMIN_PASSWORD"]),
                                    "role": "super_admin", "active": True, "created_at": iso()})
    elif not check_pw(os.environ["ADMIN_PASSWORD"], existing["password_hash"]) or not existing.get("active") or existing.get("role") != "super_admin":
        await db.admins.update_one({"username": uname}, {"$set": {"password_hash": hash_pw(os.environ["ADMIN_PASSWORD"]),
                                                                  "active": True, "role": "super_admin"}})
    if not await db.settings.find_one({"id": "payment"}):
        await db.settings.insert_one(dict(DEFAULT_SETTINGS))
    await db.bets.create_index("fancy_id")
    await load_fancy()
    await db.users.create_index("email", unique=True, partialFilterExpression={"email": {"$type": "string"}})
    await db.otps.create_index([("email", 1), ("purpose", 1)])
    try:
        init_storage()
    except Exception as exc:
        logger.error("Storage init failed: %s", exc)
    asyncio.create_task(run_feed(sio))
    asyncio.create_task(run_autosettle())
    asyncio.create_task(run_scores())


@fastapi_app.on_event("shutdown")
async def shutdown():
    client.close()


app = socketio.ASGIApp(sio, other_asgi_app=fastapi_app, socketio_path="/api/socket.io")
