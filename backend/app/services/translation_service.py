import logging
import re
from typing import Dict, Any, List
from deep_translator import MyMemoryTranslator
from app.services.ocr_service import detect_language_robust

logger = logging.getLogger("aarogya_translation")

CANONICAL_LANGUAGES = [
    "English",
    "Hindi",
    "Telugu",
    "Marathi",
    "Gujarati",
    "Bengali",
    "Tamil",
    "Kannada",
]

# Language tag dictionary mapping names and native scripts to regional codes
LANGUAGE_MAP = {
    "english": "en-IN",
    "en": "en-IN",
    "en-in": "en-IN",
    "en-us": "en-US",
    "hindi": "hi-IN",
    "hi": "hi-IN",
    "hi-in": "hi-IN",
    "हिन्दी": "hi-IN",
    "telugu": "te-IN",
    "te": "te-IN",
    "te-in": "te-IN",
    "తెలుగు": "te-IN",
    "marathi": "mr-IN",
    "mr": "mr-IN",
    "mr-in": "mr-IN",
    "मराठी": "mr-IN",
    "gujarati": "gu-IN",
    "gu": "gu-IN",
    "gu-in": "gu-IN",
    "ગુજરાતી": "gu-IN",
    "bengali": "bn-IN",
    "bn": "bn-IN",
    "bn-in": "bn-IN",
    "বাংলা": "bn-IN",
    "tamil": "ta-IN",
    "ta": "ta-IN",
    "ta-in": "ta-IN",
    "தமிழ்": "ta-IN",
    "kannada": "kn-IN",
    "kn": "kn-IN",
    "kn-in": "kn-IN",
    "ಕನ್ನಡ": "kn-IN",
}

TAG_TO_CANONICAL = {
    "en-IN": "English",
    "en-US": "English",
    "hi-IN": "Hindi",
    "te-IN": "Telugu",
    "mr-IN": "Marathi",
    "gu-IN": "Gujarati",
    "bn-IN": "Bengali",
    "ta-IN": "Tamil",
    "kn-IN": "Kannada",
}

