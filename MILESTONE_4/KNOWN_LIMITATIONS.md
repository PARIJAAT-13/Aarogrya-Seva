# Milestone 4 — Known Limitations

1. **Primary Super Admin Not Yet Provisioned:** `SUPER_ADMINS: []` in production PostgreSQL; awaiting owner's explicit email address.
2. **Live SMTP Delivery Blocked on Railway Port 587:** `test_smtp_health()` inside the Railway container returned `error: "TimeoutError"` on port `587` (outbound SMTP ports are restricted on Railway free/trial tiers; an HTTPS port-443 free email API such as Brevo HTTP API or Resend is needed for production delivery).
3. **SMS Mobile OTP Unavailable ($0 Mode):** No paid SMS gateway (`twilio`/`msg91`) is configured.
4. **Ephemeral Document Upload Guarded:** Production medical document uploads remain disabled until free/persistent S3/R2 object storage is configured.
5. **Manual Browser & Physical Android PWA Testing Blocked:** Chrome remote debugging (`DevToolsActivePort`) was unavailable and no physical Android device was attached.
6. **Gemini Live Mic-to-Speaker:** Backend WS and mocked tests pass; live browser microphone-to-speaker audio was not tested without Chrome DevTools.
