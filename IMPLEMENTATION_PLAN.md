# AarogyaSeva 2.0 — Implementation Plan

1. **Phase 1 — Audit (Completed):** Inspect frontend, backend, database, SMTP, OTP, PWA, and Railway/Cloudflare config; publish `TECHNICAL_AUDIT.md`, `IMPLEMENTATION_PLAN.md`, `SECURITY_AUDIT.md`, `PWA_AUDIT.md`.
2. **Phase 2 — Complete SMTP Email System:**
   - Extend `backend/app/core/config.py` with `SMTP_USERNAME` (aliased with `SMTP_USER`), `SMTP_FROM_NAME`, `SMTP_USE_SSL`.
   - Upgrade `backend/app/services/email_service.py` with 9 responsive AarogyaSeva HTML templates, delivery error handling, non-sensitive delivery logging, and `test_smtp_connection()` health check.
   - Add `GET /api/v1/admin/smtp/health` and `POST /api/v1/admin/smtp/test` (Super Admin / Platform Admin).
3. **Phase 3 — Working Email OTP & Password Recovery:**
   - Preserve CSPRNG 6-digit hashed OTPs, 5-min expiry, single-use, attempt lockouts, and cooldowns.
   - Wire `LoginPage.tsx` Forgot Password to Email OTP (`/auth/email-otp/request` with `purpose: "recover_email"` + `/auth/recover/email-confirm`), keeping SMS OTP honestly marked unavailable without a free SMS provider.
4. **Phase 4 — Super Admin Ownership:**
   - Preserve `backend/app/cli/provision_super_admin.py`, final Super Admin deletion/demotion/suspension guards, and request owner's explicit email before running production provisioning on Railway.
5. **Phase 5 — User Creation, Clinic Staff & Role Appointment:**
   - Add `clinic_staff` role in `UserRole` + `rbac.py` (with clinic, department, designation, and explicit permissions).
   - Add `POST /api/v1/admin/users/create` (Super Admin / authorized admins) creating Patient, Doctor, Clinic Staff, ASHA Worker, or Admin staff, issuing a signed single-use invitation token, and sending an HTML invitation email (never emailing plaintext passwords).
   - Add `POST /api/v1/auth/invitation/accept` for invitees to verify email and set their own password.
6. **Phase 6 — Complete Super Admin Dashboard:**
   - Add Clinic Staff Management, User Creation modal/drawer, Website & PWA Overview module, and SMTP status in System Health.
7. **Phase 7 & 8 — UI/UX Polish & Complete PWA:**
   - Add `prefers-reduced-motion`-safe CSS transitions and skeleton states.
   - Enhance `manifest.webmanifest` shortcuts, `sw.js` update/offline handling, install prompt component, and VAPID browser push endpoints (free-tier, zero PHI in previews).
8. **Phase 9–12 — Security, Testing, Deployment & Documentation:**
   - Run full backend pytest suite + frontend `tsc -b && vite build`, deploy to Railway + Cloudflare Pages, and deliver all 9 required markdown reports.