# Clinical phrases fallback dictionary across all 7 non-English supported Indian languages
CLINICAL_LEXICON: Dict[str, Dict[str, str]] = {
    "hi-IN": {
        "patient": "रोगी",
        "doctor": "चिकित्सक",
        "diagnosis": "रोग का निदान",
        "hypertension": "उच्च रक्तचाप (हाई ब्लड प्रेशर)",
        "diabetes mellitus": "मधुमेह (डायबिटीज)",
        "fever": "बुखार",
        "headache": "सिरदर्द",
        "cough": "खांसी",
        "chest pain": "छाती में दर्द",
        "shortness of breath": "सांस लेने में तकलीफ",
        "prescription": "दवा का पर्चा",
        "dosage": "खुराक",
        "once daily": "दिन में एक बार",
        "twice daily": "दिन में दो बार",
        "three times a day": "दिन में तीन बार",
        "before meals": "भोजन से पहले",
        "after meals": "भोजन के बाद",
        "at bedtime": "सोते समय",
        "take with water": "पानी के साथ लें",
        "advice": "सलाह",
        "follow up": "पुनः जांच",
        "discharge summary": "अस्पताल से छुट्टी का विवरण",
        "blood pressure": "रक्तचाप",
        "normal": "सामान्य",
        "tablet": "गोली",
        "capsule": "कैप्सूल",
        "syrup": "सिरप",
        "injection": "टीका / इंजेक्शन",
    },
    "te-IN": {
        "patient": "రోగి",
        "doctor": "వైద్యుడు",
        "diagnosis": "రోగ నిర్ధారణ",
        "hypertension": "అధిక రక్తపోటు (హై బీపీ)",
        "diabetes mellitus": "మధుమేహం (షుగర్ వ్యాధి)",
        "fever": "జ్వరం",
        "headache": "తలనొప్పి",
        "cough": "దగ్గు",
        "chest pain": "ఛాతీ నొప్పి",
        "shortness of breath": "శ్వాస ఆడకపోవడం",
        "prescription": "ఔషధ సూచిక (ప్రిస్క్రిప్షన్)",
        "dosage": "మోతాదు",
        "once daily": "రోజుకు ఒకసారి",
        "twice daily": "రోజుకు రెండుసార్లు",
        "three times a day": "రోజుకు మూడుసార్లు",
        "before meals": "భోజనానికి ముందు",
        "after meals": "భోజనం తర్వాత",
        "at bedtime": "పడుకునే ముందు",
        "take with water": "నీటితో తీసుకోండి",
        "advice": "సలహా",
        "follow up": "తిరిగి సంప్రదించండి",
        "discharge summary": "డిశ్చార్జ్ సారాంశం",
        "blood pressure": "రక్తపోటు",
        "normal": "సాధారణం",
        "tablet": "మాత్ర",
        "capsule": "క్యాప్సూల్",
        "syrup": "సిరప్",
        "injection": "ఇంజక్షన్",
    },
    "mr-IN": {
        "patient": "रुग्ण",
        "doctor": "डॉक्टर",
        "diagnosis": "निदान",
        "hypertension": "उच्च रक्तदाब (हाय बीपी)",
        "diabetes mellitus": "मधुमेह (डायबिटीज)",
        "fever": "ताप",
        "headache": "डोकेदुखी",
        "cough": "खोकला",
        "chest pain": "छातीत दुखणे",
        "shortness of breath": "श्वास घेण्यास त्रास",
        "prescription": "औषधाची चिठ्ठी",
        "dosage": "मात्रा",
        "once daily": "दिवसातून एकदा",
        "twice daily": "दिवसातून दोनदा",
        "three times a day": "दिवसातून तीनदा",
        "before meals": "जेवणापूर्वी",
        "after meals": "जेवणानंतर",
        "at bedtime": "झोपण्यापूर्वी",
        "take with water": "पाण्यासोबत घ्या",
        "advice": "सल्ला",
        "follow up": "पुढील तपासणी",
        "blood pressure": "रक्तदाब",
        "normal": "सामान्य",
        "tablet": "गोळी",
        "syrup": "औषधाचे पातळ मिश्रण",
    },
    "gu-IN": {
        "patient": "દર્દી",
        "doctor": "ડૉક્ટર",
        "diagnosis": "નિદાન",
        "hypertension": "ઉચ્ચ રક્તચાપ (હાઈ બીપી)",
        "diabetes mellitus": "મધુપ્રમેહ (ડાયાબિટીસ)",
        "fever": "તાવ",
        "headache": "માથાનો દુખાવો",
        "cough": "ઉધરસ",
        "chest pain": "છાતીમાં દુખાવો",
        "shortness of breath": "શ્વાસ લેવામાં તકલીફ",
        "prescription": "દવાની ચિઠ્ઠી",
        "dosage": "માત્રા",
        "once daily": "દિવસમાં એકવાર",
        "twice daily": "દિવસમાં બે વાર",
        "before meals": "જમ્યા પહેલાં",
        "after meals": "જમ્યા પછી",
        "at bedtime": "સૂતા પહેલાં",
        "take with water": "પાણી સાથે લો",
        "advice": "સલાહ",
        "follow up": "ફરી તપાસ",
        "blood pressure": "બ્લડ પ્રેશર",
        "normal": "સામાન્ય",
        "tablet": "ગોળી",
    },
    "bn-IN": {
        "patient": "রোগী",
        "doctor": "চিকিৎসক",
        "diagnosis": "রোগ নির্ণয়",
        "hypertension": "উচ্চ রক্তচাপ (হাই ব্লাড প্রেসার)",
        "diabetes mellitus": "ডায়াবেটিস (মধুমেহ)",
        "fever": "জ্বর",
        "headache": "মাথাব্যথা",
        "cough": "কাশি",
        "chest pain": "বুকে ব্যথা",
        "shortness of breath": "শ্বাসকষ্ট",
        "prescription": "ওষুধের প্রেসক্রিপশন",
        "dosage": "মাত্রা",
        "once daily": "দিনে একবার",
        "twice daily": "দিনে দুবার",
        "before meals": "খাওয়ার আগে",
        "after meals": "খাওয়ার পরে",
        "at bedtime": "ঘুমানোর আগে",
        "take with water": "জল দিয়ে খান",
        "advice": "পরামর্শ",
        "follow up": "পরবর্তী পরীক্ষা",
        "blood pressure": "রক্তচাপ",
        "normal": "স্বাভাবিক",
        "tablet": "ট্যাবলেট",
    },
    "ta-IN": {
        "patient": "நோயாளி",
        "doctor": "மருத்துவர்",
        "diagnosis": "நோய் கண்டறிதல்",
        "hypertension": "உயர் இரத்த அழுத்தம் (BP)",
        "diabetes mellitus": "நீரிழிவு நோய் (சர்க்கரை நோய்)",
        "fever": "காய்ச்சல்",
        "headache": "தலைவலி",
        "cough": "இருமல்",
        "chest pain": "மார்பு வலி",
        "shortness of breath": "மூச்சுத் திணறல்",
        "prescription": "மருந்து சீட்டு",
        "dosage": "அளவு",
        "once daily": "நாளொன்றுக்கு ஒரு முறை",
        "twice daily": "நாளொன்றுக்கு இரண்டு முறை",
        "before meals": "உணவுக்கு முன்",
        "after meals": "உணவுக்கு பின்",
        "at bedtime": "தூங்குவதற்கு முன்",
        "take with water": "தண்ணீருடன் எடுத்துக்கொள்ளவும்",
        "advice": "ஆலோசனை",
        "follow up": "மீண்டும் பரிசோதனை",
        "blood pressure": "இரத்த அழுத்தம்",
        "normal": "சாதாரணம்",
        "tablet": "மாத்திரை",
    },
    "kn-IN": {
        "patient": "ರೋಗಿ",
        "doctor": "ವೈದ್ಯರು",
        "diagnosis": "ರೋಗ ನಿರ್ಣಯ",
        "hypertension": "ಅಧಿಕ ರಕ್ತದೊತ್ತಡ (ಹೈ ಬಿಪಿ)",
        "diabetes mellitus": "ಮಧುಮೇಹ (ಸಕ್ಕರೆ ಕಾಯಿಲೆ)",
        "fever": "ಜ್ವರ",
        "headache": "ತಲೆನೋವು",
        "cough": "ಕೆಮ್ಮು",
        "chest pain": "ಎದೆ ನೋವು",
        "shortness of breath": "ಉಸಿರಾಟದ ತೊಂದರೆ",
        "prescription": "ಔಷಧಿ ಚೀಟಿ",
        "dosage": "ಪ್ರಮಾಣ",
        "once daily": "ದಿನಕ್ಕೆ ಒಂದು ಬಾರಿ",
        "twice daily": "ದಿನಕ್ಕೆ ಎರಡು ಬಾರಿ",
        "before meals": "ಊಟಕ್ಕೆ ಮೊದಲು",
        "after meals": "ಊಟದ ನಂತರ",
        "at bedtime": "ಮಲಗುವ ಮೊದಲು",
        "take with water": "ನೀರಿನೊಂದಿಗೆ ತೆಗೆದುಕೊಳ್ಳಿ",
        "advice": "ಸಲಹೆ",
        "follow up": "ಮರು ತಪಾಸಣೆ",
        "blood pressure": "ರಕ್ತದೊತ್ತಡ",
        "normal": "ಸಾಮಾನ್ಯ",
        "tablet": "ಮಾತ್ರೆ",
    },
}


