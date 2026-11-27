import logging

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth.dependencies import get_current_admin, get_current_user
from app.core.audit import log_action
from app.core.config import settings
from app.core.email_service import EmailConfigError, send_otp_email
from app.core.otp_utils import delete_otp, generate_otp, store_otp, verify_otp
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.db.mongo import get_db
from app.db.schemas import (
    AccountDelete,
    OTPRequest,
    OTPVerify,
    PasswordChange,
    PasswordReset,
    ProfileUpdate,
    TokenPair,
    UserCreate,
    UserLogin,
    UserOut,
    utcnow,
)

logger = logging.getLogger("neurovision.auth")

router = APIRouter(prefix="/auth", tags=["auth"])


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


# ─────────────────────────── OTP – Send ───────────────────────────────────────

@router.post("/otp/send-registration")
async def send_registration_otp(payload: OTPRequest):
    """Send OTP to email for registration verification. Does NOT create account yet."""
    db = get_db()
    existing = await db.users.find_one({"email": payload.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    otp = generate_otp()
    try:
        send_otp_email(payload.email, otp, purpose="verification")
    except EmailConfigError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Email service not configured: {exc}. Contact the system administrator.",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to send OTP email: {exc}",
        ) from exc

    await store_otp(payload.email, "registration", otp)
    return {"message": "OTP sent to your email address. It expires in "
                        f"{settings.OTP_EXPIRE_MINUTES} minutes."}


@router.post("/otp/send-password-reset")
async def send_password_reset_otp(payload: OTPRequest):
    """Send OTP for password reset. Returns success even if email not found (security)."""
    db = get_db()
    user = await db.users.find_one({"email": payload.email, "role": "doctor"})
    if user:
        otp = generate_otp()
        try:
            send_otp_email(payload.email, otp, purpose="password_reset")
            await store_otp(payload.email, "password_reset", otp)
        except EmailConfigError as exc:
            raise HTTPException(
                status_code=503,
                detail=f"Email service not configured: {exc}",
            ) from exc
        except Exception as exc:
            logger.error("Failed to send password reset OTP to %s: %s", payload.email, exc)
            raise HTTPException(status_code=500, detail="Failed to send OTP email.") from exc

    # Always return same response for security
    return {"message": "If the email is registered, an OTP has been sent."}


# ─────────────────────────── Registration ─────────────────────────────────────

@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def register(payload: UserCreate, otp: str = ""):
    """
    Register a new doctor account.
    - If SMTP is configured, otp is required (sent via /auth/otp/send-registration).
    - If SMTP is not configured, registration proceeds without OTP verification.
    """
    db = get_db()

    # Validate unique email
    existing = await db.users.find_one({"email": payload.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    # Validate unique medical registration number if provided
    if payload.medical_registration_number:
        existing_mrn = await db.users.find_one({
            "medical_registration_number": payload.medical_registration_number
        })
        if existing_mrn:
            raise HTTPException(
                status_code=400,
                detail="Medical registration number already registered"
            )

    # OTP verification (required when SMTP is configured)
    smtp_configured = bool(settings.SMTP_HOST and settings.SMTP_USERNAME and settings.SMTP_PASSWORD)
    if smtp_configured:
        if not otp:
            raise HTTPException(
                status_code=400,
                detail="OTP is required. Please verify your email first via /auth/otp/send-registration."
            )
        result = await verify_otp(payload.email, "registration", otp)
        if not result["valid"]:
            raise HTTPException(status_code=400, detail=result["reason"])

    # Validate password strength
    if len(payload.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

    user_doc = {
        "email": payload.email,
        "name": payload.name,
        "password_hash": hash_password(payload.password),
        "role": "doctor",
        "phone": payload.phone or "",
        "medical_registration_number": payload.medical_registration_number or "",
        "hospital_name": payload.hospital_name or "",
        "hospital_address": payload.hospital_address or "",
        "city": payload.city or "",
        "state": payload.state or "",
        "country": payload.country or "",
        "specialization": payload.specialization or "Neurologist",
        "years_of_experience": payload.years_of_experience or 0,
        "verification_status": "pending",
        "is_active": True,
        "email_verified": smtp_configured,  # auto-verified if OTP passed
        "created_at": utcnow(),
        "updated_at": utcnow(),
    }
    result = await db.users.insert_one(user_doc)
    logger.info("New doctor registered: %s", payload.email)

    return _user_to_out({**user_doc, "_id": result.inserted_id})


# ─────────────────────────── Login ────────────────────────────────────────────

@router.post("/login", response_model=TokenPair)
async def login(payload: UserLogin):
    db = get_db()
    user = await db.users.find_one({"email": payload.email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not user.get("is_active", True):
        raise HTTPException(
            status_code=403,
            detail="Your account has been deactivated. Please contact the administrator."
        )

    user_id = str(user["_id"])

    # Update last login
    await db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"last_login": utcnow()}}
    )

    return TokenPair(
        access_token=create_access_token(user_id),
        refresh_token=create_refresh_token(user_id),
    )


# ─────────────────────────── Token Refresh ────────────────────────────────────

@router.post("/refresh", response_model=TokenPair)
async def refresh(refresh_token: str):
    try:
        payload_data = decode_token(refresh_token)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired refresh token") from exc

    if payload_data.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Expected a refresh token")

    user_id = payload_data["sub"]
    db = get_db()
    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    if not user.get("is_active", True):
        raise HTTPException(status_code=403, detail="Account deactivated")

    return TokenPair(
        access_token=create_access_token(user_id),
        refresh_token=create_refresh_token(user_id),
    )


# ─────────────────────────── Current User ─────────────────────────────────────

@router.get("/me", response_model=UserOut)
async def get_current_user_profile(current_user: dict = Depends(get_current_user)):
    """Get the full profile of the currently authenticated user."""
    return _user_to_out(current_user)


# ─────────────────────────── Profile Update ───────────────────────────────────

@router.put("/me/profile", response_model=UserOut)
async def update_profile(
    payload: ProfileUpdate,
    current_user: dict = Depends(get_current_user),
):
    """Update the authenticated user's profile information."""
    db = get_db()
    updates: dict = {"updated_at": utcnow()}

    if payload.name is not None:
        updates["name"] = payload.name
    if payload.phone is not None:
        updates["phone"] = payload.phone
    if payload.hospital_name is not None:
        updates["hospital_name"] = payload.hospital_name
    if payload.hospital_address is not None:
        updates["hospital_address"] = payload.hospital_address
    if payload.city is not None:
        updates["city"] = payload.city
    if payload.state is not None:
        updates["state"] = payload.state
    if payload.country is not None:
        updates["country"] = payload.country
    if payload.specialization is not None:
        updates["specialization"] = payload.specialization
    if payload.years_of_experience is not None:
        updates["years_of_experience"] = payload.years_of_experience

    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$set": updates}
    )
    updated = await db.users.find_one({"_id": current_user["_id"]})
    logger.info("Profile updated for user %s", current_user["id"])
    return _user_to_out(updated)


# ─────────────────────────── Password Change ──────────────────────────────────

@router.post("/me/change-password")
async def change_password(
    payload: PasswordChange,
    current_user: dict = Depends(get_current_user),
):
    db = get_db()
    if not verify_password(payload.current_password, current_user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if len(payload.new_password) < 8:
        raise HTTPException(status_code=400, detail="New password must be at least 8 characters")

    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"password_hash": hash_password(payload.new_password), "updated_at": utcnow()}}
    )
    return {"message": "Password changed successfully"}


