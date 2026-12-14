# AarogyaSeva — Milestone 4 Final Execution Plan

1. **Phase Zero (Audit & Backups):** Verify Git, Railway, Cloudflare, DB backups, and Playwright/Chrome availability.
2. **Phase One (HTTPS Transactional Email):** Refactor `email_service.py` to an `EmailProvider` abstraction supporting **Resend HTTPS API** (`EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO`) + optional SMTP transport, avoiding Railway's blocked port `587`.
3. **Phase Two (SMS OTP Provider Abstraction):** Verify `SMSProvider` in `sms_service.py` with `health_check()` and accurate status reporting (Twilio / MSG91 / disabled).
4. **Phase Three (Primary Super Admin & Admin Dashboard):** Preserve `provision_super_admin.py` and unified `/login`; request owner's email if still missing.
5. **Phase Four (Gemini Live Voice):** Verify `GEMINI_API_KEY` live connectivity against Gemini Live API from Railway / local probe without exposing secrets.
6. **Phase Five & Six (PWA & Playwright Manual Browser Testing):** Run Playwright against `https://aarogyaseva.pages.dev` with an isolated profile, capturing screenshots in `MILESTONE_4_FINAL/SCREENSHOTS/`.
7. **Phase Seven–Ten (Regression, Deployment, Documentation):** Run full pytest + Vite build, deploy safe changes, and deliver `MILESTONE_4_FINAL/` reports with honest acceptance statuses.
