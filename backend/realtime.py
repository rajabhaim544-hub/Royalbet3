import socketio

from core import decode_token

sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins="*")


@sio.event
async def connect(sid, environ, auth):
    token = (auth or {}).get("token")
    if not token:
        return
    try:
        claims = decode_token(token)
    except Exception:
        return
    if claims.get("kind") == "user":
        await sio.enter_room(sid, f"user:{claims['sub']}")
    elif claims.get("kind") == "admin":
        await sio.enter_room(sid, "admins")


async def notify_user(user_id: str, event: str = "wallet"):
    await sio.emit(event, {}, room=f"user:{user_id}")


async def notify_admins(kind: str):
    await sio.emit("admin:update", {"kind": kind}, room="admins")
