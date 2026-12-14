from typing import List, Union
from pydantic_settings import BaseSettings
from pydantic import AnyHttpUrl, field_validator
import os
import json

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DEFAULT_SQLITE_PATH = os.path.join(BACKEND_DIR, "rural_health.db").replace("\\", "/")
DEFAULT_SQLITE_URL = f"sqlite:///{DEFAULT_SQLITE_PATH}"

class Settings(BaseSettings):
    PROJECT_NAME: str = "AarogyaSeva - Rural Healthcare Assistance Platform"
    ENVIRONMENT: str = "development"
    API_V1_STR: str = "/api"
    SECRET_KEY: str = "rural-healthcare-super-secret-jwt-key-for-milestone-one-development"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # Database
    DATABASE_URL: str = DEFAULT_SQLITE_URL

    # PostgreSQL params (for docker/standalone setups)
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    POSTGRES_DB: str = "rural_health_db"
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_PORT: int = 5432

    # File uploads & Persistent Object Storage (local | s3 for Cloudflare R2 / AWS S3)
    STORAGE_PROVIDER: str = "local"
    UPLOAD_DIR: str = os.path.join(BACKEND_DIR, "uploads")
    MAX_UPLOAD_SIZE_MB: int = 10
    ALLOWED_EXTENSIONS: List[str] = ["pdf", "jpg", "jpeg", "png"]
    DOCUMENT_DEFAULT_RETENTION_DAYS: int = 2555
    S3_BUCKET_NAME: str = ""
    S3_ENDPOINT_URL: str = ""
    S3_ACCESS_KEY_ID: str = ""
    S3_SECRET_ACCESS_KEY: str = ""
    S3_REGION: str = "auto"

    # Platform Controls & Observability
    STRUCTURED_JSON_LOGS: bool = True
    ENABLE_DEMO_SHORTCUTS: bool = False

    # Phase 2: Mobile OTP, SMS Provider & Admin MFA
    OTP_EXPIRY_SECONDS: int = 300
    OTP_RESEND_COOLDOWN_SECONDS: int = 60
    OTP_MAX_ATTEMPTS: int = 5
    OTP_PHONE_HOURLY_LIMIT: int = 5
    OTP_IP_HOURLY_LIMIT: int = 15
    SMS_PROVIDER: str = "disabled"  # disabled | dev_mock | twilio | msg91
    SMS_MAX_RETRIES: int = 2
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_FROM_NUMBER: str = ""
    MSG91_AUTH_KEY: str = ""
    MSG91_TEMPLATE_ID: str = ""
    MSG91_SENDER_ID: str = ""
    MFA_ENCRYPTION_KEY: str = ""
    ENFORCE_ADMIN_MFA: bool = False
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14

    # Phase 3 & Milestone 4 (Zero-Cost): HTTPS Transactional Email (Resend) + Optional SMTP
    EMAIL_PROVIDER: str = ""  # resend | smtp | dev_mock | disabled (falls back to SMTP_PROVIDER)
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = ""
    EMAIL_FROM_NAME: str = "AarogyaSeva"
    EMAIL_REPLY_TO: str = ""
    SMTP_PROVIDER: str = "disabled"  # disabled | dev_mock | smtp
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_FROM_NAME: str = "AarogyaSeva"
    SMTP_USE_TLS: bool = True
    SMTP_USE_SSL: bool = False
    FRONTEND_BASE_URL: str = "https://aarogyaseva.pages.dev"

    # Optional Web Push (VAPID)
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "mailto:support@aarogyaseva.org"

    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5175",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ]

    # Milestone 2: OpenAI API Configuration & Cost Controls
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-5.4-mini"
    OPENAI_MAX_OUTPUT_TOKENS: int = 1000
    AI_RATE_LIMIT_PER_MINUTE: int = 20
    AI_DAILY_LIMIT_PER_USER: int = 200
    AI_MONTHLY_BUDGET_USD: float = 100.0

    # Phase 5: Real-Time Conversational Voice AI (Gemini Live Primary + OpenAI Isolated)
    VOICE_PROVIDER: str = "gemini_live"
    GEMINI_API_KEY: str = ""
    GEMINI_LIVE_MODEL: str = "gemini-2.5-flash-native-audio-preview-12-2025"
    GEMINI_LIVE_ENABLED: bool = True
    GEMINI_DEFAULT_VOICE: str = "Aoede"
    OPENAI_REALTIME_MODEL: str = "gpt-realtime-2.1"
    OPENAI_LIVE_STT_MODEL: str = "gpt-live-transcribe"
    OPENAI_TTS_MODEL: str = "tts-1"
    OPENAI_STT_MODEL: str = "gpt-transcribe"
    OPENAI_DEFAULT_VOICE: str = "coral"
    VOICE_SESSION_MAX_SECONDS: int = 600
    VOICE_DAILY_SESSIONS_PER_USER: int = 20
    VOICE_DAILY_AUDIO_SECONDS_PER_USER: int = 1800

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def assemble_database_url(cls, v: Union[str, None]) -> str:
        if not v or v.strip() == "" or v == "sqlite:///./rural_health.db":
            return DEFAULT_SQLITE_URL
        if v.startswith("postgres://"):
            return "postgresql://" + v[len("postgres://"):]
        if v.startswith("sqlite:///./") or v.startswith("sqlite:////."):
            rel_name = v.split("///./")[-1]
            abs_path = os.path.join(BACKEND_DIR, rel_name).replace("\\", "/")
            return f"sqlite:///{abs_path}"
        return v

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",")]
        elif isinstance(v, str) and v.startswith("["):
            return json.loads(v)
        return v

    class Config:
        case_sensitive = True
        env_file = (os.path.join(BACKEND_DIR, ".env"), ".env")
        extra = "allow"

settings = Settings()

# Ensure uploads directory exists
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)

