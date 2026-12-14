# Milestone 4 — SMTP & OTP Report

## 1. Production Railway Audit & Live Probe Finding
- Railway `api` had `SMTP_PROVIDER`, `SMTP_HOST`, `SMTP_FROM`, `SMTP_FROM_NAME`, and `SMTP_password` (lowercase) configured, but lacked `SMTP_USERNAME` and `SMTP_PASSWORD` / `SMTP_FROM_EMAIL`.
- Updated `backend/app/services/email_service.py` to support `SMTP_FROM` and `SMTP_password` plus `from_email` fallback for `username`.
- After deploying (`f2f64d95-d427-47de-af57-f0eea14642c9`), `GET /api/auth/methods` accurately reports `"email_otp_enabled": true, "sms_otp_enabled": false`.
- **Live SMTP Probe on Railway (`test_smtp_health()`):**
  - `configured: True`, `port: 587`, `use_tls: True`
  - `smtp_connected: False`, `authenticated: False`, `test_email_sent: False`, `error: "TimeoutError"`
  - Outbound TCP port `587` timed out from the Railway container (Railway restricts outbound SMTP ports on free/trial plans; an HTTPS-based free email API over port `443` such as Brevo HTTP API or Resend is required if Railway blocks port 587/465).

## 2. Email OTP & Password Recovery
- 6-digit CSPRNG OTP, HMAC-SHA256 hashed in `otp_challenges`, 5-min expiry, max 5 attempts, 60s resend cooldown, per-account/per-IP hourly rate limits, single-use invalidation, and session revocation on password reset (`POST /api/v1/auth/recover/email-confirm`).
- Automated tests: **PASS** (under `SMTP_PROVIDER=dev_mock`).

## 3. SMS OTP Limitation
- Railway has `SMS_PROVIDER=enabled` without Twilio or MSG91 credentials. Fixed `/api/auth/methods` in `backend/app/api/auth.py` so it accurately reports `sms_otp_enabled: false` (`$0` mode).
