# Milestone 4 Final — Known Limitations

1. **Primary Super Admin Not Yet Provisioned:** `SUPER_ADMINS: []` in production PostgreSQL; awaiting owner email.
2. **Live Email Delivery Not Yet Configured:** Railway blocks outbound SMTP port `587` (`TimeoutError`); `ResendEmailProvider` is implemented and awaits `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, and `EMAIL_FROM` in Railway.
3. **SMS Mobile OTP Unavailable ($0 Mode):** Twilio/MSG91 require paid credits and Indian DLT registration.
4. **Physical Android Install & Live Mic-to-Speaker Voice:** Not verified without a physical Android phone and interactive audio hardware.
5. **Ephemeral Medical Document Uploads:** Guarded in production until persistent S3/R2 object storage is configured.
