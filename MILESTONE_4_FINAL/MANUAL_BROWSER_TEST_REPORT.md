# Milestone 4 Final — Manual Browser Test Report

**Browser Engine:** Isolated-profile Google Chrome via Python Playwright against `https://aarogyaseva.pages.dev`.

| Test ID | Journey / Check | Expected Result | Actual Result | Status | Evidence |
|---|---|---|---|---|---|
| `J1_UNIFIED_LOGIN_DESKTOP` | Unified `/login` (1280x800) | Only clean login form, zero role-selection controls | Zero forbidden role controls; identifier, password, forgot password, Log In visible | **PASS** | `SCREENSHOTS/01_unified_login_desktop.png` |
| `J2_FORGOT_PASSWORD_UI` | Click "Forgot password?" | Email OTP password reset form opens | `input#rec-email` rendered cleanly | **PASS** | `SCREENSHOTS/02_forgot_password_email_otp.png` |
| `J3_UNAUTH_REDIRECT_*` | Visit `/admin/dashboard`, `/doctor`, `/asha`, `/patient/dashboard` signed out | Redirect to `/login` | All 4 redirected to `https://aarogyaseva.pages.dev/login` | **PASS** | Playwright URL assertions |
| `J4_INVALID_LOGIN_GENERIC_ERR` | Submit wrong password | Visible generic error alert | `alert=Invalid email address or password.` | **PASS** | `SCREENSHOTS/03_invalid_login_generic_error.png` |
| `J5_PWA_SW_OFFLINE_MOBILE` | Mobile `390x844` + SW + Offline | SW active, manifest 200, offline banner visible | `sw=True, manifest=True, offline_banner=True` | **PASS** | `SCREENSHOTS/04_unified_login_mobile.png`, `SCREENSHOTS/05_pwa_offline_banner_mobile.png` |
| `J6–J9_AUTHENTICATED_ROLE_E2E` | Live Patient/Doctor/ASHA/Admin/Email/Gemini Audio | Full interactive role walkthroughs | Blocked on Super Admin provisioning (`SUPER_ADMINS: []`), Resend key, and live mic hardware | **BLOCKED / NOT VERIFIED** | — |
