# Milestone 4 — Super Admin & User Management

## 1. Production Super Admin Status
- Checked via `railway ssh --service api`: `SUPER_ADMINS: []` (0 `super_admin` accounts exist in production PostgreSQL).
- Provisioning CLI (`backend/app/cli/provision_super_admin.py`) requires an explicit `--email`, refuses to auto-promote existing patients/doctors/workers, generates a random one-time password, and logs `SUPER_ADMIN_PROVISIONED`.

## 2. User Creation & Invitations
- `POST /api/v1/admin/users/create` supports creating all 10 non-Super-Admin roles (`patient`, `healthcare_professional`, `clinic_staff`, `healthcare_worker`, `platform_admin`, `operations_admin`, `clinical_reviewer`, `user_support_admin`, `content_manager`, `security_auditor`).
- Never emails plaintext passwords; issues a 48h single-use `account_invite` JWT accepted via `POST /api/v1/auth/invitation/accept`.
- `POST /api/v1/admin/staff` requires Super Admin + `confirm_password` reauthentication.
