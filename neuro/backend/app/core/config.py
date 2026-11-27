from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # MongoDB
    MONGO_URI: str = "mongodb://localhost:27017"
    MONGO_DB_NAME: str = "neurovision"

    # JWT
    JWT_SECRET_KEY: str = "dev-secret-change-me"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # CORS (comma-separated origins)
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # --- Trained model (Keras .h5, loaded once at startup) -------------------
    MODEL_PATH: str = "app/models_ml/triplanar_resnet50_asd.h5"
    MODEL_VERSION: str = "triplanar_resnet50_asd_v11_phase1"
    # Fail startup (instead of only logging) if the model cannot be loaded.
    MODEL_REQUIRED_AT_STARTUP: bool = False

    # --- Inference protocol (mirrors the training notebook, Cell 3) ----------
    IMG_SIZE: int = 128
    EVAL_SAMPLES_PER_SUBJECT: int = 96   # notebook EVAL_SAMPLES_PER_SUBJECT
    SAMPLING_SEED: int = 42              # notebook RANDOM_SEED
    Z_FRACTION_LOW: float = 0.25         # notebook Z_FRACTION_RANGE
    Z_FRACTION_HIGH: float = 0.75
    CLASSIFICATION_THRESHOLD: float = 0.5  # notebook uses (score >= 0.5); not separately calibrated
    INFERENCE_BATCH_SIZE: int = 16

    # --- Upload / validation -------------------------------------------------
    MAX_UPLOAD_MB: int = 1024
    MIN_TIMEPOINTS: int = 10             # application guard (the notebook only requires 4D)
    MAX_NONFINITE_FRACTION: float = 0.05
    KEEP_RAW_UPLOADS: bool = False       # raw scans are deleted after processing by default

    # --- Raw fMRI preprocessing ---------------------------------------------
    RAW_PREPROCESSING_MODE: str = "training_native"
    MNI_TEMPLATE_PATH: str = ""
    MOTION_QC_IN_NATIVE_MODE: bool = True
    MOTION_FD_THRESHOLD_MM: float = 0.5
    REGISTRATION_MIN_CC: float = 0.30
    BANDPASS_LOW_HZ: float = 0.01
    BANDPASS_HIGH_HZ: float = 0.1
    SKULLSTRIP_COMMAND: str = ""
    MAX_CONCURRENT_JOBS: int = 1

    # Storage
    UPLOAD_DIR: str = "storage/uploads"
    REPORT_DIR: str = "storage/reports"
    IMAGE_DIR: str = "storage/images"

    # SMTP email configuration
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_USE_TLS: bool = True

    # Frontend URL (for password reset links etc.)
    FRONTEND_URL: str = "http://localhost:5173"

    # Admin bootstrap (create first admin from env)
    ADMIN_BOOTSTRAP_EMAIL: str = ""
    ADMIN_BOOTSTRAP_PASSWORD: str = ""
    ADMIN_BOOTSTRAP_NAME: str = "System Administrator"

    # OTP settings
    OTP_EXPIRE_MINUTES: int = 10
    OTP_MAX_ATTEMPTS: int = 5

    # Rate limiting
    LOGIN_MAX_ATTEMPTS: int = 10
    LOGIN_WINDOW_MINUTES: int = 15


settings = Settings()
