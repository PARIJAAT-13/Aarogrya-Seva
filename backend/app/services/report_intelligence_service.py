"""
Phase 4 Advanced Medical Report Intelligence & Side-by-Side Comparison Service.
Strictly grounded in source document text:
- Never invents laboratory values, reference ranges, or diagnoses
- Evaluates out-of-range status ONLY when explicit numeric bounds exist in the document
- Flags low extraction confidence / OCR uncertainty clearly
"""

import re
from typing import Any, Dict, List, Optional, Tuple

from app.services.openai_service import OpenAIService

CANONICAL_TEST_ALIASES = {
    "hb": "hemoglobin",
    "haemoglobin": "hemoglobin",
    "hgb": "hemoglobin",
    "hemoglobin": "hemoglobin",
    "fbs": "fasting blood glucose",
    "fasting blood sugar": "fasting blood glucose",
    "fasting glucose": "fasting blood glucose",
    "ppbs": "postprandial blood glucose",
    "rbs": "random blood glucose",
    "hba1c": "hba1c",
    "tsh": "thyroid stimulating hormone (tsh)",
    "wbc": "total wbc count",
    "total leukocyte count": "total wbc count",
    "rbc": "total rbc count",
    "platelets": "platelet count",
    "platelet count": "platelet count",
    "creatinine": "serum creatinine",
    "serum creatinine": "serum creatinine",
    "urea": "blood urea",
    "cholesterol": "total cholesterol",
    "total cholesterol": "total cholesterol",
    "triglycerides": "triglycerides",
    "hdl": "hdl cholesterol",
    "ldl": "ldl cholesterol",
    "alt": "sgpt / alt",
    "sgpt": "sgpt / alt",
    "ast": "sgot / ast",
    "sgot": "sgot / ast",
    "bilirubin": "total bilirubin",
    "total bilirubin": "total bilirubin",
}

LINE_PATTERN = re.compile(
    r"^\s*(?P<name>[A-Za-z][A-Za-z0-9\s/\-\(\)]{1,50}?)\s*[:\-]\s*(?P<val>-?\d+(?:\.\d+)?)\s*"
    r"(?P<unit>[A-Za-z/%µμ\^\d\*]{1,20})?"
    r"(?:\s*(?:\(|\[)?(?:ref(?:erence)?(?:\s*range)?\s*[:\-]?\s*)?(?P<low>\d+(?:\.\d+)?)\s*[-–to]+\s*(?P<high>\d+(?:\.\d+)?)\s*(?:[A-Za-z/%µμ\^\d\*]{0,20})?(?:\)|\])?)?",
    re.IGNORECASE,
)


def canonicalize_test_name(name: str) -> str:
    cleaned = re.sub(r"\s+", " ", (name or "").strip().lower())
    return CANONICAL_TEST_ALIASES.get(cleaned, cleaned)


def extract_structured_lab_observations(
    raw_text: str,
    *,
    ocr_confidence: float = 0.9,
    language: str = "English",
) -> Dict[str, Any]:
    text = (raw_text or "").strip()
    observations: List[Dict[str, Any]] = []
    uncertainty_reasons: List[str] = []

    if len(text) < 25:
        uncertainty_reasons.append("Extracted text is very short; key laboratory lines may be missing or unreadable.")
    if ocr_confidence < 0.72:
        uncertainty_reasons.append(f"Document OCR clarity score is low ({round(ocr_confidence * 100)}%). Verify numbers against the original scan.")

    seen_names = set()
    for line in text.splitlines():
        line_clean = line.strip()
        if not line_clean or len(line_clean) < 5:
            continue
        m = LINE_PATTERN.match(line_clean)
        if not m:
            continue
        test_name = re.sub(r"\s+", " ", m.group("name").strip())
        if test_name.lower() in ("date", "age", "phone", "id", "patient", "ref", "reference"):
            continue
        val_str = m.group("val")
        unit = (m.group("unit") or "").strip()
        low_str = m.group("low")
        high_str = m.group("high")

        try:
            num_val = float(val_str)
        except Exception:
            continue

        ref_low: Optional[float] = float(low_str) if low_str else None
        ref_high: Optional[float] = float(high_str) if high_str else None
        ref_text = f"{low_str} - {high_str}" if (low_str and high_str) else None

        status = "unknown"
        if ref_low is not None and ref_high is not None and ref_low <= ref_high:
            if num_val < ref_low:
                status = "low"
            elif num_val > ref_high:
                status = "high"
            else:
                status = "normal"

        canon = canonicalize_test_name(test_name)
        if canon in seen_names:
            continue
        seen_names.add(canon)

        observations.append(
            {
                "test_name": test_name,
                "canonical_name": canon,
                "value": num_val,
                "value_raw": val_str,
                "unit": unit,
                "reference_low": ref_low,
                "reference_high": ref_high,
                "reference_text": ref_text,
                "status": status,
                "source_snippet": line_clean[:180],
            }
        )

    if not observations:
        uncertainty_reasons.append(
            "No structured test lines with numeric values were automatically matched. Show the original report image or PDF to your healthcare worker."
        )

    flagged = [o for o in observations if o["status"] in ("low", "high")]
    missing_refs = [o for o in observations if o["status"] == "unknown"]

    if missing_refs:
        uncertainty_reasons.append(
            f"{len(missing_refs)} extracted test(s) did not include an explicit reference range in the source text."
        )

    confidence = round(
        max(0.15, min(0.98, ocr_confidence * (0.95 if observations else 0.45))),
        2,
    )

    # Plain-language AI or deterministic summary (never inventing numbers)
    if observations:
        summary_parts = [
            f"Extracted {len(observations)} test value(s) from the source report.",
        ]
        if flagged:
            names = ", ".join(f"{f['test_name']} ({f['status']})" for f in flagged[:5])
            summary_parts.append(f"Values outside the printed reference range: {names}.")
        else:
            summary_parts.append("All values with printed reference ranges fall within those listed bounds.")
        summary_parts.append(
            "AI-extracted summary for understanding only — share the original report with your doctor for interpretation."
        )
        ai_summary = " ".join(summary_parts)
    else:
        ai_summary = (
            "Could not reliably structure laboratory numbers from this document text. "
            "Please share the original report with your doctor or health worker."
        )

    return {
        "observations": observations,
        "extraction_confidence": confidence,
        "uncertainty_note": " ".join(uncertainty_reasons) if uncertainty_reasons else None,
        "ai_summary": ai_summary,
        "flagged_count": len(flagged),
        "live_ai_available": OpenAIService.is_configured(),
        "language": language,
    }


