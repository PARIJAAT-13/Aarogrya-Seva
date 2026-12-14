# Milestone 4 — Feature Inventory

| Feature | Frontend Location | Backend Endpoint | DB / External Dependency | Status |
|---|---|---|---|---|
| Unified Login | `frontend/src/pages/LoginPage.tsx` | `POST /api/v1/auth/login` | PostgreSQL `users`, `user_sessions` | **PASS** (automated) |
| Automatic Role Redirect | `frontend/src/App.tsx` | `GET /api/v1/foundation/capabilities` | PostgreSQL `roles`, `permissions` | **PASS** (automated) |
| Email OTP & Recovery | `frontend/src/pages/LoginPage.tsx` | `/api/v1/auth/email-otp/request`, `/recover/email-confirm` | `otp_challenges`, SMTP | **PASS** (mocked SMTP); **PARTIALLY WORKING** in prod until Railway backend redeploy + live mailbox test |
| SMS Mobile OTP | `backend/app/services/sms_service.py` | `POST /api/v1/auth/otp/request` | Twilio / MSG91 (paid) | **BLOCKED BY CONFIGURATION** ($0 mode, no paid SMS gateway) |
| SMTP Email Delivery | `backend/app/services/email_service.py` | `GET /admin/smtp/health`, `POST /admin/smtp/test` | Railway `SMTP_*` env vars | **PARTIALLY WORKING** (fixed `SMTP_FROM`/`SMTP_password` locally; awaiting Railway deploy & live inbox test) |
| Super Admin Provisioning | `backend/app/cli/provision_super_admin.py` | CLI only | PostgreSQL `users`, `audit_events` | **BLOCKED BY CONFIGURATION** (`SUPER_ADMINS: []` in prod; awaiting owner email) |
| User Creation & Invitations | `AdminUsersModule.tsx`, `AcceptInvitationPage.tsx` | `POST /admin/users/create`, `POST /auth/invitation/accept` | PostgreSQL, SMTP | **PASS** (automated) |
| Clinic Staff Management | `AdminDirectoryModules.tsx` | `GET /admin/professionals?role=clinic_staff` | PostgreSQL `healthcare_worker_profiles` | **PASS** (automated) |
| Doctor & ASHA Management | `AdminDirectoryModules.tsx` | `GET /admin/professionals`, `POST .../review` | PostgreSQL | **PASS** (automated) |
| Admin Dashboard & Activity | `AdminPortalPage.tsx`, `AdminActivityAndStaffModules.tsx` | `/admin/executive-overview`, `/admin/user-activity`, `/admin/staff` | PostgreSQL | **PASS** (automated) |
| Audit Logs | `AdminPortalPage.tsx` | `GET /admin/audit-logs`, `/export` | PostgreSQL `audit_events` | **PASS** (automated) |
| System Health & PWA Overview | `AdminSystemHealthModule.tsx` | `GET /admin/system-health` | PostgreSQL, Gemini, Storage, SW | **PASS** (automated) |
| Patient Medical AI & Vault | `frontend/src/pages/ai/*`, `patient/*` | `/api/ai/*`, `/api/v1/patient-portal/*` | PostgreSQL, OpenAI/fallback | **PASS** (automated) |
| Ephemeral Medical Uploads | `DocumentUploadModal.tsx` | `POST /api/medical-documents/upload` | S3/R2 object storage | **BLOCKED BY CONFIGURATION** (guarded in prod at $0 without R2/S3) |
| Gemini Live Voice | `SevakAssistantPreviewPage.tsx`, `geminiLiveVoice.ts` | `WS /api/v1/voice/live/ws` | `GEMINI_API_KEY` (set in Railway) | **PARTIALLY WORKING** (backend/WS mocked tests PASS; live mic-to-speaker browser test **NOT VERIFIED**) |
| PWA Install & Offline Shell | `manifest.webmanifest`, `sw.js`, `PwaControls.tsx` | Static assets | Browser SW & `beforeinstallprompt` | **PARTIALLY WORKING** (manifest/icons/SW validated; Android install **NOT VERIFIED**) |
