# Milestone 4 — Security Audit

- **Authentication:** `bcrypt`/`passlib` hashing, JWT with `jti` + `token_version`, 5-attempt 15-minute `LOGIN_LOCKOUT`, generic login errors, server-side session revocation on logout/suspension/password reset.
- **RBAC & Anti-Escalation:** Backend `RequirePermission(...)` on every admin endpoint; non-admins receive `403`; self-role elevation blocked; final active `super_admin` protected from deletion, suspension, or demotion.
- **Audit Trail:** Append-only SHA-256 hash-chained `audit_events`; zero passwords, OTPs, or tokens stored.
- **Secret & PHI Protection:** SMTP/Gemini/MFA secrets stay server-side; `NEVER_CACHE_PATH_PREFIXES` prevents PWA caching of private records; `include_personal_context=False` on Gemini Live.
