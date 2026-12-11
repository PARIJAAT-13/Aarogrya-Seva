# AarogyaSeva OTP Authentication & Recovery

## Primary OTP Channel: Email OTP
- **Endpoints:** `POST /api/v1/auth/email-otp/request`, `POST /api/v1/auth/email-otp/verify`, `POST /api/v1/auth/recover/email-confirm`
- **Security Controls:**
  - Cryptographically secure 6-digit random OTP (`secrets.randbelow`).
  - HMAC-SHA256 hashed storage in `otp_challenges` (never plaintext).
  - 5-minute expiry (`OTP_EXPIRY_SECONDS=300`), max verification attempts (`OTP_MAX_ATTEMPTS=5`), resend cooldown (`OTP_RESEND_COOLDOWN_SECONDS=60`), per-account & per-IP hourly rate limits, single-use invalidation, and generic non-enumerating responses.
- **Forgot Password Flow (`/login`):** Uses Email OTP (`purpose="recover_email"`) + `/api/v1/auth/recover/email-confirm`, revoking all active sessions on reset.

## Mobile SMS OTP Limitation ($0 Mode)
- `SMS_PROVIDER` is set to `disabled` in Railway production because SMS gateways (Twilio/MSG91) require paid credits.
- AarogyaSeva never fakes SMS OTP delivery; Email OTP + Password + TOTP MFA remain fully supported.
