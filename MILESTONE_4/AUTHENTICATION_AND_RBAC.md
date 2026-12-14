# Milestone 4 — Authentication & RBAC

## 1. Unified Login & Identity Resolution
- Public login route: `/login` (`/admin/login` redirects to `/login`).
- `POST /api/v1/auth/login` accepts `email` or `identifier` (email or E.164 mobile) + `password`, enforces 5-attempt / 15-minute lockout (`LOGIN_LOCKOUT`), and returns JWT + user summary (or MFA challenge).
- Frontend calls `/api/v1/foundation/capabilities` and redirects strictly based on backend role:
  - `patient` → `/patient/dashboard`
  - `healthcare_professional` / `clinic_staff` → `/doctor`
  - `healthcare_worker` → `/asha`
  - Admin roles → `/admin/dashboard`

## 2. Role Hierarchy (Backend-Enforced)
1. `super_admin` (and legacy `admin`): Full authority; protected against deleting/suspending/demoting the final active Super Admin.
2. `platform_admin`: Platform config, flags, AI/Voice/OTP, users, professionals.
3. `operations_admin`: Overview, user read, masked patients, professional verification, notifications, tickets.
4. `clinical_reviewer`: Consented clinical review, content approval, AI config.
5. `user_support_admin`: User read, masked patient support, tickets, notifications.
6. `content_manager`: Knowledge base & content approval, notifications.
7. `security_auditor`: Read-only audit logs, security monitoring, user activity, DB health.
8. Non-admin: `healthcare_professional` (Doctor), `clinic_staff`, `healthcare_worker` (ASHA), `patient`.
