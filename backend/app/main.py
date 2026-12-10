from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.core.config import settings
from app.core.observability import ObservabilityMiddleware
from app.core.rbac import ensure_foundation_columns, seed_rbac_and_foundation
from app.database.session import engine, SessionLocal, Base
from app.database.seed import seed_database
from app.database.seed_ai import seed_ai_engine_data
from app.database.seed_milestone3 import ensure_milestone3_columns, seed_milestone3_data
from app.services.storage_service import get_storage_status
import app.models  # Ensure all models are registered

# Import all API routers
from app.api.auth import router as auth_router
from app.api.dashboard import router as dashboard_router
from app.api.patients import router as patients_router
from app.api.workers import router as workers_router
from app.api.documents import router as documents_router
from app.api.prescriptions import router as prescriptions_router
from app.api.discharge_summaries import router as discharge_summaries_router
from app.api.medical_reports import router as medical_reports_router
from app.api.medical_records import router as medical_records_router
from app.api.content import router as content_router
from app.api.users import router as users_router
from app.api.ai_engine import router as ai_router
from app.api.family import router as family_router
from app.api.asha import router as asha_router
from app.api.sevak import router as sevak_router
from app.api.reminders import router as reminders_router
from app.api.resources import router as resources_router
from app.api.foundation import router as foundation_router
from app.api.admin_portal import router as admin_portal_router
from app.api.admin_ops import router as admin_ops_router
from app.api.patient_portal import router as patient_portal_router
from app.api.voice_realtime import router as voice_realtime_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        Base.metadata.create_all(bind=engine)
        ensure_milestone3_columns(engine)
        ensure_foundation_columns(engine)
        db = SessionLocal()
        try:
            seed_database(db)
            seed_ai_engine_data(db)
            seed_milestone3_data(db)
            seed_rbac_and_foundation(db)
        finally:
            db.close()
    except Exception as e:
        print(f"Startup database initialization error: {type(e).__name__}")
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Enterprise Rural Healthcare Assistance Platform - Patient, Professional, Worker & Admin APIs",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Observability & CORS
app.add_middleware(ObservabilityMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    req_id = getattr(request.state, "request_id", None)
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, **({"request_id": req_id} if req_id else {})},
        headers=exc.headers,
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    req_id = getattr(request.state, "request_id", None)
    return JSONResponse(
        status_code=422,
        content={"detail": jsonable_encoder(exc.errors()), **({"request_id": req_id} if req_id else {})},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    req_id = getattr(request.state, "request_id", None)
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An unexpected internal server error occurred.",
            **({"request_id": req_id} if req_id else {}),
        },
    )


ALL_ROUTERS = [
    auth_router,
    dashboard_router,
    patients_router,
    workers_router,
    documents_router,
    prescriptions_router,
    discharge_summaries_router,
    medical_reports_router,
    medical_records_router,
    content_router,
    users_router,
    ai_router,
    family_router,
    asha_router,
    sevak_router,
    reminders_router,
    resources_router,
    foundation_router,
    admin_portal_router,
    admin_ops_router,
    patient_portal_router,
    voice_realtime_router,
]

# Mount both backward-compatible /api/* and versioned /api/v1/* endpoints
for r in ALL_ROUTERS:
    app.include_router(r, prefix=settings.API_V1_STR)
    app.include_router(r, prefix="/api/v1", include_in_schema=True)


@app.get("/")
def root():
    return {
        "platform": settings.PROJECT_NAME,
        "status": "Operational",
        "system": "Enterprise Rural Healthcare Platform",
        "docs_url": "/docs",
        "api_prefix": settings.API_V1_STR,
        "api_v1_prefix": "/api/v1",
    }


def _build_health_payload():
    db_ok = True
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    storage_name, storage_ok, _ = get_storage_status()
    persistent_uploads_enabled = not (
        (settings.ENVIRONMENT or "").strip().lower() == "production"
        and storage_name != "s3"
    )
    return {
        "status": "healthy" if db_ok else "degraded",
        "database": "connected" if db_ok else "disconnected",
        "storage_backend": storage_name,
        "storage_configured": storage_ok,
        "persistent_uploads_enabled": persistent_uploads_enabled,
        "environment": settings.ENVIRONMENT,
    }


@app.get("/api/health")
def health_check():
    return _build_health_payload()


@app.get("/api/v1/health")
def health_check_v1():
    return _build_health_payload()
