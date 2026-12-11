# AarogyaSeva 2.0 — Test Report

**Date:** 2026-12-11

## 1. Backend Automated Test Suite
- **Command:** `$env:PYTHONPATH='backend'; python -m pytest backend/tests -q --tb=short`
- **Result:** **77 passed**, 0 failed (duration `201.24s`).
- **Covered Suites:**
  - `test_api.py` (core auth, patient/doctor/admin flows, documents, content)
  - `test_milestone2_ai.py` & `test_openai_integration.py` (OCR, translation, simplification, NER, symptoms, knowledge base, cost controls)
  - `test_milestone3.py` (family profiles, ASHA consent, Sevak chat, reminders, 8 languages, isolation)
  - `test_phase1_foundation.py` (RBAC, audit chain, session revocation, storage)
  - `test_phase2_auth.py` (E.164 phone validation, OTP expiry/lockout/cooldown/limits, TOTP MFA, session rotation)
  - `test_phase3_admin_portal.py` (admin RBAC boundaries, patient masking, break-glass, professional verification, AI/Voice/OTP/DB governance)
  - `test_phase4_patient_intelligence.py` (vault isolation, sharing grants, report extraction & comparison, admin aggregates)
  - `test_phase5_realtime_voice.py` (voice capabilities, ephemeral token security, allowlisted tools, budget caps, production storage guard)
  - `test_gemini_live.py` (Gemini Live capabilities, 8-language safety instructions, WS auth, mocked bidirectional PCM + interruption + cleanup)
  - `test_admin_portal_complete.py` (unified login, hierarchy isolation, Super Admin delete & CLI safeguards, user activity & staff provisioning)
  - `test_aarogyaseva_2_upgrade.py` (9 HTML email templates, SMTP health failure handling, Email OTP password recovery, `clinic_staff` creation + single-use invitation acceptance)

## 2. Frontend Production Build
- **Command:** `$env:VITE_API_BASE_URL="https://api-production-3381599e.up.railway.app/api"; npm --prefix frontend run build`
- **Result:** Passed (`tsc -b && vite build`, exit code `0`, output `dist/assets/index-CmCy-n2i.js`).

## 3. Manual / External Limitations
- **Real SMTP Mailbox Delivery:** Not executed against a live mailbox yet because `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`, and `SMTP_FROM_EMAIL` are not yet set in Railway `api` Variables.
- **Android Browser Installation & Chrome DevTools:** Not executed live on an Android device or headless Chrome (`DevToolsActivePort` not enabled).
