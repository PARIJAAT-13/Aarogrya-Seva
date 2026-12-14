# AarogyaSeva — Phase Zero Access & Environment Audit

**Audit Date:** 2026-12-14  
**Repository HEAD:** `8281f2e` (`main` -> `https://github.com/PARIJAAT-13/Aarogrya-Seva.git`)

## 1. Platform & CLI Access
- **Railway CLI:** Authenticated (`Parijaat Srivastava`), project `aarogyaseva` (`8d38fbfc-42b2-431c-b1b7-f95664f3f6e3`), environment `production`, service `api` (`f2f64d95-d427-47de-af57-f0eea14642c9`, Online), database `Postgres` (Online).
- **Cloudflare Wrangler:** Checked via `npx wrangler whoami` (verified `parijaatsrivastav@gmail.com` / `017a83de5074d555b0b0383b4ecb255b` required for `aarogyaseva` Pages).
- **Browser Automation:** Python `playwright` (`playwright_py: True`) + `C:\Program Files\Google\Chrome\Application\chrome.exe` available for isolated-profile browser testing.

## 2. Production Environment Variables (Names Only)
- **Configured:** `ENFORCE_ADMIN_MFA`, `GEMINI_API_KEY`, `MFA_ENCRYPTION_KEY`, `SMS_PROVIDER`, `SMTP_FROM`, `SMTP_FROM_NAME`, `SMTP_HOST`, `SMTP_password`, `SMTP_PROVIDER`.
- **Missing for HTTPS Email / SMS / Super Admin:**
  - `EMAIL_PROVIDER`, `RESEND_API_KEY` (or Brevo HTTP API key) — needed because Railway blocks outbound SMTP port `587` (`TimeoutError`).
  - `TWILIO_*` / `MSG91_*` — no paid SMS gateway configured (`sms_otp_enabled: false`).
  - `SUPER_ADMINS: []` — no `super_admin` exists in production PostgreSQL yet.
