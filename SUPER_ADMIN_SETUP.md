# AarogyaSeva Super Admin Provisioning & Ownership

## Current Production State
- Checked via `railway ssh --service api`: `SUPER_ADMINS: []` (no `super_admin` account exists in production PostgreSQL yet).
- No default or hardcoded Super Admin password exists anywhere in source code.

## Provisioning Procedure (Backend CLI Only)
Once you provide your explicit Super Admin email address, run inside the production Railway container:

```bash
railway ssh --service api -- python -m app.cli.provision_super_admin --email <your-email>
```

- Preserves any existing `super_admin` unless `--create-additional` is passed.
- Refuses to auto-promote existing `patient`, `healthcare_professional`, `clinic_staff`, or `healthcare_worker` accounts.
- Generates a random one-time password (`secrets.token_urlsafe(18)`) printed only in the interactive terminal output, and records a `SUPER_ADMIN_PROVISIONED` audit event.

## First-Login Security Steps
1. Sign in at `https://aarogyaseva.pages.dev/login` using your email and one-time password.
2. Change your password immediately in **Profile / Account Security**.
3. Open `/admin/mfa` (**My Account**) and enroll **TOTP MFA** with an authenticator app.
4. Ownership safeguards prevent deleting, suspending, or demoting the final active `super_admin`.
