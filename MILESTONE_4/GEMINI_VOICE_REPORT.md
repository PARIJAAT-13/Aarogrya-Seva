# Milestone 4 — Gemini Live Voice Report

- **Provider & Model:** `gemini_live` using `gemini-2.5-flash-native-audio-preview-12-2025` (`google-genai` SDK) over `WS /api/v1/voice/live/ws`.
- **Configuration:** `GEMINI_API_KEY` is present in Railway `api` Variables.
- **Privacy & Safety:** Enforces `include_personal_context=False` so identifiable patient medical records are never sent to free-tier Gemini.
- **Testing Status:**
  - Automated mocked WebSocket bidirectional PCM audio, `interrupted` barge-in, transcription, and DB cleanup tests: **PASS** (`test_gemini_live.py`).
  - Live microphone-to-Gemini-to-speaker browser conversation: **NOT VERIFIED** (Chrome DevTools unavailable in this environment).
