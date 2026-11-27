"""Admin management endpoints – protected by admin role."""
import logging
import os

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth.dependencies import get_current_admin
from app.core.audit import log_action
from app.db.mongo import get_db
from app.db.schemas import (
    AnalyticsOut,
    DoctorStatusUpdate,
    DoctorVerification,
    UserOut,
    utcnow,
)
from app.fmri.image_store import delete_file, resolve_image_path

logger = logging.getLogger("neurovision.admin")

router = APIRouter(prefix="/admin", tags=["admin"])


def _user_to_out(user: dict) -> UserOut:
    return UserOut(
        id=str(user["_id"]),
        email=user["email"],
        name=user.get("name", ""),
        role=user.get("role", "doctor"),
        phone=user.get("phone", ""),
        medical_registration_number=user.get("medical_registration_number", ""),
        hospital_name=user.get("hospital_name", ""),
        hospital_address=user.get("hospital_address", ""),
        city=user.get("city", ""),
        state=user.get("state", ""),
        country=user.get("country", ""),
        specialization=user.get("specialization", "Neurologist"),
        years_of_experience=user.get("years_of_experience", 0),
        verification_status=user.get("verification_status", "pending"),
        is_active=user.get("is_active", True),
        created_at=user["created_at"],
    )


def _object_id(value: str):
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Not found") from None


# ─────────────────────────── Analytics ────────────────────────────────────────

@router.get("/analytics", response_model=AnalyticsOut)
async def get_analytics(admin: dict = Depends(get_current_admin)):
    """Get application-wide analytics from real MongoDB data."""
    db = get_db()

    total_doctors = await db.users.count_documents({"role": "doctor"})
    verified_doctors = await db.users.count_documents({"role": "doctor", "verification_status": "verified"})
    pending_doctors = await db.users.count_documents({"role": "doctor", "verification_status": "pending"})
    rejected_doctors = await db.users.count_documents({"role": "doctor", "verification_status": "rejected"})
    active_doctors = await db.users.count_documents({"role": "doctor", "is_active": True})
    inactive_doctors = await db.users.count_documents({"role": "doctor", "is_active": False})
    total_predictions = await db.predictions.count_documents({})
    asd_predictions = await db.predictions.count_documents({"prediction": "ASD"})
    control_predictions = await db.predictions.count_documents({"prediction": {"$in": ["TD", "Normal", "Control"]}})
    total_scans = total_predictions  # each prediction = one scan analyzed

    # Registration trend: last 30 days grouped by day
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)
    thirty_days_ago = now - timedelta(days=30)

    reg_pipeline = [
        {"$match": {"role": "doctor", "created_at": {"$gte": thirty_days_ago}}},
        {
            "$group": {
                "_id": {
                    "year": {"$year": "$created_at"},
                    "month": {"$month": "$created_at"},
                    "day": {"$dayOfMonth": "$created_at"},
                },
                "count": {"$sum": 1},
            }
        },
        {"$sort": {"_id.year": 1, "_id.month": 1, "_id.day": 1}},
    ]
    reg_cursor = db.users.aggregate(reg_pipeline)
    registration_trend = []
    async for doc in reg_cursor:
        registration_trend.append({
            "date": f"{doc['_id']['year']}-{doc['_id']['month']:02d}-{doc['_id']['day']:02d}",
            "count": doc["count"],
        })

    # Prediction trend: last 30 days
    pred_pipeline = [
        {"$match": {"timestamp": {"$gte": thirty_days_ago}}},
        {
            "$group": {
                "_id": {
                    "year": {"$year": "$timestamp"},
                    "month": {"$month": "$timestamp"},
                    "day": {"$dayOfMonth": "$timestamp"},
                },
                "total": {"$sum": 1},
                "asd": {"$sum": {"$cond": [{"$eq": ["$prediction", "ASD"]}, 1, 0]}},
                "control": {"$sum": {"$cond": [{"$ne": ["$prediction", "ASD"]}, 1, 0]}},
            }
        },
        {"$sort": {"_id.year": 1, "_id.month": 1, "_id.day": 1}},
    ]
    pred_cursor = db.predictions.aggregate(pred_pipeline)
    prediction_trend = []
    async for doc in pred_cursor:
        prediction_trend.append({
            "date": f"{doc['_id']['year']}-{doc['_id']['month']:02d}-{doc['_id']['day']:02d}",
            "total": doc["total"],
            "asd": doc["asd"],
            "control": doc["control"],
        })

    return AnalyticsOut(
        total_doctors=total_doctors,
        verified_doctors=verified_doctors,
        pending_doctors=pending_doctors,
        rejected_doctors=rejected_doctors,
        active_doctors=active_doctors,
        inactive_doctors=inactive_doctors,
        total_predictions=total_predictions,
        asd_predictions=asd_predictions,
        control_predictions=control_predictions,
        total_scans=total_scans,
        registration_trend=registration_trend,
        prediction_trend=prediction_trend,
    )


