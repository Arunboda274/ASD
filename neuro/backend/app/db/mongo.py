from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from app.core.config import settings

_client: AsyncIOMotorClient | None = None
_db: AsyncIOMotorDatabase | None = None


def get_client() -> AsyncIOMotorClient:
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(
            settings.MONGO_URI,
            serverSelectionTimeoutMS=5000,
        )
    return _client


def get_db() -> AsyncIOMotorDatabase:
    global _db
    if _db is None:
        _db = get_client()[settings.MONGO_DB_NAME]
    return _db


async def ensure_indexes() -> None:
    """Create indexes used across collections. Call once on app startup."""
    db = get_db()
    # Users (doctors + admins)
    await db.users.create_index("email", unique=True)
    await db.users.create_index("medical_registration_number", sparse=True)
    await db.users.create_index("role")
    await db.users.create_index("verification_status")
    # Predictions
    await db.predictions.create_index([("user_id", 1), ("timestamp", -1)])
    await db.predictions.create_index("timestamp")
    # Reports
    await db.reports.create_index("prediction_id", unique=True)
    await db.reports.create_index("user_id")
    # Jobs
    await db.jobs.create_index("id", unique=True)
    # OTP
    await db.otps.create_index("email")
    await db.otps.create_index("expires_at", expireAfterSeconds=0)  # TTL index
    # Audit logs
    await db.audit_logs.create_index([("actor_id", 1), ("created_at", -1)])
    await db.audit_logs.create_index("target_id")
    await db.audit_logs.create_index("created_at")