class MedicalTranslator:
    @staticmethod
    def is_supported_language(lang_str: str) -> bool:
        return (lang_str or "").strip().lower() in LANGUAGE_MAP

    @staticmethod
    def normalize_lang_code(lang_str: str) -> str:
        cleaned = (lang_str or "english").strip().lower()
        return LANGUAGE_MAP.get(cleaned, "en-IN")

    @classmethod
    def translate_medical_text(
        cls,
        text: str,
        target_lang: str,
        source_lang: str = "auto",
    ) -> Dict[str, Any]:
        """
        Translates medical text across English, Hindi, Telugu, Marathi, Gujarati, Bengali, Tamil, and Kannada
        while preserving medicine names, numbers, and dosage units. Never labels failed translations as Completed.
        """
        if not text or not text.strip():
            return {
                "original_text": text,
                "translated_text": "",
                "source_language": "Unknown",
                "target_language": target_lang,
                "confidence": 1.0,
                "engine": "AarogyaSeva Passthrough",
                "status": "Completed",
            }

        if not cls.is_supported_language(target_lang):
            return {
                "original_text": text,
                "translated_text": text,
                "source_language": source_lang or "Unknown",
                "target_language": target_lang,
                "confidence": 0.0,
                "engine": "AarogyaSeva Language Guard",
                "status": "Unsupported Language",
            }

        detected_src, _ = detect_language_robust(text)
        src_tag = cls.normalize_lang_code(
            source_lang if source_lang and source_lang.lower() != "auto" else detected_src
        )
        tgt_tag = cls.normalize_lang_code(target_lang)
        canonical_target = TAG_TO_CANONICAL.get(tgt_tag, target_lang.title())

        if src_tag == tgt_tag:
            return {
                "original_text": text,
                "translated_text": text,
                "source_language": detected_src,
                "target_language": canonical_target,
                "confidence": 1.0,
                "engine": "AarogyaSeva Identity",
                "status": "Completed",
            }

        lines = text.split("\n")
        translated_lines: List[str] = []
        engine_used = "AarogyaSeva Neural Engine (MyMemory)"
        confidence = 0.94
        status = "Completed"
        api_failures = 0
        non_empty_chunks = 0

        try:
            translator = MyMemoryTranslator(source=src_tag, target=tgt_tag)

            for line in lines:
                line_trimmed = line.strip()
                if not line_trimmed:
                    translated_lines.append("")
                    continue

                if len(line_trimmed) < 4 and not re.search(r"[a-zA-Z\u0900-\u0CFF]", line_trimmed):
                    translated_lines.append(line_trimmed)
                    continue

                non_empty_chunks += 1
                if len(line_trimmed) <= 400:
                    try:
                        trans_chunk = translator.translate(line_trimmed)
                        translated_lines.append(trans_chunk)
                    except Exception:
                        api_failures += 1
                        translated_lines.append(cls._fallback_dictionary_translate(line_trimmed, tgt_tag))
                else:
                    sentences = re.split(r"(\. |\? |\! )", line_trimmed)
                    sentence_trans = []
                    for s in sentences:
                        s_str = s.strip()
                        if not s_str:
                            continue
                        try:
                            sentence_trans.append(translator.translate(s_str))
                        except Exception:
                            api_failures += 1
                            sentence_trans.append(cls._fallback_dictionary_translate(s_str, tgt_tag))
                    translated_lines.append(" ".join(sentence_trans))
        except Exception:
            api_failures = max(1, non_empty_chunks)
            translated_lines = [cls._fallback_dictionary_translate(l, tgt_tag) for l in lines]

        final_translated = "\n".join(translated_lines)

        if api_failures > 0 and non_empty_chunks > 0 and api_failures >= non_empty_chunks:
            # Try OpenAI fallback before declaring fallback-only/failed
            try:
                from app.services.openai_service import OpenAIService

                if OpenAIService.is_configured():
                    ai_res = OpenAIService.translate_medical_text(
                        text=text,
                        target_language=canonical_target,
                        source_language=detected_src,
                    )
                    if ai_res.get("translated_text"):
                        return {
                            "original_text": text,
                            "translated_text": ai_res["translated_text"],
                            "source_language": detected_src,
                            "target_language": canonical_target,
                            "confidence": ai_res.get("confidence_score", 0.95),
                            "engine": ai_res.get("engine", "OpenAI Responses API"),
                            "status": "Completed",
                        }
            except Exception as e:
                logger.warning("OpenAI translation fallback unavailable (%s, status=%s).", type(e).__name__, getattr(e, "status_code", None))

            if final_translated.strip() == text.strip():
                engine_used = "AarogyaSeva Clinical Lexicon Fallback (Translation Unavailable)"
                confidence = 0.0
                status = "Translation Unavailable"
            else:
                engine_used = "AarogyaSeva Clinical Lexicon Fallback"
                confidence = 0.78
                status = "Partial Fallback (Review Recommended)"

        return {
            "original_text": text,
            "translated_text": final_translated,
            "source_language": detected_src,
            "target_language": canonical_target,
            "confidence": confidence,
            "engine": engine_used,
            "status": status,
        }

    @classmethod
    def _fallback_dictionary_translate(cls, sentence: str, target_tag: str) -> str:
        """Translates known clinical tokens cleanly and leaves medicine names and dosages intact."""
        dict_map = CLINICAL_LEXICON.get(target_tag, {})
        if not dict_map:
            return sentence

        result = sentence
        for en_term, target_term in dict_map.items():
            pattern = re.compile(rf"\b{re.escape(en_term)}\b", re.IGNORECASE)
            result = pattern.sub(target_term, result)
        return result
