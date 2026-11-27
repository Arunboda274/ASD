"""OTP generation, storage, and verification utilities."""
import logging
import random
import string
from datetime import timedelta

from app.core.config import settings
from app.db.mongo import get_db
from app.db.schemas import utcnow

logger = logging.getLogger("neurovision.otp")


def generate_otp(length: int = 6) -> str:
    """Generate a numeric OTP of given length."""
    return "".join(random.choices(string.digits, k=length))


async def store_otp(email: str, purpose: str, otp: str) -> None:
    """Store OTP in database, replacing any existing OTP for same email+purpose."""
    db = get_db()
    now = utcnow()
    expires_at = now + timedelta(minutes=settings.OTP_EXPIRE_MINUTES)
    await db.otps.delete_many({"email": email, "purpose": purpose})
    await db.otps.insert_one({
        "email": email,
        "purpose": purpose,
        "otp_hash": _hash_otp(otp),
        "attempts": 0,
        "created_at": now,
        "expires_at": expires_at,
    })
    logger.info("OTP stored for email=%s purpose=%s expires_at=%s", email, purpose, expires_at)


async def verify_otp(email: str, purpose: str, otp: str) -> dict:
    """
    Verify OTP. Returns {"valid": True} on success.
    Returns {"valid": False, "reason": str} on failure.
    Increments attempt counter. Auto-deletes on success or max attempts.
    """
    db = get_db()
    record = await db.otps.find_one({"email": email, "purpose": purpose})
    if not record:
        return {"valid": False, "reason": "No OTP found. Please request a new one."}

    now = utcnow()
    if now > record["expires_at"]:
        await db.otps.delete_one({"_id": record["_id"]})
        return {"valid": False, "reason": "OTP has expired. Please request a new one."}

    if record["attempts"] >= settings.OTP_MAX_ATTEMPTS:
        await db.otps.delete_one({"_id": record["_id"]})
        return {"valid": False, "reason": "Too many attempts. Please request a new OTP."}

    if not _verify_otp_hash(otp, record["otp_hash"]):
        await db.otps.update_one({"_id": record["_id"]}, {"$inc": {"attempts": 1}})
        remaining = settings.OTP_MAX_ATTEMPTS - record["attempts"] - 1
        return {"valid": False, "reason": f"Invalid OTP. {remaining} attempts remaining."}

    # Success - delete OTP
    await db.otps.delete_one({"_id": record["_id"]})
    return {"valid": True}


async def delete_otp(email: str, purpose: str) -> None:
    """Delete OTP for given email and purpose."""
    db = get_db()
    await db.otps.delete_many({"email": email, "purpose": purpose})


def _hash_otp(otp: str) -> str:
    """Hash OTP for secure storage using pbkdf2."""
    import hashlib
    import os
    salt = os.urandom(16).hex()
    hashed = hashlib.pbkdf2_hmac("sha256", otp.encode(), salt.encode(), 100000).hex()
    return f"{salt}${hashed}"


def _verify_otp_hash(otp: str, stored_hash: str) -> bool:
    """Verify OTP against stored hash."""
    import hashlib
    try:
        salt, hashed = stored_hash.split("$", 1)
        computed = hashlib.pbkdf2_hmac("sha256", otp.encode(), salt.encode(), 100000).hex()
        return computed == hashed
    except Exception:
        return False