# ─────────────────────────── Doctor Listing ───────────────────────────────────

@router.get("/doctors", response_model=list[UserOut])
async def list_doctors(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, le=100),
    search: str = Query(default=""),
    verification_status: str = Query(default=""),
    is_active: str = Query(default=""),
    admin: dict = Depends(get_current_admin),
):
    """List all registered doctors with search, filter, and pagination."""
    db = get_db()
    query: dict = {"role": "doctor"}

    if search:
        import re
        pattern = re.compile(re.escape(search), re.IGNORECASE)
        query["$or"] = [
            {"name": {"$regex": pattern}},
            {"email": {"$regex": pattern}},
            {"hospital_name": {"$regex": pattern}},
            {"medical_registration_number": {"$regex": pattern}},
        ]

    if verification_status in ("pending", "verified", "rejected"):
        query["verification_status"] = verification_status

    if is_active == "true":
        query["is_active"] = True
    elif is_active == "false":
        query["is_active"] = False

    cursor = db.users.find(query).sort("created_at", -1).skip(skip).limit(limit)
    return [_user_to_out(u) async for u in cursor]


@router.get("/doctors/count")
async def count_doctors(
    search: str = Query(default=""),
    verification_status: str = Query(default=""),
    is_active: str = Query(default=""),
    admin: dict = Depends(get_current_admin),
):
    db = get_db()
    query: dict = {"role": "doctor"}
    if search:
        import re
        pattern = re.compile(re.escape(search), re.IGNORECASE)
        query["$or"] = [
            {"name": {"$regex": pattern}},
            {"email": {"$regex": pattern}},
            {"hospital_name": {"$regex": pattern}},
            {"medical_registration_number": {"$regex": pattern}},
        ]
    if verification_status in ("pending", "verified", "rejected"):
        query["verification_status"] = verification_status
    if is_active == "true":
        query["is_active"] = True
    elif is_active == "false":
        query["is_active"] = False
    count = await db.users.count_documents(query)
    return {"count": count}


@router.get("/doctors/{doctor_id}", response_model=UserOut)
async def get_doctor(doctor_id: str, admin: dict = Depends(get_current_admin)):
    db = get_db()
    user = await db.users.find_one({"_id": _object_id(doctor_id), "role": "doctor"})
    if not user:
        raise HTTPException(status_code=404, detail="Doctor not found")
    return _user_to_out(user)


@router.get("/doctors/{doctor_id}/stats")
async def get_doctor_stats(doctor_id: str, admin: dict = Depends(get_current_admin)):
    """Get activity statistics for a specific doctor."""
    db = get_db()
    user = await db.users.find_one({"_id": _object_id(doctor_id), "role": "doctor"})
    if not user:
        raise HTTPException(status_code=404, detail="Doctor not found")

    total_predictions = await db.predictions.count_documents({"user_id": doctor_id})
    asd_predictions = await db.predictions.count_documents({"user_id": doctor_id, "prediction": "ASD"})
    control_predictions = total_predictions - asd_predictions

    # Recent predictions (last 7 days)
    from datetime import datetime, timedelta, timezone
    week_ago = datetime.now(timezone.utc) - timedelta(days=7)
    recent_predictions = await db.predictions.count_documents({
        "user_id": doctor_id,
        "timestamp": {"$gte": week_ago}
    })

    return {
        "doctor_id": doctor_id,
        "total_predictions": total_predictions,
        "asd_predictions": asd_predictions,
        "control_predictions": control_predictions,
        "recent_predictions_7d": recent_predictions,
        "last_login": user.get("last_login"),
        "created_at": user["created_at"],
    }


# ─────────────────────────── Doctor Verification ──────────────────────────────

