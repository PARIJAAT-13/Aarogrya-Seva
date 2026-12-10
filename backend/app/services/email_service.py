"""
Zero-Cost Email OTP Delivery Service (Standard SMTP STARTTLS / Dev Mock for automated tests).
Never logs OTP codes or SMTP credentials.
"""

import logging
import smtplib
from email.message import EmailMessage
from typing import Dict, List

from fastapi import HTTPException, status

from app.core.config import settings

email_logger = logging.getLogger("aarogya_email")
_DEV_MOCK_OUTBOX: List[Dict[str, str]] = []


def clear_mock_email_outbox() -> None:
    _DEV_MOCK_OUTBOX.clear()


def get_mock_email_outbox() -> List[Dict[str, str]]:
    return list(_DEV_MOCK_OUTBOX)


def is_email_otp_configured() -> bool:
    provider = (getattr(settings, "SMTP_PROVIDER", "disabled") or "disabled").strip().lower()
    if provider == "dev_mock":
        return True
    if provider == "smtp":
        return bool(
            getattr(settings, "SMTP_HOST", "").strip()
            and getattr(settings, "SMTP_USER", "").strip()
            and getattr(settings, "SMTP_PASSWORD", "").strip()
        )
    return False


def send_otp_email(to_email: str, otp_code: str, purpose: str) -> str:
    provider = (getattr(settings, "SMTP_PROVIDER", "disabled") or "disabled").strip().lower()
    if provider == "disabled":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email OTP delivery is not configured on this server (SMTP_PROVIDER=disabled). Please use password login or authenticator MFA.",
        )

    subject = "AarogyaSeva Verification Code"
    body = (
        f"Namaste,\n\n"
        f"Your AarogyaSeva verification code for {purpose.replace('_', ' ')} is: {otp_code}\n\n"
        f"This code expires in {max(1, int(getattr(settings, 'OTP_EXPIRY_SECONDS', 300)) // 60)} minutes.\n"
        f"If you did not request this code, you can safely ignore this email.\n"
    )

    if provider == "dev_mock":
        if (settings.ENVIRONMENT or "").strip().lower() == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Mock email provider cannot be used in production.",
            )
        _DEV_MOCK_OUTBOX.append({"to_email": to_email, "purpose": purpose, "otp": otp_code})
        return "mock_sent"

    if provider != "smtp":
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Unsupported SMTP provider.")

    host = getattr(settings, "SMTP_HOST", "").strip()
    port = int(getattr(settings, "SMTP_PORT", 587) or 587)
    user = getattr(settings, "SMTP_USER", "").strip()
    password = getattr(settings, "SMTP_PASSWORD", "").strip()
    from_addr = (getattr(settings, "SMTP_FROM_EMAIL", "").strip() or user)
    use_tls = bool(getattr(settings, "SMTP_USE_TLS", True))

    if not host or not user or not password:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SMTP credentials are incomplete on the server. Email OTP is unavailable.",
        )

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = from_addr
    msg["To"] = to_email
    msg.set_content(body)

    try:
        with smtplib.SMTP(host, port, timeout=10) as server:
            if use_tls:
                server.starttls()
            server.login(user, password)
            server.send_message(msg)
        email_logger.info("Sent OTP email via SMTP for purpose=%s", purpose)
        return "smtp_sent"
    except Exception as exc:
        email_logger.warning("SMTP OTP delivery failed (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Email delivery failed ({type(exc).__name__}). Please try again later.",
        ) from exc
