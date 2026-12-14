# AarogyaSeva — Production Backup & Rollback Report

## 1. Existing Verified Logical Backups
Located outside the Git repository at `%USERPROFILE%\aarogya-backups\`:
- `aarogyaseva_prod_20261209_191537.dump` (`207,833` bytes)
- `aarogyaseva_prod_pre_deploy_20261210_172204.dump` (`207,833` bytes)

## 2. Schema & Migration Policy
- Production PostgreSQL 18.7 is at Alembic revision `009_phase5_realtime_voice`.
- **Zero destructive migrations** are planned or required for Milestone 4 Final; all fixes operate on existing tables (`users`, `otp_challenges`, `user_sessions`, `audit_events`, `sms_delivery_logs`, `voice_sessions`).

## 3. Rollback Strategy
- **Backend (Railway):** Instant rollback via Railway dashboard/CLI to previous healthy deployment `f2f64d95-d427-47de-af57-f0eea14642c9`.
- **Frontend (Cloudflare Pages):** Instant rollback via Cloudflare Pages deployment history (`https://5c998956.aarogyaseva.pages.dev`).
- **Database:** Restore from `aarogyaseva_prod_pre_deploy_20261210_172204.dump` into a clean PostgreSQL 18 instance if ever required.
