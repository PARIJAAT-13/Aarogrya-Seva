# Milestone 4 — Technical Architecture

- **Frontend:** React 18, TypeScript, Vite 8, Tailwind CSS, React Router (`frontend/src/`), hosted on Cloudflare Pages (`https://aarogyaseva.pages.dev`).
- **Backend:** Python 3.10+, FastAPI, SQLAlchemy, Alembic (`backend/app/`), hosted on Railway (`https://api-production-3381599e.up.railway.app`).
- **Database:** Railway PostgreSQL 18.7 (Alembic `009_phase5_realtime_voice`), SQLite fallback for local automated testing.
- **Voice AI:** Gemini Live API (`google-genai`, `gemini-2.5-flash-native-audio-preview-12-2025`) over `WS /api/v1/voice/live/ws` (16kHz PCM up, 24kHz PCM down, barge-in interruption, `include_personal_context=False`).
- **Email & Auth:** Free SMTP (`STARTTLS`/`SSL`), CSPRNG 6-digit HMAC-hashed OTPs, JWT with `jti` + `token_version`, TOTP MFA (`pyotp`), SHA-256 hash-chained `audit_events`.
