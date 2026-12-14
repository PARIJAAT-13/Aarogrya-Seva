# Owner Action Required for Full Acceptance

1. **Provide Primary Super Admin Email:** Reply with the email address you want for the primary Super Admin so I can run `railway ssh --service api -- python -m app.cli.provision_super_admin --email <your-email>`.
2. **Configure Free Resend HTTPS Email in Railway `api` Variables:**
   - Create a free Resend account (`3,000` emails/month, `$0`).
   - Add in Railway Variables: `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=<your-key>`, `EMAIL_FROM=onboarding@resend.dev` (or your verified domain sender), `EMAIL_FROM_NAME=AarogyaSeva`.
   - Provide a test recipient email (for `onboarding@resend.dev`, it must be your Resend account email) to verify live inbox delivery.
3. **Optional SMS OTP:** Requires paid Twilio/MSG91 credits and Indian DLT registration (`$0` constraint keeps SMS disabled).
4. **Physical Android PWA Check:** Open `https://aarogyaseva.pages.dev` in Android Chrome → Install App → confirm standalone launch.
