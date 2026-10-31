# Test helper: overwrite freshly-sent OTP codes for emails containing a marker with bcrypt('123456') (UI tests)
import sys
import time

import bcrypt
from dotenv import dotenv_values
from pymongo import MongoClient

marker = sys.argv[1]
secs = int(sys.argv[2]) if len(sys.argv) > 2 else 240
env = dotenv_values("/app/backend/.env")
db = MongoClient(env["MONGO_URL"])[env["DB_NAME"]]
H = bcrypt.hashpw(b"123456", bcrypt.gensalt()).decode()
seen = set()
end = time.time() + secs
while time.time() < end:
    for r in db.otps.find({"email": {"$regex": marker}}):
        k = (r["email"], r["purpose"], r.get("sent_at"))
        if k not in seen and r.get("code_hash"):
            db.otps.update_one({"_id": r["_id"]}, {"$set": {"code_hash": H}})
            seen.add(k)
            print("set", k, flush=True)
    time.sleep(0.3)
