# Milestone 4 — SMTP & OTP Report

## 1. Production Railway Audit Finding
- Railway `api` had `SMTP_PROVIDER`, `SMTP_HOST`, `SMTP_FROM`, `SMTP_FROM_NAME`, and `SMTP_password` (lowercase) configured, but lacked `SMTP_USERNAME` and `SMTP_PASSWORD` / `SMTP_FROM_EMAIL`.
- Updated `backend/app/services/email_service.py` to support `SMTP_FROM` and `SMTP_password` plus `from_email` fallback for `username`.
- Live inbox email delivery has **not yet been verified** in production until the updated backend is deployed and a test email is sent to an owner-designated mailbox.

## 2. Email OTP & Password Recovery
- 6-digit CSPRNG OTP, HMAC-SHA256 hashed in `otp_challenges`, 5-min expiry, max 5 attempts, 60s resend cooldown, per-account/per-IP hourly rate limits, single-use invalidation, and session revocation on password reset (`POST /api/v1/auth/recover/email-confirm`).
- Automated tests: **PASS** (under `SMTP_PROVIDER=dev_mock`).

## 3. SMS OTP Limitation
- Railway has `SMS_PROVIDER=enabled` without Twilio or MSG91 credentials. Fixed `/api/auth/methods` in `backend/app/api/auth.py` so it accurately reports `sms_otp_enabled: false` (`$0` mode).
