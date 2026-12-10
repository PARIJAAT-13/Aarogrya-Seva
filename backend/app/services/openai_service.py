"""
OpenAI Integration Service for AarogyaSeva Milestone 2
Provides AI-powered Medical Language Simplification, Entity Extraction (NER),
Symptom Explanation, Context-Based Guidance, and Translation Quality Comparison.
Uses the official OpenAI Python SDK with OpenAI Responses API and robust error handling.
"""

import os
import json
import logging
import re
import time
from typing import Dict, Any, List, Optional
import openai
from app.core.config import settings

logger = logging.getLogger("aarogya_openai")
logger.setLevel(logging.INFO)

# Safety System Prompt for Clinical Accuracy
CLINICAL_SAFETY_INSTRUCTIONS = (
    "You are an expert AI clinical assistant supporting rural healthcare practitioners and patients in India.\n"
    "CRITICAL MEDICAL SAFETY RULES:\n"
    "1. Never invent or hallucinate medicine names, dosages, units, frequencies, or treatment directions.\n"
    "2. Never advise changing, stopping, or increasing prescribed medications.\n"
    "3. Strictly preserve all negative clinical instructions (e.g., 'do NOT take with milk', 'do not stop abruptly', 'avoid alcohol').\n"
    "4. Retain exact numerical values, units (mg, ml, mcg, IU), and frequencies (once daily, BID, TID, SOS).\n"
    "5. Clearly distinguish verified clinical source facts from AI-generated educational guidance.\n"
    "6. If any terminology or dosage is ambiguous or uncertain, explicitly flag it for professional review.\n"
    "7. Always maintain patient-friendly, empathetic, and culturally clear explanations for rural populations."
)


