from datetime import datetime, timezone
from typing import Any, List, Optional

from pydantic import BaseModel, EmailStr, Field


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


# ---------- Users / Doctors ----------

class DoctorCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    phone: str = ""
    medical_registration_number: str = ""
    hospital_name: str = ""
    hospital_address: str = ""
    city: str = ""
    state: str = ""
    country: str = ""
    specialization: str = "Neurologist"
    years_of_experience: int = 0


class UserCreate(BaseModel):
    """Backward-compat alias. Use DoctorCreate for new code."""
    email: EmailStr
    password: str
    name: str
    phone: str = ""
    medical_registration_number: str = ""
    hospital_name: str = ""
    hospital_address: str = ""
    city: str = ""
    state: str = ""
    country: str = ""
    specialization: str = "Neurologist"
    years_of_experience: int = 0


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: EmailStr
    name: str
    role: str = "doctor"
    phone: str = ""
    medical_registration_number: str = ""
    hospital_name: str = ""
    hospital_address: str = ""
    city: str = ""
    state: str = ""
    country: str = ""
    specialization: str = "Neurologist"
    years_of_experience: int = 0
    verification_status: str = "pending"
    is_active: bool = True
    created_at: datetime


class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    hospital_name: Optional[str] = None
    hospital_address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    country: Optional[str] = None
    specialization: Optional[str] = None
    years_of_experience: Optional[int] = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str


class AccountDelete(BaseModel):
    password: str


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


# ---------- OTP ----------

class OTPRequest(BaseModel):
    email: EmailStr


class OTPVerify(BaseModel):
    email: EmailStr
    otp: str


class PasswordReset(BaseModel):
    email: EmailStr
    otp: str
    new_password: str


# ---------- Admin ----------

class AdminCreate(BaseModel):
    email: EmailStr
    password: str
    name: str


class DoctorVerification(BaseModel):
    action: str  # "approve" | "reject"
    rejection_reason: Optional[str] = None


class DoctorStatusUpdate(BaseModel):
    is_active: bool


# ---------- QC ----------

class QCResult(BaseModel):
    passed: bool
    frame_wise_displacement_mean: Optional[float] = None
    has_nan: bool = False
    orientation_ok: bool = True
    notes: Optional[str] = None
    motion_assessed: bool = False
    frame_wise_displacement_max: Optional[float] = None
    fraction_frames_fd_gt_0p5: Optional[float] = None
    nonfinite_fraction: Optional[float] = None
    temporal_snr_median: Optional[float] = None
    degenerate_volume_fraction: Optional[float] = None
    registration_cc: Optional[float] = None
    warnings: list[str] = Field(default_factory=list)


# ---------- Predictions ----------

class PredictionDocument(BaseModel):
    user_id: str
    patient_id: str
    timestamp: datetime = Field(default_factory=utcnow)
    prediction: str  # "ASD" | "TD"
    confidence: float
    probabilities: dict[str, float]
    qc_metrics: QCResult
    mri_ref: Optional[str] = None
    heatmap_refs: dict[str, str]
    overlay_refs: dict[str, str]
    original_refs: dict[str, str] = Field(default_factory=dict)
    is_mock: bool = False
    asd_probability: Optional[float] = None
    control_probability: Optional[float] = None
    threshold: Optional[float] = None
    n_samples: Optional[int] = None
    model_version: Optional[str] = None
    scan_metadata: dict[str, Any] = Field(default_factory=dict)
    preprocessing: dict[str, Any] = Field(default_factory=dict)
    inference: dict[str, Any] = Field(default_factory=dict)
    gradcam: dict[str, Any] = Field(default_factory=dict)
    scan_date: Optional[str] = None
    processing_date: Optional[datetime] = None


class PredictionOut(BaseModel):
    id: str
    patient_id: str
    timestamp: datetime
    prediction: str
    confidence: float
    probabilities: dict[str, float]
    heatmap_refs: dict[str, str]
    overlay_refs: dict[str, str]
    original_refs: dict[str, str] = Field(default_factory=dict)
    is_mock: bool = False
    asd_probability: Optional[float] = None
    control_probability: Optional[float] = None
    threshold: Optional[float] = None
    n_samples: Optional[int] = None
    model_version: Optional[str] = None
    scan_metadata: dict[str, Any] = Field(default_factory=dict)
    preprocessing: dict[str, Any] = Field(default_factory=dict)
    inference: dict[str, Any] = Field(default_factory=dict)
    gradcam: dict[str, Any] = Field(default_factory=dict)
    qc_metrics: Optional[QCResult] = None
    scan_date: Optional[str] = None
    processing_date: Optional[datetime] = None


# ---------- Reports ----------

class ReportDocument(BaseModel):
    prediction_id: str
    user_id: str
    generated_at: datetime = Field(default_factory=utcnow)
    file_ref: str


class ReportOut(BaseModel):
    id: str
    prediction_id: str
    generated_at: datetime
    download_url: str


# ---------- Analytics ----------

class AnalyticsOut(BaseModel):
    total_doctors: int
    verified_doctors: int
    pending_doctors: int
    rejected_doctors: int
    active_doctors: int
    inactive_doctors: int
    total_predictions: int
    asd_predictions: int
    control_predictions: int
    total_scans: int
    registration_trend: List[dict] = Field(default_factory=list)
    prediction_trend: List[dict] = Field(default_factory=list)
