# AarogyaSeva SMTP Email Setup Guide

## Recommended Free SMTP Provider
- **Gmail SMTP (Free with Google App Password)** or **Brevo Free Tier (300 emails/day, $0)**.
- No paid subscription or billing is required.

## Required Railway `api` Environment Variables
Set these in Railway (`aarogyaseva` -> `api` -> **Variables**):
- `SMTP_PROVIDER=smtp`
- `SMTP_HOST=smtp.gmail.com` (or `smtp-relay.brevo.com`)
- `SMTP_PORT=587` (or `465` if `SMTP_USE_SSL=true`)
- `SMTP_USERNAME=<your-smtp-username-or-gmail>`
- `SMTP_PASSWORD=<your-app-password-or-smtp-key>`
- `SMTP_FROM_EMAIL=<verified-sender-email>`
- `SMTP_FROM_NAME=AarogyaSeva`
- `SMTP_USE_TLS=true`
- `SMTP_USE_SSL=false`
- `FRONTEND_BASE_URL=https://aarogyaseva.pages.dev`

## Templates Implemented (`backend/app/services/email_service.py`)
1. `welcome`
2. `email_verification_otp`
3. `password_reset_otp`
4. `account_created`
5. `admin_invitation`
6. `doctor_approved`
7. `clinic_staff_created`
8. `security_notification`
9. `password_changed`

## Verification
Use `/admin/system-health` -> **Test SMTP Delivery** (`POST /api/v1/admin/smtp/test`) after setting Railway variables to verify TCP, TLS/SSL, authentication, and real inbox delivery.