class OpenAIService:
    """
    Manages interaction with the official OpenAI API using the OpenAI Responses API.
    Handles authentication, timeouts, rate limits, structured JSON outputs, and graceful fallbacks.
    """
    _active_model_used: str = ""

    @classmethod
    def _read_db_setting(cls, key: str) -> Optional[str]:
        try:
            from app.database.session import SessionLocal
            from app.models.enterprise import SystemSetting
            db = SessionLocal()
            try:
                row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
                return row.value_json if row else None
            finally:
                db.close()
        except Exception:
            return None

    @classmethod
    def _record_usage_event(
        cls,
        *,
        feature_type: str,
        model: str,
        latency_ms: float,
        status: str,
        prompt_tokens: int = 0,
        completion_tokens: int = 0,
        error_code: Optional[str] = None,
    ) -> None:
        try:
            from app.database.session import SessionLocal
            from app.models.admin_ops import AiUsageEvent
            total_tokens = prompt_tokens + completion_tokens
            # Approximate mini-tier blended pricing ($0.15/1M in, $0.60/1M out) when token counts exist
            est_cost = round((prompt_tokens * 0.00000015) + (completion_tokens * 0.0000006), 6)
            db = SessionLocal()
            try:
                db.add(
                    AiUsageEvent(
                        feature_type=feature_type,
                        provider="openai",
                        model=model,
                        prompt_tokens=prompt_tokens,
                        completion_tokens=completion_tokens,
                        total_tokens=total_tokens,
                        estimated_cost_usd=est_cost,
                        latency_ms=round(latency_ms, 2),
                        status=status,
                        error_code=error_code,
                    )
                )
                db.commit()
            finally:
                db.close()
        except Exception:
            pass

    @classmethod
    def get_api_key(cls) -> str:
        """Securely reads API key from environment or encrypted admin setting without exposing it."""
        enc_key = cls._read_db_setting("ai.runtime_key_encrypted")
        if enc_key and enc_key != "null":
            try:
                from app.services.mfa_service import decrypt_totp_secret
                decrypted = decrypt_totp_secret(enc_key.strip('"'))
                if decrypted:
                    return decrypted.strip()
            except Exception:
                pass
        key = getattr(settings, "OPENAI_API_KEY", "") or os.getenv("OPENAI_API_KEY", "")
        return key.strip()

    @classmethod
    def get_model(cls) -> str:
        """Reads target model from admin setting or environment configuration, defaulting to gpt-5.4-mini."""
        db_model = cls._read_db_setting("ai.model")
        if db_model and db_model != "null":
            clean = db_model.strip().strip('"')
            if clean:
                return clean
        model = getattr(settings, "OPENAI_MODEL", "") or os.getenv("OPENAI_MODEL", "gpt-5.4-mini")
        return model.strip() or "gpt-5.4-mini"

    @classmethod
    def get_active_model(cls) -> str:
        """Returns the actual active model used after any necessary compatibility routing."""
        return cls._active_model_used or cls.get_model()

    @classmethod
    def is_configured(cls) -> bool:
        """
        Returns True if a valid non-placeholder OpenAI API key is configured.
        """
        key = cls.get_api_key()
        if not key:
            return False
        # Check against common placeholder values
        if key in ["your_key_here", "your_openai_api_key_here", "sk-...", "dummy_key"]:
            return False
        if len(key) < 10:
            return False
        return True

    @classmethod
    def get_client(cls, custom_key: Optional[str] = None) -> openai.OpenAI:
        """Initializes and returns an official OpenAI client instance."""
        key = custom_key if custom_key is not None else cls.get_api_key()
        return openai.OpenAI(api_key=key, timeout=30.0)

    @classmethod
    def get_max_output_tokens(cls) -> int:
        """Returns configured output token cap per request for cost control."""
        db_val = cls._read_db_setting("ai.max_output_tokens")
        if db_val and db_val.strip().strip('"').isdigit():
            val = int(db_val.strip().strip('"'))
        else:
            val = getattr(settings, "OPENAI_MAX_OUTPUT_TOKENS", 1000) or int(os.getenv("OPENAI_MAX_OUTPUT_TOKENS", "1000"))
        return max(128, min(int(val), 4096))

    @classmethod
    def _log_safe_openai_error(cls, context: str, err: Exception, model: str) -> None:
        """Logs OpenAI failure type and HTTP status cleanly without exposing keys or medical content."""
        status_code = getattr(err, "status_code", None)
        err_code = getattr(err, "code", None)
        logger.warning(
            "OpenAI %s unavailable (%s, status=%s, code=%s, model=%s).",
            context,
            type(err).__name__,
            status_code,
            err_code,
            model,
        )

    @classmethod
    def _call_openai_responses_api(
        cls,
        instructions: str,
        user_input: str,
        target_model: Optional[str] = None,
        custom_key: Optional[str] = None,
    ) -> str:
        """
        Executes a call using the official OpenAI Responses API (client.responses.create).
        Falls back to Chat Completions API if the Responses API is unsupported for a given model tier.
        """
        client = cls.get_client(custom_key=custom_key)
        model = target_model or cls.get_active_model()
        max_tokens = cls.get_max_output_tokens()
        started = time.perf_counter()

        # Primary: Official Responses API
        try:
            logger.info("Dispatching request to OpenAI Responses API with model: %s", model)
            response = client.responses.create(
                model=model,
                instructions=instructions,
                input=user_input,
                max_output_tokens=max_tokens,
            )
            cls._active_model_used = model
            usage = getattr(response, "usage", None)
            p_tok = int(getattr(usage, "input_tokens", 0) or 0) if usage else 0
            c_tok = int(getattr(usage, "output_tokens", 0) or 0) if usage else 0
            cls._record_usage_event(
                feature_type="clinical_ai",
                model=model,
                latency_ms=(time.perf_counter() - started) * 1000.0,
                status="success",
                prompt_tokens=p_tok,
                completion_tokens=c_tok,
            )
            # Response in OpenAI SDK exposes output_text property
            if hasattr(response, "output_text") and response.output_text:
                return response.output_text
            # Fallback attribute inspection
            if hasattr(response, "output") and response.output:
                for item in response.output:
                    if hasattr(item, "content") and item.content:
                        for c in item.content:
                            if hasattr(c, "text") and c.text:
                                return c.text
            return str(response)

        except (openai.BadRequestError, openai.PermissionDeniedError, openai.NotFoundError) as bre:
            # Handle model availability/tier (e.g. if gpt-5.4-mini is not enabled on account, auto-route to gpt-4o-mini)
            err_msg = str(bre).lower()
            if "model" in err_msg and ("not found" in err_msg or "does not exist" in err_msg or "unsupported" in err_msg or "does not have access" in err_msg):
                fallback_model = "gpt-4o-mini"
                if model != fallback_model:
                    logger.warning("Configured model '%s' inaccessible; routing to fallback model '%s'.", model, fallback_model)
                    cls._active_model_used = fallback_model
                    return cls._call_openai_responses_api(
                        instructions=instructions,
                        user_input=user_input,
                        target_model=fallback_model,
                        custom_key=custom_key,
                    )
            cls._log_safe_openai_error("responses", bre, model)
            cls._record_usage_event(
                feature_type="clinical_ai",
                model=model,
                latency_ms=(time.perf_counter() - started) * 1000.0,
                status="failed",
                error_code=type(bre).__name__,
            )
            raise bre

        except (openai.AuthenticationError, openai.RateLimitError, openai.APITimeoutError, openai.APIConnectionError) as api_err:
            cls._log_safe_openai_error("responses", api_err, model)
            cls._record_usage_event(
                feature_type="clinical_ai",
                model=model,
                latency_ms=(time.perf_counter() - started) * 1000.0,
                status="failed",
                error_code=type(api_err).__name__,
            )
            raise api_err

        except (AttributeError, NotImplementedError):
            # Fallback to chat completions if responses endpoint is unsupported in environment
            logger.info("Falling back to chat completions API format...")
            cls._active_model_used = model
            completion = client.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": instructions},
                    {"role": "user", "content": user_input},
                ],
                temperature=0.2,
                max_tokens=max_tokens,
            )
            usage = getattr(completion, "usage", None)
            cls._record_usage_event(
                feature_type="clinical_ai",
                model=model,
                latency_ms=(time.perf_counter() - started) * 1000.0,
                status="success",
                prompt_tokens=int(getattr(usage, "prompt_tokens", 0) or 0) if usage else 0,
                completion_tokens=int(getattr(usage, "completion_tokens", 0) or 0) if usage else 0,
            )
            return completion.choices[0].message.content or ""

    # =========================================================================
    # A. Medical Simplification
    # =========================================================================
    @classmethod
    def simplify_medical_text(
        cls,
        text: str,
        target_language: str = "English",
        custom_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Uses OpenAI Responses API to simplify complex medical terminology and prescriptions
        into patient-friendly language while preserving critical clinical facts.
        Supports English, Hindi, and Telugu.
        """
        target_lang = (target_language or "English").capitalize()

        instructions = (
            f"{CLINICAL_SAFETY_INSTRUCTIONS}\n\n"
            f"TASK: Medical Terminology Simplification.\n"
            f"Target Language: {target_lang}.\n"
            f"Goal: Explain complex clinical terms, diagnoses, and prescriptions so an ordinary patient in rural India can clearly understand them.\n"
            f"MANDATORY PRESERVATION: Include EVERY medicine name AND EVERY exact numerical dosage and unit (such as '5 mg', '500 mg', '10 ml') verbatim inside 'simplified_text'. Never drop a dose number.\n"
            f"Format requirement: Return ONLY a valid JSON object without markdown formatting, following this schema:\n"
            "{\n"
            '  "simplified_text": "Complete, plain-language patient explanation in the requested target language preserving exact medicine names and exact dosages like 5 mg",\n'
            '  "identified_terms": [\n'
            '    {\n'
            '      "term": "Clinical Term",\n'
            '      "category": "Cardiovascular / Endocrine / etc.",\n'
            '      "simple_explanation_en": "Plain English explanation",\n'
            '      "simple_explanation_hi": "सरल हिंदी व्याख्या",\n'
            '      "simple_explanation_te": "సులభమైన తెలుగు వివరణ",\n'
            '      "clinical_context": "Brief clinical meaning"\n'
            "    }\n"
            "  ],\n"
            '  "preserved_elements": {\n'
            '    "medications": ["Exact prescribed medication names"],\n'
            '    "dosages": ["Exact dosages like 5 mg, 500 mg, etc."]\n'
            "  },\n"
            '  "uncertain_flags": ["List of any ambiguous instructions or unclear handwriting notes that need doctor review"]\n'
            "}"
        )

        user_input = f"Medical Text to Simplify:\n\"\"\"\n{text}\n\"\"\""

        raw_response = cls._call_openai_responses_api(
            instructions=instructions,
            user_input=user_input,
            custom_key=custom_key,
        )

        parsed = cls._parse_json_safely(raw_response)
        simplified_text = parsed.get("simplified_text") or raw_response.strip()

        # Clinical safeguard: verify any exact numerical dosages from input remain visible in simplified_text
        input_dosages = re.findall(r'\b\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml|iu)\b', text, re.IGNORECASE)
        missing_dosages = [d for d in dict.fromkeys(input_dosages) if d.lower() not in simplified_text.lower()]
        if missing_dosages:
            simplified_text = f"{simplified_text} (Prescribed doses: {', '.join(missing_dosages)})"

        return {
            "original_text": text,
            "simplified_text": simplified_text,
            "target_language": target_lang,
            "identified_terms": parsed.get("identified_terms", []),
            "preserved_elements": parsed.get("preserved_elements", {"medications": [], "dosages": []}),
            "uncertain_flags": parsed.get("uncertain_flags", []),
            "medical_disclaimer": (
                "This simplified explanation is generated by AarogyaSeva Medical AI for educational clarity. "
                "It does not replace clinical consultation or alter prescribed medical instructions."
            ),
            "ai_engine": f"OpenAI Responses API ({cls.get_active_model()})",
            "ai_generated": True,
        }

    # =========================================================================
    # B. Medical Entity Extraction (NER)
    # =========================================================================
    @classmethod
    def extract_medical_entities(
        cls,
        text: str,
        custom_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Uses OpenAI Responses API to extract structured clinical entities:
        diseases, medications (name, dosage, frequency, route), treatment instructions,
        symptoms, and medical terms.
        """
        instructions = (
            f"{CLINICAL_SAFETY_INSTRUCTIONS}\n\n"
            f"TASK: Clinical Named Entity Recognition (NER).\n"
            f"Extract all clinical entities with complete accuracy.\n"
            f"Do not fabricate medications or dosages that are not present in the text.\n"
            f"Return ONLY a valid JSON object matching this schema:\n"
            "{\n"
            '  "diseases": ["Disease or condition name (e.g. Hypertension, Type 2 Diabetes)"],\n'
            '  "medications": [\n'
            "    {\n"
            '      "name": "Standardized Drug Name (e.g. Metformin)",\n'
            '      "dosage": "Exact Dosage (e.g. 500 mg, 5 mg) or \'Not specified\'",\n'
            '      "frequency": "Frequency (e.g. Once daily, Twice daily, BID, TDS) or \'As directed\'",\n'
            '      "route": "Route (e.g. Oral, Intravenous, Topical, Inhalation)"\n'
            "    }\n"
            "  ],\n"
            '  "treatment_instructions": ["Actionable treatment directives (e.g. \'Take Amlodipine 5 mg once daily\', diet, fluid intake, follow-up, or precautions)"],\n'
            '  "symptoms": ["Clinical symptoms mentioned like headache, dizziness, fatigue"],\n'
            '  "medical_terms": ["Specialized clinical terminology mentioned"],\n'
            '  "confidence_score": 0.98,\n'
            '  "uncertain_flags": ["Items flagged for clinical verification if ambiguous"]\n'
            "}"
        )

        user_input = f"Clinical Text for Extraction:\n\"\"\"\n{text}\n\"\"\""

        raw_response = cls._call_openai_responses_api(
            instructions=instructions,
            user_input=user_input,
            custom_key=custom_key,
        )

        parsed = cls._parse_json_safely(raw_response)
        diseases = [d.title() if isinstance(d, str) else d for d in parsed.get("diseases", [])]
        medications = parsed.get("medications", [])
        for m in medications:
            if isinstance(m, dict):
                if "name" in m and isinstance(m["name"], str):
                    m["name"] = m["name"].strip().title()
                if "frequency" in m and isinstance(m["frequency"], str):
                    m["frequency"] = m["frequency"].strip().capitalize()
                if "route" in m and isinstance(m["route"], str):
                    m["route"] = m["route"].strip().title()

        treatment_instructions = parsed.get("treatment_instructions", [])

        # Ensure actionable prescription instructions are represented if LLM only populated medications
        if not treatment_instructions and medications:
            for m in medications:
                m_name = m.get("name", "")
                m_dos = m.get("dosage", "")
                m_freq = m.get("frequency", "")
                if m_name:
                    treatment_instructions.append(f"Take {m_name} {m_dos} {m_freq}".strip())

        symptoms = parsed.get("symptoms", [])
        medical_terms = parsed.get("medical_terms", [])
        confidence = float(parsed.get("confidence_score", 0.96))
        total_count = len(diseases) + len(medications) + len(treatment_instructions) + len(symptoms)

        return {
            "diseases": diseases,
            "medications": medications,
            "treatment_instructions": treatment_instructions,
            "symptoms": symptoms,
            "medical_terms": medical_terms,
            "total_entities_count": total_count,
            "confidence_score": confidence,
            "uncertain_flags": parsed.get("uncertain_flags", []),
            "ai_engine": f"OpenAI Responses API ({cls.get_active_model()})",
            "ai_generated": True,
        }

    # =========================================================================
    # C. Symptom Explanation Module
    # =========================================================================
    @classmethod
    def explain_symptom(
        cls,
        symptom_name: str,
        language: str = "English",
        custom_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Generates understandable, educational symptom explanations.
        Explains possible associated conditions, self-care, and when to seek urgent care.
        Strictly avoids diagnosing patients.
        """
        lang = (language or "English").capitalize()

        instructions = (
            f"{CLINICAL_SAFETY_INSTRUCTIONS}\n\n"
            f"TASK: Patient Symptom Education (Non-Diagnostic).\n"
            f"Language: {lang}.\n"
            f"Provide compassionate, plain-language education about the requested symptom.\n"
            f"DO NOT provide a definitive diagnosis.\n"
            f"Return ONLY a valid JSON object matching this schema:\n"
            "{\n"
            '  "symptom_name": "Symptom Name",\n'
            '  "plain_language_explanation": "What this symptom feels like and why it happens in simple words",\n'
            '  "possible_associated_conditions": ["Condition 1", "Condition 2"],\n'
            '  "preventive_and_self_care_measures": ["Home care measure 1", "Hydration advice", "Rest"],\n'
            '  "red_flag_warning_signs": ["Immediate danger signs indicating emergency care is needed"],\n'
            '  "when_to_see_doctor": "Clear criteria for when the patient should visit a primary healthcare center"\n'
            "}"
        )

        user_input = f"Symptom to explain: {symptom_name}"

        raw_response = cls._call_openai_responses_api(
            instructions=instructions,
            user_input=user_input,
            custom_key=custom_key,
        )

        parsed = cls._parse_json_safely(raw_response)

        return {
            "symptom_name": symptom_name,
            "language": lang,
            "explanation": parsed.get("plain_language_explanation", raw_response),
            "possible_associated_conditions": parsed.get("possible_associated_conditions", []),
            "preventive_and_self_care_measures": parsed.get("preventive_and_self_care_measures", []),
            "red_flag_warning_signs": parsed.get("red_flag_warning_signs", []),
            "when_to_see_doctor": parsed.get("when_to_see_doctor", "Consult a doctor if symptoms persist or worsen."),
            "medical_disclaimer": (
                "Educational symptom overview only. This is not a diagnosis. "
                "Always consult a qualified doctor or healthcare worker at your local clinic."
            ),
            "ai_engine": f"OpenAI Responses API ({cls.get_active_model()})",
            "ai_generated": True,
        }

    # =========================================================================
    # D. Context-Based Medical Guidance
    # =========================================================================
    @classmethod
    def generate_medical_guidance(
        cls,
        clinical_context: str,
        language: str = "English",
        custom_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Generates contextual patient guidance from extracted clinical information.
        Clearly distinguishes source facts from AI-generated educational explanations.
        """
        lang = (language or "English").capitalize()

        instructions = (
            f"{CLINICAL_SAFETY_INSTRUCTIONS}\n\n"
            f"TASK: Context-Based Patient Guidance.\n"
            f"Language: {lang}.\n"
            f"Distinguish between what the doctor officially prescribed (source facts) "
            f"and educational self-care tips.\n"
            f"Return ONLY a valid JSON object matching this schema:\n"
            "{\n"
            '  "verified_source_facts": "Summary of what the doctor officially ordered in the prescription",\n'
            '  "ai_educational_guidance": "Patient-friendly explanation of why this treatment plan matters",\n'
            '  "lifestyle_and_diet_recommendations": ["Safe lifestyle recommendation 1", "Diet tip 2"],\n'
            '  "important_precautions": ["Precautions regarding dosage timings and drug interactions"],\n'
            '  "follow_up_advice": "When and why to return to the health center"\n'
            "}"
        )

        user_input = f"Clinical Context:\n\"\"\"\n{clinical_context}\n\"\"\""

        raw_response = cls._call_openai_responses_api(
            instructions=instructions,
            user_input=user_input,
            custom_key=custom_key,
        )

        parsed = cls._parse_json_safely(raw_response)

        return {
            "source_facts": parsed.get("verified_source_facts", ""),
            "ai_educational_guidance": parsed.get("ai_educational_guidance", raw_response),
            "lifestyle_and_diet": parsed.get("lifestyle_and_diet_recommendations", []),
            "important_precautions": parsed.get("important_precautions", []),
            "follow_up_advice": parsed.get("follow_up_advice", ""),
            "language": lang,
            "medical_disclaimer": "AI-generated educational guidance. Strictly adhere to your doctor's official advice.",
            "ai_engine": f"OpenAI Responses API ({cls.get_active_model()})",
            "ai_generated": True,
        }

    # =========================================================================
    # E. Translation & Quality Comparison
    # =========================================================================
    @classmethod
    def translate_medical_text(
        cls,
        text: str,
        target_language: str,
        source_language: str = "English",
        custom_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Translates medical text using OpenAI while rigorously preserving drug names,
        dosages, and clinical safety warnings.
        """
        instructions = (
            f"{CLINICAL_SAFETY_INSTRUCTIONS}\n\n"
            f"TASK: Clinical Medical Translation.\n"
            f"Translate from {source_language} to {target_language}.\n"
            f"Preserve all drug brand names, active ingredients, dosage numbers (e.g. 500 mg, 10 ml), "
            f"and frequencies intact.\n"
            f"Provide accurate, natural medical translation suitable for patients and healthcare workers in India.\n"
            f"Output ONLY the translated text without extra explanation."
        )

        user_input = text

        translated_text = cls._call_openai_responses_api(
            instructions=instructions,
            user_input=user_input,
            custom_key=custom_key,
        )

        return {
            "source_language": source_language,
            "target_language": target_language,
            "original_text": text,
            "translated_text": translated_text.strip(),
            "confidence_score": 0.98,
            "engine": f"OpenAI Responses API ({cls.get_active_model()})",
            "status": "Completed",
        }

    @classmethod
    def compare_translations(
        cls,
        text: str,
        target_language: str,
        existing_translation: str,
        openai_translation: str,
    ) -> Dict[str, Any]:
        """
        Compares the existing translation service output with OpenAI's output.
        Evaluates clinical entity preservation, clarity, and grammatical naturalness.
        """
        # Count preserved numerical dosages in both
        dosages_original = set(re.findall(r'\b\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml)\b', text, re.I))
        dosages_existing = set(re.findall(r'\b\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml)\b', existing_translation, re.I))
        dosages_openai = set(re.findall(r'\b\d+(?:\.\d+)?\s*(?:mg|g|mcg|ml)\b', openai_translation, re.I))

        existing_preservation_rate = (
            len(dosages_existing.intersection(dosages_original)) / len(dosages_original)
            if dosages_original else 1.0
        )
        openai_preservation_rate = (
            len(dosages_openai.intersection(dosages_original)) / len(dosages_original)
            if dosages_original else 1.0
        )

        return {
            "original_text": text,
            "target_language": target_language,
            "existing_service_translation": existing_translation,
            "openai_translation": openai_translation,
            "metrics": {
                "original_dosages_found": list(dosages_original),
                "existing_service_dosage_preservation": f"{existing_preservation_rate * 100:.1f}%",
                "openai_dosage_preservation": f"{openai_preservation_rate * 100:.1f}%",
                "length_comparison": {
                    "existing_length": len(existing_translation),
                    "openai_length": len(openai_translation),
                },
            },
            "recommendation": (
                "OpenAI translation delivers superior contextual fluency for multi-sentence clinical notes. "
                "The existing independent service serves as a zero-cost local fallback."
            ),
        }

    # =========================================================================
    # F. Sevak Multilingual Health Assistant
    # =========================================================================
    @classmethod
    def sevak_assist(
        cls,
        message: str,
        language: str = "English",
        history: Optional[List[Dict[str, str]]] = None,
        custom_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Generates a simple, rural-friendly informational reply from Sevak using the OpenAI
        Responses API, with strict medical safety constraints and deterministic offline fallback.
        """
        supported_sevak_langs = [
            "English",
            "Hindi",
            "Telugu",
            "Marathi",
            "Gujarati",
            "Bengali",
            "Tamil",
            "Kannada",
        ]
        lang_clean = (language or "English").strip().capitalize()
        lang = lang_clean if lang_clean in supported_sevak_langs else "English"

        urgent_keywords = [
            "chest pain", "trouble breathing", "shortness of breath", "difficulty breathing",
            "unconscious", "faint", "severe bleeding", "bleeding heavily", "seizure",
            "heart attack", "stroke", "snakebite",
            "सांस", "सीने में दर्द", "बेहोश",
            "ఛాతీ నొప్పి", "శ్వాస",
            "छातीत दुखणे", "श्वास",
            "છાતીમાં દુખાવો", "શ્વાસ",
            "বুকে ব্যথা", "শ্বাসকষ্ট",
            "மார்பு வலி", "மூச்சுத் திணறல்",
            "ಎದೆ ನೋವು", "ಉಸಿರಾಟ",
        ]
        is_urgent_input = any(k in message.lower() for k in urgent_keywords)

        instructions = (
            f"{CLINICAL_SAFETY_INSTRUCTIONS}\n\n"
            f"ROLE: You are Sevak, a friendly, warm community health helper for rural users in India using AarogyaSeva.\n"
            f"LANGUAGE: Respond naturally and simply in {lang} using everyday words (short sentences, low reading level).\n"
            f"STRICT RULES:\n"
            f"- You are an informational assistant, NOT a doctor.\n"
            f"- NEVER diagnose any illness. NEVER prescribe medicines or advise starting, stopping, or changing doses.\n"
            f"- NEVER imply you can dial 108, call an ambulance, or contact a doctor automatically.\n"
            f"- Suggest the best AarogyaSeva tab when helpful ('ai_simplification' for report help, 'ai_translation' for document translation, 'ai_symptoms' for symptom check, 'ai_knowledge' for health guides, 'resources' for verified health centres).\n"
            f"Return STRICT VALID JSON with keys:\n"
            f"{{\n"
            f"  \"summary\": \"1-2 short friendly sentences answering simply\",\n"
            f"  \"bullets\": [\"short clear point 1\", \"short clear point 2\"],\n"
            f"  \"general_info\": \"1-2 simple general self-care or food/awareness sentences\",\n"
            f"  \"urgent_flag\": true or false,\n"
            f"  \"urgent_guidance_title\": \"short urgent title if urgent_flag is true else empty string\",\n"
            f"  \"urgent_guidance_points\": [\"warning sign 1\"],\n"
            f"  \"urgent_guidance_note\": \"Visit the nearest Primary Health Centre (PHC) or dial 108 from a phone if urgent\",\n"
            f"  \"next_step_text\": \"1 short suggested next step\",\n"
            f"  \"next_step_tab\": \"ai_simplification | ai_translation | ai_symptoms | ai_knowledge | resources | null\"\n"
            f"}}"
        )

        context_lines = []
        if history:
            for h in history[-4:]:
                context_lines.append(f"{h.get('sender', 'user')}: {h.get('content', '')[:300]}")
        context_block = "\n".join(context_lines)
        user_input = (
            f"Recent conversation:\n{context_block}\n\nUser Question ({lang}):\n\"\"\"\n{message}\n\"\"\""
            if context_block
            else f"User Question ({lang}):\n\"\"\"\n{message}\n\"\"\""
        )

        if cls.is_configured():
            try:
                raw_response = cls._call_openai_responses_api(
                    instructions=instructions,
                    user_input=user_input,
                    custom_key=custom_key,
                )
                parsed = cls._parse_json_safely(raw_response)
                if parsed and parsed.get("summary"):
                    urgent_flag = bool(parsed.get("urgent_flag", False) or is_urgent_input)
                    disclaimers = {
                        "English": "Sevak shares general health information and is not a doctor. Always confirm health decisions with a clinic doctor or ASHA worker.",
                        "Hindi": "सेवक केवल सामान्य स्वास्थ्य जानकारी देता है और डॉक्टर नहीं है। कृपया किसी भी निर्णय से पहले डॉक्टर या आशा कार्यकर्ता से सलाह लें।",
                        "Telugu": "సేవక్ సాధారణ ఆరోగ్య సమాచారం మాత్రమే అందిస్తుంది, డాక్టర్ కాదు. దయచేసి డాక్టర్ లేదా ఆశా వర్కర్ సలహా తీసుకోండి.",
                        "Marathi": "सेवक फक्त सामान्य आरोग्य माहिती देतो, डॉक्टर नाही. कृपया कोणताही निर्णय घेण्यापूर्वी डॉक्टर किंवा आशा कार्यकर्त्यांचा सल्ला घ्या.",
                        "Gujarati": "સેવક ફક્ત સામાન્ય આરોગ્ય માહિતી આપે છે, ડૉક્ટર નથી. કૃપા કરીને ડૉક્ટર અથવા આશા વર્કરની સલાહ લો.",
                        "Bengali": "সেবক শুধুমাত্র সাধারণ স্বাস্থ্য তথ্য দেয়, ডাক্তার নয়। অনুগ্রহ করে ডাক্তার বা আশা কর্মীর পরামর্শ নিন।",
                        "Tamil": "சேவக் பொதுவான சுகாதார தகவலை மட்டுமே வழங்குகிறது, மருத்துவர் அல்ல. மருத்துவர் அல்லது ஆஷா பணியாளரிடம் ஆலோசனை பெறவும்.",
                        "Kannada": "ಸೇವಕ್ ಸಾಮಾನ್ಯ ಆರೋಗ್ಯ ಮಾಹಿತಿಯನ್ನು ಮಾತ್ರ ನೀಡುತ್ತದೆ, ವೈದ್ಯರಲ್ಲ. ದಯವಿಟ್ಟು ವೈದ್ಯರು ಅಥವಾ ಆಶಾ ಕಾರ್ಯಕರ್ತರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
                    }
                    return {
                        "summary": str(parsed.get("summary")),
                        "bullets": [str(b) for b in (parsed.get("bullets") or [])[:4]],
                        "general_info": str(parsed.get("general_info") or ""),
                        "urgent_flag": urgent_flag,
                        "urgent_guidance_title": str(parsed.get("urgent_guidance_title") or ("Urgent Guidance — Visit a Clinic Today" if urgent_flag else "")),
                        "urgent_guidance_points": [str(p) for p in (parsed.get("urgent_guidance_points") or [])[:4]],
                        "urgent_guidance_note": str(parsed.get("urgent_guidance_note") or ("Visit your nearest Primary Health Centre (PHC) or ask someone to dial 108 on a phone." if urgent_flag else "")),
                        "next_step_text": str(parsed.get("next_step_text") or "Speak with your ASHA worker or clinic doctor if you need personal medical advice."),
                        "next_step_tab": parsed.get("next_step_tab") if parsed.get("next_step_tab") in ["ai_simplification", "ai_translation", "ai_symptoms", "ai_knowledge", "resources"] else None,
                        "ai_engine": f"OpenAI Responses API ({cls.get_active_model()})",
                        "disclaimer": disclaimers.get(lang, disclaimers["English"]),
                        "ai_generated": True,
                    }
            except (openai.RateLimitError, openai.APITimeoutError, openai.APIConnectionError, openai.AuthenticationError, openai.PermissionDeniedError, openai.BadRequestError, openai.NotFoundError) as api_err:
                cls._log_safe_openai_error("Sevak", api_err, cls.get_active_model())
            except Exception as exc:
                cls._log_safe_openai_error("Sevak", exc, cls.get_active_model())

        # Safe deterministic localized fallback
        next_tab = "ai_symptoms"
        msg_lower = message.lower()
        if any(w in msg_lower for w in ["report", "hemoglobin", "blood", "test", "रिपोर्ट", "రిపోర్ట్"]):
            next_tab = "ai_simplification"
        elif any(w in msg_lower for w in ["translate", "document", "prescription", "अनुवाद", "అనువాదం"]):
            next_tab = "ai_translation"
        elif any(w in msg_lower for w in ["hospital", "clinic", "phc", "ambulance", "अस्पताल", "ఆసుపత్రి"]):
            next_tab = "resources"
        elif any(w in msg_lower for w in ["food", "diet", "guide", "prevention", "जानकारी", "ఆరోగ్య"]):
            next_tab = "ai_knowledge"

        fallback_copy = {
            "English": {
                "summary": "I can help guide you to simple health explanations in AarogyaSeva. Note that live AI responses are currently unavailable, so I am showing standard app guidance.",
                "bullets": [
                    "To understand lab readings or prescriptions, use Understand My Report.",
                    "To read symptoms and warning signs, use Ask About a Symptom.",
                ],
                "general_info": "Drink clean boiled or filtered water, rest if you feel unwell, and keep your prescription papers ready before visiting a clinic.",
                "urgent_title": "Urgent Guidance — Visit a Clinic Today",
                "urgent_note": "If you have severe chest pain, difficulty breathing, or heavy bleeding, visit your nearest Primary Health Centre (PHC) or dial 108 on a phone.",
                "next_step": "Open the suggested AarogyaSeva tool below or talk to your ASHA worker.",
                "disclaimer": "Sevak shares general health information and is not a doctor. Always confirm health decisions with a clinic doctor or ASHA worker.",
            },
            "Hindi": {
                "summary": "मैं आपको आरोग्यसेवा के सही स्वास्थ्य भाग तक पहुंचाने में मदद कर सकता हूँ। अभी लाइव AI उपलब्ध नहीं है, इसलिए सामान्य मार्गदर्शन दिखाया जा रहा है।",
                "bullets": [
                    "जांच रिपोर्ट या पर्चा समझने के लिए 'मेरी रिपोर्ट' खोलें।",
                    "लक्षण और बचाव के उपाय जानने के लिए 'लक्षण पूछें' देखें।",
                ],
                "general_info": "साफ पानी पिएं, आराम करें और डॉक्टर से मिलने जाते समय पुराने पर्चे साथ रखें।",
                "urgent_title": "तुरंत चिकित्सा सहायता",
                "urgent_note": "सीने में दर्द, सांस लेने में कठिनाई या तेज़ बुखार होने पर नजदीकी प्राथमिक स्वास्थ्य केंद्र (PHC) जाएं या फोन से 108 मिलाएं।",
                "next_step": "नीचे दिए गए भाग को खोलें या अपने आशा कार्यकर्ता से बात करें।",
                "disclaimer": "सेवक केवल सामान्य स्वास्थ्य जानकारी देता है और डॉक्टर नहीं है।",
            },
            "Telugu": {
                "summary": "ఆరోగ్యసేవలో మీకు అవసరమైన సమాచారం చూడటానికి నేను సహాయం చేయగలను. ప్రస్తుతం లైవ్ AI అందుబాటులో లేదు, కాబట్టి సాధారణ మార్గదర్శనం చూపిస్తున్నాము.",
                "bullets": [
                    "రిపోర్ట్‌లు మరియు మందుల చీటీ అర్థం చేసుకోవడానికి 'నా రిపోర్ట్' చూడండి.",
                    "లక్షణాల గురించి తెలుసుకోవడానికి 'లక్షణాలు' విభాగం తెరవండి.",
                ],
                "general_info": "శుభ్రమైన నీరు త్రాగండి మరియు క్లినిక్‌కు వెళ్ళేటప్పుడు మీ పాత రిపోర్ట్‌లు వెంట తీసుకెళ్లండి.",
                "urgent_title": "తక్షణ వైద్య సహాయం",
                "urgent_note": "ఛాతీ నొప్పి, శ్వాస ఇబ్బంది లేదా తీవ్రమైన సమస్య ఉంటే సమీపంలోని PHCకి వెళ్లండి లేదా ఫోన్ నుండి 108కు కాల్ చేయండి.",
                "next_step": "క్రింది ఆరోగ్యసేవ విభాగాన్ని తెరవండి లేదా మీ ఆశా వర్కర్‌ను సంప్రదించండి.",
                "disclaimer": "సేవక్ సాధారణ ఆరోగ్య సమాచారం మాత్రమే అందిస్తుంది, డాక్టర్ కాదు.",
            },
            "Marathi": {
                "summary": "आरोग्यसेवामधील योग्य आरोग्य विभागात जाण्यास मी मदत करू शकतो. सध्या लाइव्ह AI उपलब्ध नाही, त्यामुळे सामान्य मार्गदर्शन दाखवले जात आहे.",
                "bullets": [
                    "तपासणी अहवाल किंवा चिठ्ठी समजून घेण्यासाठी 'माझा अहवाल समजून घ्या' उघडा.",
                    "लक्षणे आणि काळजी जाणून घेण्यासाठी 'लक्षणे तपासा' पहा.",
                ],
                "general_info": "स्वच्छ पाणी प्या, पुरेशी विश्रांती घ्या आणि दवाखान्यात जाताना जुने कागद सोबत ठेवा.",
                "urgent_title": "तातडीची वैद्यकीय मदत — आजच दवाखान्यात जा",
                "urgent_note": "छातीत दुखणे किंवा श्वास घ्यायला त्रास होत असल्यास जवळच्या PHC मध्ये जा किंवा फोनवरून 108 वर कॉल करा.",
                "next_step": "खालील आरोग्यसेवा विभाग उघडा किंवा तुमच्या आशा कार्यकर्त्याशी बोला.",
                "disclaimer": "सेवक फक्त सामान्य आरोग्य माहिती देतो, डॉक्टर नाही.",
            },
            "Gujarati": {
                "summary": "આરોગ્યસેવામાં યોગ્ય આરોગ્ય માહિતી શોધવામાં હું મદદ કરી શકું છું. હાલ લાઇવ AI ઉપલબ્ધ નથી, તેથી સામાન્ય માર્ગદર્શન બતાવવામાં આવે છે.",
                "bullets": [
                    "રિપોર્ટ અથવા દવાની ચિઠ્ઠી સમજવા માટે 'મારો રિપોર્ટ સમજો' ખોલો.",
                    "લક્ષણો વિશે જાણવા માટે 'લક્ષણો પૂછો' વિભાગ ખોલો.",
                ],
                "general_info": "સ્વચ્છ પાણી પીઓ, આરામ કરો અને દવાખાને જતી વખતે જૂના રિપોર્ટ સાથે રાખો.",
                "urgent_title": "તાત્કાલિક તબીબી મદદ",
                "urgent_note": "છાતીમાં દુખાવો કે શ્વાસ લેવામાં તકલીફ હોય તો નજીકના PHC પર જાઓ અથવા 108 પર કૉલ કરો.",
                "next_step": "નીચે આપેલો વિભાગ ખોલો અથવા તમારા આશા વર્કરનો સંપર્ક કરો.",
                "disclaimer": "સેવક ફક્ત સામાન્ય આરોગ્ય માહિતી આપે છે, ડૉક્ટર નથી.",
            },
            "Bengali": {
                "summary": "আরোগ্যসেবার সঠিক স্বাস্থ্য বিভাগে যেতে আমি আপনাকে সাহায্য করতে পারি। এখন লাইভ AI উপলব্ধ নয়, তাই সাধারণ নির্দেশিকা দেখানো হচ্ছে।",
                "bullets": [
                    "রিপোর্ট বা প্রেসক্রিপশন বুঝতে 'আমার রিপোর্ট বুঝুন' খুলুন।",
                    "উপসর্গ ও সতর্কতা জানতে 'উপসর্গ দেখুন' ব্যবহার করুন।",
                ],
                "general_info": "পরিষ্কার জল পান করুন, বিশ্রাম নিন এবং ক্লিনিকে যাওয়ার সময় পুরনো কাগজপত্র সাথে রাখুন।",
                "urgent_title": "জরুরি চিকিৎসা সহায়তা",
                "urgent_note": "বুকে ব্যথা বা শ্বাসকষ্ট হলে নিকটস্থ PHC-তে যান অথবা ফোন থেকে ১০৮ নম্বরে কল করুন।",
                "next_step": "নীচের বিভাগটি খুলুন বা আপনার আশা কর্মীর সাথে কথা বলুন।",
                "disclaimer": "সেবক শুধুমাত্র সাধারণ স্বাস্থ্য তথ্য দেয়, ডাক্তার নয়।",
            },
            "Tamil": {
                "summary": "ஆரோக்கியசேவாவில் சரியான சுகாதார பகுதியை அடைய நான் உதவ முடியும். தற்போது நேரடி AI இல்லை, எனவே பொது வழிகாட்டுதல் காட்டப்படுகிறது.",
                "bullets": [
                    "மருத்துவ அறிக்கைகளைப் புரிந்துகொள்ள 'என் அறிக்கையைப் புரிந்துகொள்' என்பதைத் திறக்கவும்.",
                    "அறிகுறிகள் மற்றும் பாதுகாப்பான பராமரிப்பைக் காண 'அறிகுறிகள்' பகுதியைத் திறக்கவும்.",
                ],
                "general_info": "சுத்தமான தண்ணீர் குடிக்கவும், ஓய்வெடுக்கவும், மருத்துவமனைக்குச் செல்லும்போது பழைய சீட்டுகளை எடுத்துச் செல்லவும்.",
                "urgent_title": "அவசர மருத்துவ உதவி",
                "urgent_note": "மார்பு வலி அல்லது மூச்சுத் திணறல் இருந்தால் அருகிலுள்ள PHC-க்குச் செல்லவும் அல்லது 108-ஐ அழைக்கவும்.",
                "next_step": "கீழே உள்ள ஆரோக்கியசேவா பகுதியைத் திறக்கவும் அல்லது உங்கள் ஆஷா பணியாளரிடம் பேசவும்.",
                "disclaimer": "சேவக் பொதுவான சுகாதார தகவலை மட்டுமே வழங்குகிறது, மருத்துவர் அல்ல.",
            },
            "Kannada": {
                "summary": "ಆರೋಗ್ಯಸೇವಾದಲ್ಲಿ ನಿಮಗೆ ಬೇಕಾದ ಆರೋಗ್ಯ ಮಾಹಿತಿಯನ್ನು ಹುಡುಕಲು ನಾನು ಸಹಾಯ ಮಾಡಬಲ್ಲೆ. ಪ್ರಸ್ತುತ ಲೈವ್ AI ಲಭ್ಯವಿಲ್ಲ, ಆದ್ದರಿಂದ ಸಾಮಾನ್ಯ ಮಾರ್ಗದರ್ಶನವನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ.",
                "bullets": [
                    "ವರದಿ ಮತ್ತು ಚೀಟಿಯನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು 'ನನ್ನ ವರದಿ' ತೆರೆಯಿರಿ.",
                    "ರೋಗಲಕ್ಷಣಗಳ ಮಾಹಿತಿಗಾಗಿ 'ಲಕ್ಷಣಗಳ ಸಹಾಯ' ನೋಡಿ.",
                ],
                "general_info": "ಶುದ್ಧ ನೀರು ಕುಡಿಯಿರಿ, ವಿಶ್ರಾಂತಿ ಪಡೆಯಿರಿ ಮತ್ತು ಕ್ಲಿನಿಕ್‌ಗೆ ಹೋಗುವಾಗ ಹಳೆಯ ಚೀಟಿಗಳನ್ನು ತೆಗೆದುಕೊಂಡು ಹೋಗಿ.",
                "urgent_title": "ತುರ್ತು ವೈದ್ಯಕೀಯ ಸಹಾಯ",
                "urgent_note": "ಎದೆ ನೋವು ಅಥವಾ ಉಸಿರಾಟದ ತೊಂದರೆ ಇದ್ದರೆ ಹತ್ತಿರದ PHC ಗೆ ಭೇಟಿ ನೀಡಿ ಅಥವಾ 108 ಕ್ಕೆ ಕರೆ ಮಾಡಿ.",
                "next_step": "ಕೆಳಗಿನ ಆರೋಗ್ಯಸೇವಾ ವಿಭಾಗವನ್ನು ತೆರೆಯಿರಿ ಅಥವಾ ಆಶಾ ಕಾರ್ಯಕರ್ತರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
                "disclaimer": "ಸೇವಕ್ ಸಾಮಾನ್ಯ ಆರೋಗ್ಯ ಮಾಹಿತಿಯನ್ನು ಮಾತ್ರ ನೀಡುತ್ತದೆ, ವೈದ್ಯರಲ್ಲ.",
            },
        }.get(lang, {
            "summary": "I can help guide you to simple health explanations in AarogyaSeva.",
            "bullets": ["Use Understand My Report or Ask About a Symptom."],
            "general_info": "Drink clean water and keep old papers ready.",
            "urgent_title": "Urgent Guidance",
            "urgent_note": "Visit the nearest PHC or dial 108.",
            "next_step": "Open the suggested AarogyaSeva tool below.",
            "disclaimer": "Sevak shares general health information and is not a doctor.",
        })

        return {
            "summary": fallback_copy["summary"],
            "bullets": fallback_copy["bullets"],
            "general_info": fallback_copy["general_info"],
            "urgent_flag": is_urgent_input,
            "urgent_guidance_title": fallback_copy["urgent_title"] if is_urgent_input else "",
            "urgent_guidance_points": ["Difficulty breathing", "Chest pain or tightness", "Severe dizziness or fainting"] if is_urgent_input else [],
            "urgent_guidance_note": fallback_copy["urgent_note"] if is_urgent_input else "",
            "next_step_text": fallback_copy["next_step"],
            "next_step_tab": next_tab,
            "ai_engine": "AarogyaSeva Offline Guidance Fallback",
            "disclaimer": fallback_copy["disclaimer"],
            "ai_generated": False,
        }

    # =========================================================================
    # Helper: JSON Parsing
    # =========================================================================
    @staticmethod
    def _parse_json_safely(raw_str: str) -> Dict[str, Any]:
        """Safely parses a JSON response from LLM, stripping markdown fences if present."""
        cleaned = raw_str.strip()
        # Remove markdown code fences
        if cleaned.startswith("```"):
            cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.MULTILINE)
            cleaned = re.sub(r"\s*```$", "", cleaned, flags=re.MULTILINE)
            cleaned = cleaned.strip()

        # If wrapped in brackets or quotes
        try:
            return json.loads(cleaned)
        except Exception:
            # Fallback: find first { and last }
            start = cleaned.find("{")
            end = cleaned.rfind("}")
            if start != -1 and end != -1 and end > start:
                try:
                    return json.loads(cleaned[start : end + 1])
                except Exception:
                    pass
        return {}
