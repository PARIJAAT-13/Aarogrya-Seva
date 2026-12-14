# Milestone 4 — Deployment Report

**Cost Incurred:** **$0** (No billing enabled, no paid upgrades).

## Current Live Production State
- **Railway (`api`):** Deployment `f2f64d95-d427-47de-af57-f0eea14642c9` (`SUCCESS`) at `https://api-production-3381599e.up.railway.app` (`GET /api/v1/health` → `200`, `GET /api/auth/methods` → `200` with `email_otp_enabled: true, sms_otp_enabled: false`).
- **Cloudflare Pages (`aarogyaseva`):** Deployment `https://5c998956.aarogyaseva.pages.dev` (`https://aarogyaseva.pages.dev`) (`GET /login` → `200`, `GET /manifest.webmanifest` → `200`).
- **Database:** Railway PostgreSQL 18.7 at Alembic revision `009_phase5_realtime_voice` (`SUPER_ADMINS: []`).
