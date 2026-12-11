# AarogyaSeva 2.0 — Deployment Report

**Date:** 2026-12-11  
**Cost Incurred:** **$0** (No billing enabled, no paid upgrades).

## 1. Backend Deployment (Railway)
- **Project / Service:** `aarogyaseva` / `api`
- **Deployment ID:** `daf13653-f0d6-4073-ab76-859f0e9ed698` (`SUCCESS`)
- **Production URL:** `https://api-production-3381599e.up.railway.app`
- **Database:** Railway PostgreSQL 18.7 (Alembic revision `009_phase5_realtime_voice`; zero destructive schema changes).
- **Smoke Checks:**
  - `GET /api/v1/health` → `200` (`{"status":"healthy","database":"connected",...}`)
  - `GET /api/v1/admin/smtp/health` (unauthenticated) → `401`

## 2. Frontend & PWA Deployment (Cloudflare Pages)
- **Project:** `aarogyaseva` (`parijaatsrivastav@gmail.com`, Account ID `017a83de5074d555b0b0383b4ecb255b`)
- **Deployment URL:** `https://5c998956.aarogyaseva.pages.dev`
- **Production URL:** `https://aarogyaseva.pages.dev`
- **Smoke Checks:**
  - `GET https://aarogyaseva.pages.dev/login` → `200` (serves `index-CmCy-n2i.js`)
  - `GET https://aarogyaseva.pages.dev/manifest.webmanifest` → `200`

## 3. Remaining External Configuration Needed
1. **Super Admin Account:** Production DB has `0` `super_admin` accounts (`SUPER_ADMINS: []`). Provide your email to run `railway ssh --service api -- python -m app.cli.provision_super_admin --email <your-email>`.
2. **Free SMTP Credentials:** Set `SMTP_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME=AarogyaSeva`, `SMTP_USE_TLS=true` in Railway `api` Variables, then test via `/admin/system-health`.
3. **Optional Browser Web Push (Free):** Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` in Railway if browser push notifications are desired.
4. **SMS OTP:** Remains honestly disabled (`SMS_PROVIDER=disabled`) at $0 cost.