# ─────────────────────────── Password Reset (OTP) ─────────────────────────────

@router.post("/otp/verify-registration")
async def verify_registration_otp(payload: OTPVerify):
    """Verify registration OTP without completing registration (pre-check)."""
    result = await verify_otp(payload.email, "registration", payload.otp)
    if not result["valid"]:
        raise HTTPException(status_code=400, detail=result["reason"])
    # Re-store a fresh OTP so it can be used in the actual register call
    # Instead, mark as verified in a temp collection
    db = get_db()
    await db.email_verified_temp.update_one(
        {"email": payload.email},
        {"$set": {"email": payload.email, "verified_at": utcnow()}},
        upsert=True,
    )
    return {"message": "Email verified successfully. Proceed to complete registration."}


@router.post("/password-reset/verify-otp")
async def verify_password_reset_otp(payload: OTPVerify):
    """Verify password reset OTP."""
    result = await verify_otp(payload.email, "password_reset", payload.otp)
    if not result["valid"]:
        raise HTTPException(status_code=400, detail=result["reason"])
    return {"message": "OTP verified. You may now reset your password."}


@router.post("/password-reset/reset")
async def reset_password(payload: PasswordReset):
    """Reset password using verified OTP."""
    db = get_db()
    result = await verify_otp(payload.email, "password_reset", payload.otp)
    if not result["valid"]:
        raise HTTPException(status_code=400, detail=result["reason"])

    user = await db.users.find_one({"email": payload.email, "role": "doctor"})
    if not user:
        raise HTTPException(status_code=404, detail="Account not found")

    if len(payload.new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

    await db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"password_hash": hash_password(payload.new_password), "updated_at": utcnow()}}
    )
    # Clean up used OTP
    await delete_otp(payload.email, "password_reset")
    logger.info("Password reset for %s", payload.email)
    return {"message": "Password reset successfully. You may now log in."}


