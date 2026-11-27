"""Audit logging utilities."""
import logging

from app.db.mongo import get_db
from app.db.schemas import utcnow

logger = logging.getLogger("neurovision.audit")


async def log_action(
    actor_id: str,
    actor_role: str,
    action: str,
    target_id: str = "",
    target_type: str = "",
    details: dict = None,
) -> None:
    """Write an audit log entry to the database."""
    db = get_db()
    try:
        await db.audit_logs.insert_one({
            "actor_id": actor_id,
            "actor_role": actor_role,
            "action": action,
            "target_id": target_id,
            "target_type": target_type,
            "details": details or {},
            "created_at": utcnow(),
        })
    except Exception as exc:  # noqa: BLE001
        logger.warning("Could not write audit log: %s", exc)
