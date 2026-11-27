import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.admin.routes import router as admin_router
from app.auth.routes import router as auth_router
from app.core.config import settings
from app.db.mongo import ensure_indexes
from app.fmri.model_service import get_state, load_model_once
from app.fmri.routes import router as fmri_router
from app.reports.routes import router as reports_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("neurovision.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await asyncio.wait_for(ensure_indexes(), timeout=5.0)
    except Exception as exc:
        logger.warning("ensure_indexes() failed (continuing without DB setup): %s", exc)
    # Load the trained model once; a failure is reported explicitly (health + 503 on upload), never mocked.
    await asyncio.to_thread(load_model_once)
    state = get_state()
    logger.info("NeuroVision AI backend started. model_ready=%s %s", state.ready, state.error or "")
    yield
    logger.info("NeuroVision AI backend shutting down.")


app = FastAPI(
    title="NeuroVision AI Backend",
    description="Explainable ASD classification from resting-state fMRI: Tri-Planar ResNet50 + Grad-CAM "
                "(research / decision-support prototype, not a validated diagnostic device)",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(fmri_router)
app.include_router(reports_router)
app.include_router(admin_router)


@app.get("/health")
async def health_check():
    state = get_state()
    return {
        "status": "ok" if state.ready else "degraded",
        "model_ready": state.ready,
        "model_error": state.error,
        "model_version": settings.MODEL_VERSION,
    }
