# Milestone 4 Final — Technical Architecture

- **Frontend:** React + TypeScript + Vite + Tailwind CSS on Cloudflare Pages (`https://aarogyaseva.pages.dev`).
- **Backend:** FastAPI + Python + SQLAlchemy + Alembic on Railway (`https://api-production-3381599e.up.railway.app`).
- **Database:** Railway PostgreSQL 18.7 (`009_phase5_realtime_voice`).
- **Transactional Email:** `EmailProvider` abstraction (`ResendEmailProvider` HTTPS port `443` primary for Railway; `SmtpEmailProvider` optional).
- **Voice AI:** Gemini Live API (`gemini-2.5-flash-native-audio-preview-12-2025` via `google-genai` `WS /api/v1/voice/live/ws`).
- **PWA:** `manifest.webmanifest` + `/sw.js` static shell cache + `PwaControls.tsx`.