# ─────────────────────────── Account Deletion ─────────────────────────────────

@router.delete("/me/account")
async def delete_account(
    payload: AccountDelete,
    current_user: dict = Depends(get_current_user),
):
    """Delete the authenticated user's own account and all associated data."""
    db = get_db()

    # Verify password
    if not verify_password(payload.password, current_user["password_hash"]):
        raise HTTPException(status_code=400, detail="Incorrect password")

    user_id = current_user["id"]

    # Find all predictions to delete associated files
    predictions = db.predictions.find({"user_id": user_id})
    image_refs_to_delete = []
    async for pred in predictions:
        for kind in ("heatmap_refs", "overlay_refs", "original_refs"):
            for ref in (pred.get(kind) or {}).values():
                image_refs_to_delete.append(ref)

    # Delete files
    from app.fmri.image_store import delete_file, resolve_image_path
    for ref in image_refs_to_delete:
        try:
            delete_file(resolve_image_path(ref))
        except Exception:  # noqa: BLE001
            pass

    # Delete report files
    reports = db.reports.find({"user_id": user_id})
    async for report in reports:
        try:
            import os
            if os.path.exists(report.get("file_ref", "")):
                os.remove(report["file_ref"])
        except Exception:  # noqa: BLE001
            pass

    # Delete database records
    await db.predictions.delete_many({"user_id": user_id})
    await db.reports.delete_many({"user_id": user_id})
    await db.jobs.delete_many({"user_id": user_id})
    await db.otps.delete_many({"email": current_user["email"]})
    await db.users.delete_one({"_id": current_user["_id"]})

    await log_action(
        actor_id=user_id,
        actor_role=current_user.get("role", "doctor"),
        action="self_delete_account",
        target_id=user_id,
        target_type="user",
    )
    logger.info("Account deleted: %s", current_user["email"])
    return {"message": "Account deleted successfully"}


# ─────────────────────────── Admin Bootstrap ──────────────────────────────────

@router.post("/admin/bootstrap", include_in_schema=False)
async def bootstrap_admin():
    """
    Create the initial admin account from environment variables.
    Only works if ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD are set.
    Calling this multiple times is safe (idempotent).
    """
    if not settings.ADMIN_BOOTSTRAP_EMAIL or not settings.ADMIN_BOOTSTRAP_PASSWORD:
        raise HTTPException(
            status_code=400,
            detail="ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_PASSWORD must be set in .env"
        )

    db = get_db()
    existing = await db.users.find_one({"email": settings.ADMIN_BOOTSTRAP_EMAIL, "role": "admin"})
    if existing:
        return {"message": "Admin account already exists", "email": settings.ADMIN_BOOTSTRAP_EMAIL}

    admin_doc = {
        "email": settings.ADMIN_BOOTSTRAP_EMAIL,
        "name": settings.ADMIN_BOOTSTRAP_NAME,
        "password_hash": hash_password(settings.ADMIN_BOOTSTRAP_PASSWORD),
        "role": "admin",
        "is_active": True,
        "verification_status": "verified",
        "specialization": "Administrator",
        "created_at": utcnow(),
        "updated_at": utcnow(),
    }
    result = await db.users.insert_one(admin_doc)
    logger.info("Admin account bootstrapped: %s", settings.ADMIN_BOOTSTRAP_EMAIL)
    return {
        "message": "Admin account created successfully",
        "email": settings.ADMIN_BOOTSTRAP_EMAIL,
        "id": str(result.inserted_id),
    }