@router.post("/doctors/{doctor_id}/verify")
async def verify_doctor(
    doctor_id: str,
    payload: DoctorVerification,
    admin: dict = Depends(get_current_admin),
):
    """Approve or reject a doctor registration."""
    if payload.action not in ("approve", "reject"):
        raise HTTPException(status_code=400, detail="Action must be 'approve' or 'reject'")

    db = get_db()
    user = await db.users.find_one({"_id": _object_id(doctor_id), "role": "doctor"})
    if not user:
        raise HTTPException(status_code=404, detail="Doctor not found")

    new_status = "verified" if payload.action == "approve" else "rejected"
    update: dict = {
        "verification_status": new_status,
        "verified_by": admin["id"],
        "verified_at": utcnow(),
        "updated_at": utcnow(),
    }
    if payload.action == "reject" and payload.rejection_reason:
        update["rejection_reason"] = payload.rejection_reason
    elif payload.action == "approve":
        update["rejection_reason"] = None

    await db.users.update_one({"_id": user["_id"]}, {"$set": update})

    await log_action(
        actor_id=admin["id"],
        actor_role="admin",
        action=f"doctor_{payload.action}",
        target_id=doctor_id,
        target_type="user",
        details={"new_status": new_status, "reason": payload.rejection_reason},
    )
    logger.info("Doctor %s %s by admin %s", doctor_id, payload.action, admin["id"])
    return {"message": f"Doctor registration {new_status}", "verification_status": new_status}


# ─────────────────────────── Doctor Status ────────────────────────────────────

@router.post("/doctors/{doctor_id}/status")
async def update_doctor_status(
    doctor_id: str,
    payload: DoctorStatusUpdate,
    admin: dict = Depends(get_current_admin),
):
    """Activate or deactivate a doctor account."""
    db = get_db()
    user = await db.users.find_one({"_id": _object_id(doctor_id), "role": "doctor"})
    if not user:
        raise HTTPException(status_code=404, detail="Doctor not found")

    await db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"is_active": payload.is_active, "updated_at": utcnow()}}
    )

    action = "activate_doctor" if payload.is_active else "deactivate_doctor"
    await log_action(
        actor_id=admin["id"],
        actor_role="admin",
        action=action,
        target_id=doctor_id,
        target_type="user",
    )
    status_text = "activated" if payload.is_active else "deactivated"
    logger.info("Doctor %s %s by admin %s", doctor_id, status_text, admin["id"])
    return {"message": f"Doctor account {status_text}", "is_active": payload.is_active}


# ─────────────────────────── Doctor Deletion (Admin) ──────────────────────────

@router.delete("/doctors/{doctor_id}")
async def delete_doctor(doctor_id: str, admin: dict = Depends(get_current_admin)):
    """Permanently delete a doctor account and all associated data."""
    db = get_db()
    user = await db.users.find_one({"_id": _object_id(doctor_id), "role": "doctor"})
    if not user:
        raise HTTPException(status_code=404, detail="Doctor not found")

    # Delete associated image files
    predictions = db.predictions.find({"user_id": doctor_id})
    async for pred in predictions:
        for kind in ("heatmap_refs", "overlay_refs", "original_refs"):
            for ref in (pred.get(kind) or {}).values():
                try:
                    delete_file(resolve_image_path(ref))
                except Exception:  # noqa: BLE001
                    pass

    # Delete report files
    reports = db.reports.find({"user_id": doctor_id})
    async for report in reports:
        try:
            if os.path.exists(report.get("file_ref", "")):
                os.remove(report["file_ref"])
        except Exception:  # noqa: BLE001
            pass

    # Delete DB records
    await db.predictions.delete_many({"user_id": doctor_id})
    await db.reports.delete_many({"user_id": doctor_id})
    await db.jobs.delete_many({"user_id": doctor_id})
    await db.otps.delete_many({"email": user["email"]})
    await db.users.delete_one({"_id": user["_id"]})

    await log_action(
        actor_id=admin["id"],
        actor_role="admin",
        action="admin_delete_doctor",
        target_id=doctor_id,
        target_type="user",
        details={"deleted_email": user["email"], "deleted_name": user.get("name", "")},
    )
    logger.info("Doctor %s deleted by admin %s", doctor_id, admin["id"])
    return {"message": "Doctor account and all associated data deleted"}


# ─────────────────────────── Admin Profile ────────────────────────────────────

@router.get("/me", response_model=UserOut)
async def get_admin_profile(admin: dict = Depends(get_current_admin)):
    return _user_to_out(admin)