def compare_lab_reports(
    obs_a: List[Dict[str, Any]],
    obs_b: List[Dict[str, Any]],
    label_a: str,
    label_b: str,
) -> Dict[str, Any]:
    map_a = {canonicalize_test_name(o.get("canonical_name") or o.get("test_name", "")): o for o in obs_a}
    map_b = {canonicalize_test_name(o.get("canonical_name") or o.get("test_name", "")): o for o in obs_b}
    all_keys = sorted(set(map_a.keys()) | set(map_b.keys()))

    rows: List[Dict[str, Any]] = []
    comparable_count = 0
    incomparable_count = 0

    for key in all_keys:
        a = map_a.get(key)
        b = map_b.get(key)
        display_name = (b or a).get("test_name") or key.title()

        if a and not b:
            incomparable_count += 1
            rows.append(
                {
                    "test_name": display_name,
                    "previous": a,
                    "current": None,
                    "comparable": False,
                    "reason": f"Present only in {label_a}; cannot compare.",
                    "delta": None,
                    "pct_change": None,
                    "direction": "missing",
                    "explanation": "Recorded only in the earlier report.",
                }
            )
            continue

        if b and not a:
            incomparable_count += 1
            rows.append(
                {
                    "test_name": display_name,
                    "previous": None,
                    "current": b,
                    "comparable": False,
                    "reason": f"Present only in {label_b}; cannot compare.",
                    "delta": None,
                    "pct_change": None,
                    "direction": "new",
                    "explanation": "Recorded only in the newer report.",
                }
            )
            continue

        assert a is not None and b is not None
        unit_a = (a.get("unit") or "").strip().lower()
        unit_b = (b.get("unit") or "").strip().lower()
        if unit_a and unit_b and unit_a != unit_b:
            incomparable_count += 1
            rows.append(
                {
                    "test_name": display_name,
                    "previous": a,
                    "current": b,
                    "comparable": False,
                    "reason": f"Unit mismatch ({a.get('unit')} vs {b.get('unit')}); cannot safely compare numerically.",
                    "delta": None,
                    "pct_change": None,
                    "direction": "unit_mismatch",
                    "explanation": "Different measurement units prevent direct numerical comparison.",
                }
            )
            continue

        val_a = a.get("value")
        val_b = b.get("value")
        if val_a is None or val_b is None:
            incomparable_count += 1
            rows.append(
                {
                    "test_name": display_name,
                    "previous": a,
                    "current": b,
                    "comparable": False,
                    "reason": "Missing numeric value in one or both reports.",
                    "delta": None,
                    "pct_change": None,
                    "direction": "incomparable",
                    "explanation": "Unable to calculate change without both numeric values.",
                }
            )
            continue

        comparable_count += 1
        delta = round(float(val_b) - float(val_a), 3)
        pct = round((delta / abs(float(val_a))) * 100.0, 1) if float(val_a) != 0 else None
        direction = "unchanged" if delta == 0 else ("increased" if delta > 0 else "decreased")
        unit_label = b.get("unit") or a.get("unit") or ""
        explanation = (
            f"Changed from {val_a} to {val_b} {unit_label} ({direction}"
            + (f" by {abs(delta)} {unit_label}" if delta != 0 else "")
            + "). Discuss with your doctor whether this change is clinically meaningful."
        ).strip()

        rows.append(
            {
                "test_name": display_name,
                "previous": a,
                "current": b,
                "comparable": True,
                "reason": None,
                "delta": delta,
                "pct_change": pct,
                "direction": direction,
                "explanation": explanation,
            }
        )

    return {
        "previous_label": label_a,
        "current_label": label_b,
        "comparable_count": comparable_count,
        "incomparable_count": incomparable_count,
        "comparisons": rows,
        "safety_note": (
            "Side-by-side comparison highlights numerical differences from uploaded reports only. "
            "A numerical change by itself does not establish a diagnosis or require changing treatment."
        ),
    }
