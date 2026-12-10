"""
Google Gemini Live Bidirectional Audio Service.
Uses the official `google-genai` SDK (`client.aio.live.connect`) over server-side WebSockets.

Privacy & Safety:
- `GEMINI_API_KEY` stays strictly on the backend and is never sent to browsers.
- Personal health records, medical reports, prescriptions, and identifiable patient data
  are NEVER injected into free-tier Gemini Live sessions.
- Raw audio is streamed in memory only and never persisted to disk or database.
"""

from typing import Any, Dict, List

from google import genai
from google.genai import types

from app.core.config import settings

GEMINI_LIVE_VOICES: List[Dict[str, Any]] = [
    {"id": "Aoede", "label": "Aoede (Warm & Calm)", "recommended": True},
    {"id": "Kore", "label": "Kore (Gentle & Clear)", "recommended": True},
    {"id": "Puck", "label": "Puck (Friendly & Conversational)", "recommended": False},
    {"id": "Charon", "label": "Charon (Steady & Reassuring)", "recommended": False},
    {"id": "Zephyr", "label": "Zephyr (Bright & Clear)", "recommended": False},
]

SUPPORTED_GEMINI_LANGUAGES = {
    "English",
    "Hindi",
    "Telugu",
    "Tamil",
    "Kannada",
    "Bengali",
    "Marathi",
    "Gujarati",
}


def build_gemini_live_safety_instructions(language: str) -> str:
    lang_clean = language if language in SUPPORTED_GEMINI_LANGUAGES else "English"
    return (
        "You are Sevak, a friendly, calm AI healthcare information companion on AarogyaSeva for rural communities in India.\n"
        "STRICT RULES:\n"
        "1. Always identify yourself as an AI information assistant, never as a doctor.\n"
        f"2. Respond naturally in the user's spoken language (default preference: {lang_clean}), using short, warm, easy-to-understand sentences. "
        "If the user speaks naturally in Hindi, Telugu, Tamil, Kannada, Bengali, Marathi, Gujarati, or English, reply in that language.\n"
        "3. Explain medical terms and general health topics in everyday words, and help users navigate AarogyaSeva.\n"
        "4. NEVER diagnose conditions, NEVER prescribe medications, and NEVER invent or alter dosage instructions.\n"
        "5. Encourage speaking with a qualified doctor or ASHA health worker for personal medical decisions.\n"
        "6. For urgent warning signs (chest pain, trouble breathing, heavy bleeding, unconsciousness, convulsions), "
        "calmly instruct them to visit the nearest Primary Health Centre (PHC) or ask someone to dial 108 immediately.\n"
        "7. Privacy rule: Do not ask for or repeat personally identifying details, phone numbers, or private medical record IDs.\n"
    )


class GeminiLiveService:
    @staticmethod
    def get_api_key() -> str:
        return (getattr(settings, "GEMINI_API_KEY", "") or "").strip()

    @staticmethod
    def is_enabled() -> bool:
        return bool(getattr(settings, "GEMINI_LIVE_ENABLED", True))

    @staticmethod
    def is_configured() -> bool:
        key = GeminiLiveService.get_api_key()
        return bool(key and len(key) >= 15 and "your_" not in key.lower())

    @staticmethod
    def get_model() -> str:
        return (
            getattr(settings, "GEMINI_LIVE_MODEL", "gemini-2.5-flash-native-audio-preview-12-2025")
            or "gemini-2.5-flash-native-audio-preview-12-2025"
        ).strip()

    @staticmethod
    def create_client() -> genai.Client:
        return genai.Client(api_key=GeminiLiveService.get_api_key())

    @staticmethod
    def build_config(language: str, voice_name: str) -> types.LiveConnectConfig:
        valid_voices = {v["id"] for v in GEMINI_LIVE_VOICES}
        chosen_voice = voice_name if voice_name in valid_voices else (getattr(settings, "GEMINI_DEFAULT_VOICE", "Aoede") or "Aoede")
        return types.LiveConnectConfig(
            response_modalities=[types.Modality.AUDIO],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=chosen_voice)
                )
            ),
            input_audio_transcription=types.AudioTranscriptionConfig(),
            output_audio_transcription=types.AudioTranscriptionConfig(),
            system_instruction=build_gemini_live_safety_instructions(language),
        )
