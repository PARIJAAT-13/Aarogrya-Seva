# Milestone 4 — Technical Audit

## 1. Production Defects Found & Fixed During Milestone 4 Audit
1. **Railway SMTP Variable Mismatch (`email_otp_enabled: false` in prod):**
   - **Root Cause:** Railway `api` was configured with `SMTP_FROM` (instead of `SMTP_FROM_EMAIL`), `SMTP_password` (lowercase `password` instead of `SMTP_PASSWORD`), and no `SMTP_USERNAME`. As a result, `is_email_otp_configured()` returned `False` and `GET /api/auth/methods` reported `email_otp_enabled: false`.
   - **Fix:** Updated `_get_smtp_config()` in `backend/app/services/email_service.py` to accept `SMTP_FROM` as fallback for `SMTP_FROM_EMAIL`, `SMTP_password` as fallback for `SMTP_PASSWORD`, and `from_email` as fallback for `username` (verified by `test_smtp_railway_lowercase_and_from_aliases`).
2. **Misleading `sms_otp_enabled: true` in `/api/auth/methods`:**
   - **Root Cause:** Railway had `SMS_PROVIDER=enabled` without Twilio or MSG91 credentials, and `auth.py` checked `sms_provider != "disabled"`.
   - **Fix:** Updated `/api/auth/methods` in `backend/app/api/auth.py` to report `sms_otp_enabled: true` only when `twilio` or `msg91` credentials are actually present (or `dev_mock` in non-production).

## 2. Database & Migration State
- Production PostgreSQL 18.7 is at Alembic revision `009_phase5_realtime_voice` with `0` `super_admin` accounts (`SUPER_ADMINS: []`).
- Zero destructive migrations were added in Milestone 4.
