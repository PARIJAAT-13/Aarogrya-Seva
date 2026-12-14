# Milestone 4 — Deployment Report

**Cost Incurred:** **$0** (No billing enabled, no paid upgrades).

## Current Live Production State
- **Railway (`api`):** Deployment `daf13653-f0d6-4073-ab76-859f0e9ed698` (`SUCCESS`) at `https://api-production-3381599e.up.railway.app` (`GET /api/v1/health` → `200`).
  - *Note:* Latest local Milestone 4 fixes (`email_service.py` `SMTP_FROM`/`SMTP_password` aliases and `auth.py` `sms_otp_enabled` fix) are awaiting deployment after test verification and owner approval.
- **Cloudflare Pages (`aarogyaseva`):** Deployment `https://5c998956.aarogyaseva.pages.dev` (`https://aarogyaseva.pages.dev`) (`GET /login` → `200`, `GET /manifest.webmanifest` → `200`).
- **Database:** Railway PostgreSQL 18.7 at Alembic revision `009_phase5_realtime_voice` (`SUPER_ADMINS: []`).
