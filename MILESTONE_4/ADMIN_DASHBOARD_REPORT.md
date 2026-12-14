# Milestone 4 — Admin Dashboard Report

Route: `/admin/dashboard` (`frontend/src/pages/AdminPortalPage.tsx`).

## Implemented Permission-Gated Modules
- **Executive Overview (`/admin/dashboard`):** Real DB counts for total users, patients, doctors, clinic staff, ASHA workers, administrators, active/inactive users, pending verifications, recent registrations, API/DB health.
- **User Management (`/admin/users`):** Search, role/status filters, pagination, `Create User & Invite`, suspend/activate, role change (anti-escalation), session revocation, Super Admin delete.
- **Directories:** Patient Directory (PHI masked + audited break-glass), Doctor Directory (`/admin/doctors`), Clinic Staff (`/admin/clinic-staff`), ASHA Worker Directory (`/admin/asha-workers`), Administrative Staff (`/admin/staff`), Account Verification (`/admin/verification`).
- **Monitoring & Governance:** User Activity (`/admin/activity`), Auth Monitoring (`/admin/auth-monitoring`), Audit Logs (`/admin/audit-logs` + CSV export), AI Services (`/admin/ai-services`), Gemini Live Monitoring (`/admin/voice`), System Health & SMTP Test (`/admin/system-health`), Website & PWA (`/admin/pwa`), Feature Flags, Database & Backups, Security Center, My Account (TOTP MFA).
