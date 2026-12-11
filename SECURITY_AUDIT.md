# AarogyaSeva 2.0 — Security Audit

## 1. Verified Controls
- **Authentication & Sessions:** Password hashing (`bcrypt`/`passlib`), JWT with `jti` + `token_version`, server-side `UserSession` revocation on logout/suspension/role change, and 5-attempt 15-minute `LOGIN_LOCKOUT` rate limiting.
- **RBAC Enforcement:** Every `/api/v1/admin/*` route enforces `RequirePermission(...)` on the backend. Non-admin roles (`patient`, `healthcare_professional`, `healthcare_worker`) receive HTTP `403`.
- **Privilege Escalation & Ownership Guards:** Administrators cannot elevate their own role or assign roles `>=` their authority rank. Final active `super_admin` cannot be deleted, suspended, or demoted.
- **Audit Trail:** Append-only `AuditEvent` table with SHA-256 hash chaining (`verify_audit_chain`), no `PUT`/`PATCH`/`DELETE` endpoints, and zero passwords/OTPs/tokens stored in logs.
- **PHI & AI Privacy:** Gemini Live voice sessions enforce `include_personal_context=False` so identifiable medical records are not sent to free-tier Gemini.

## 2. Hardening Actions for AarogyaSeva 2.0
1. **Never Email Plaintext Passwords:** User creation by Super Admin must send a signed single-use invitation/setup link (`purpose="account_invite"`) so users set their own password after email verification.
2. **SMTP Secret Isolation:** Store `SMTP_PASSWORD` only in Railway environment variables; never expose SMTP credentials or VAPID private keys to frontend bundles or `/admin/system-health`.
3. **PWA Cache Isolation:** Maintain `NEVER_CACHE_PATH_PREFIXES` and `Authorization` header exclusion in `sw.js` so authenticated medical records and tokens are never stored in shared browser caches.
4. **Push Notification Privacy:** Never include diagnoses, lab values, or patient names in Web Push payloads.
