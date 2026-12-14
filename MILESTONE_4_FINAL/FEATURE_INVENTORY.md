# Milestone 4 Final — Feature Inventory

| Feature | Status | Evidence / Notes |
|---|---|---|
| Unified Login (`/login`) | **PASS** | Playwright `J1_UNIFIED_LOGIN_DESKTOP` & `J4_INVALID_LOGIN_GENERIC_ERR` (`01_unified_login_desktop.png`, `03_invalid_login_generic_error.png`) |
| Unauthenticated Route Guards | **PASS** | Playwright `J3_UNAUTH_REDIRECT_*` for `/admin/dashboard`, `/doctor`, `/asha`, `/patient/dashboard` |
| Forgot Password UI | **PASS** | Playwright `J2_FORGOT_PASSWORD_UI` (`02_forgot_password_email_otp.png`) |
| RBAC & Role Hierarchy (11 roles) | **PASS** | Automated `test_admin_portal_complete.py`, `test_phase3_admin_portal.py`, `test_milestone4_workflows.py` |
| Resend HTTPS Email Provider | **PARTIALLY WORKING** | `ResendEmailProvider` implemented & unit-tested; Railway `RESEND_API_KEY` not yet set; port 587 SMTP timed out (`TimeoutError`) |
| SMS Mobile OTP | **BLOCKED** | `SMS_PROVIDER` disabled (`sms_otp_enabled: false`); no paid Twilio/MSG91 credits configured |
| Primary Super Admin Provisioning | **BLOCKED** | `SUPER_ADMINS: []` in production PostgreSQL; awaiting owner email |
| Admin Dashboard & Activity | **PASS** (automated) / **NOT VERIFIED** (live browser) | Backend APIs & React modules verified; live browser walkthrough awaits Super Admin provisioning |
| Gemini Live Voice | **PARTIALLY WORKING** | Live Railway probe returned `42,240` PCM bytes + `"Namaste."`; browser mic-to-speaker test **NOT VERIFIED** |
| PWA Shell, SW & Offline Banner | **PASS** (browser) / **NOT VERIFIED** (physical Android) | Playwright `J5_PWA_SW_OFFLINE_MOBILE` (`04_unified_login_mobile.png`, `05_pwa_offline_banner_mobile.png`) |
