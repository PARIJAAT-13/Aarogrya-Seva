# AarogyaSeva 2.0 — Technical Audit

**Audit Date:** 2026-12-11  
**Scope:** Existing Frontend (`frontend/`), Backend (`backend/`), Database (`PostgreSQL` / `SQLite` fallback), PWA (`frontend/public/`), and Production Infrastructure (`Railway`, `Cloudflare Pages`).

## 1. Architecture Summary
- **Frontend:** React + TypeScript + Vite + Tailwind CSS (`https://aarogyaseva.pages.dev`).
- **Backend:** FastAPI + Python + SQLAlchemy + Alembic (`https://api-production-3381599e.up.railway.app`).
- **Database:** Railway PostgreSQL 18.7 (Alembic revision `009_phase5_realtime_voice`).
- **AI & Voice:** Gemini Live API (`google-genai`, `gemini-2.5-flash-native-audio-preview-12-2025` via `WS /api/v1/voice/live/ws`) + OpenAI fallback for text simplification/translation.

## 2. Subsystem Findings

| Subsystem | Current State | Gaps / Action Needed |
|---|---|---|
| **Unified Login** | Single `/login` page with email/mobile + password + forgot password; `/admin/login` redirects to `/login`. | Forgot password currently calls SMS `/auth/recover/request`; wire Email OTP (`recover_email` + `/auth/recover/email-confirm`) so recovery works at $0 without SMS. |
| **RBAC & Hierarchy** | 11 roles in `UserRole` (`super_admin`, `admin`, `platform_admin`, `operations_admin`, `clinical_reviewer`, `healthcare_professional`, `healthcare_worker`, `user_support_admin`, `content_manager`, `security_auditor`, `patient`). | Add `clinic_staff` support (or scoped clinic staff role/metadata) and unified user creation + invitation workflow (`POST /api/v1/admin/users/create`). |
| **SMTP Email System** | `email_service.py` supports `disabled`, `dev_mock`, and basic `smtp` plain-text OTP (`SMTP_USER`). | Add `SMTP_USERNAME`, `SMTP_FROM_NAME`, `SMTP_USE_SSL`, 9 responsive HTML templates, delivery status logging, and SMTP health check endpoint. Production Railway env vars (`SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`) are not yet configured. |
| **OTP Authentication** | `otp_service.py` + `auth.py` implement 6-digit CSPRNG OTPs, HMAC hashing, 5-min expiry, attempt limits, cooldowns, and rate limits. SMS provider is `disabled` (zero-cost). | Keep SMS honestly disabled; make Email OTP primary for verification, password recovery, and admin/user invitations. |
| **Super Admin Ownership** | `backend/app/cli/provision_super_admin.py` exists; production DB currently has `0` `super_admin` accounts (`SUPER_ADMINS: []`). | Awaiting owner's explicit email address to run provisioning on Railway PostgreSQL. |
| **Admin Dashboard** | 18 sidebar sections in `AdminPortalPage.tsx`, user activity & auth monitoring, system health, Gemini Live monitoring. | Add Clinic Staff management, User Creation + Invitation UI, and Website/PWA Overview module. |
| **PWA** | `manifest.webmanifest`, `sw.js` (with `NEVER_CACHE_PATH_PREFIXES`), and 192/512/maskable PNG icons exist. | Add manifest `shortcuts`, in-app Install button (`beforeinstallprompt`), SW update prompt, offline indicator, and VAPID push subscription scaffolding. |
