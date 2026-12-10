"""
E.164 Phone Number Normalization & Validation.
Handles Indian (+91) and international mobile numbers consistently without trusting
raw unnormalized spacing/punctuation.
"""

import re
from fastapi import HTTPException, status

SUPPORTED_COUNTRY_CODES = {
    "+91": "India (+91)",
    "+1": "US / Canada (+1)",
    "+44": "United Kingdom (+44)",
    "+971": "UAE (+971)",
    "+65": "Singapore (+65)",
    "+61": "Australia (+61)",
    "+880": "Bangladesh (+880)",
    "+977": "Nepal (+977)",
}


def normalize_e164(raw_phone: str, default_country_code: str = "+91") -> str:
    """
    Normalizes input into strict E.164 format (+<country><subscriber>), e.g. '+919876543210'.
    Raises HTTP 400 if the input cannot form a valid 8-15 digit E.164 phone number.
    """
    if not raw_phone or not raw_phone.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter a valid mobile number.",
        )

    cleaned = raw_phone.strip()
    cc = (default_country_code or "+91").strip()
    if not cc.startswith("+"):
        cc = f"+{re.sub(r'[^0-9]', '', cc)}"
    else:
        cc = f"+{re.sub(r'[^0-9]', '', cc)}"

    if len(cc) < 2 or len(cc) > 5:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid country dialing code.",
        )

    if cleaned.startswith("+"):
        digits = re.sub(r"[^0-9]", "", cleaned)
        candidate = f"+{digits}"
    elif cleaned.startswith("00"):
        digits = re.sub(r"[^0-9]", "", cleaned[2:])
        candidate = f"+{digits}"
    else:
        digits = re.sub(r"[^0-9]", "", cleaned)
        if digits.startswith("0") and len(digits) >= 10:
            digits = digits.lstrip("0")
        cc_digits = cc[1:]
        if digits.startswith(cc_digits) and len(digits) > 10:
            candidate = f"+{digits}"
        else:
            candidate = f"{cc}{digits}"

    if not re.match(r"^\+[1-9][0-9]{7,14}$", candidate):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid mobile number format. Include country code or 10-digit mobile number.",
        )

    # Extra sanity validation for Indian +91 mobile numbers (must be 10 digits starting 6-9)
    if candidate.startswith("+91") and not re.match(r"^\+91[6-9][0-9]{9}$", candidate):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid Indian mobile number. Expected 10 digits starting with 6-9.",
        )

    return candidate
