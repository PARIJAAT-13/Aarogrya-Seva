# Milestone 4 Final — Authentication & RBAC

- **Unified Login (`/login`):** Role-neutral email/mobile + password + show/hide toggle + Email OTP recovery. Verified in Playwright (`01_unified_login_desktop.png`, `04_unified_login_mobile.png`).
- **Backend Identity Resolution:** `POST /api/v1/auth/login` + `GET /api/v1/foundation/capabilities` resolves `patient` (`/patient/dashboard`), `healthcare_professional`/`clinic_staff` (`/doctor`), `healthcare_worker` (`/asha`), and admin roles (`/admin/dashboard`).
- **Security Controls:** `LOGIN_LOCKOUT` after 5 failed attempts in 15 min, `UserSession` + `token_version` revocation, TOTP MFA for admins, `RequirePermission(...)` on all admin routes, final `super_admin` deletion/demotion/suspension guard.
