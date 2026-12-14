"""
Provider-Independent SMS Delivery Service for AarogyaSeva.
Supports:
- Twilio REST API (`SMS_PROVIDER=twilio`)
- MSG91 Flow/OTP API (`SMS_PROVIDER=msg91`)
- Development/Test-only Mock (`SMS_PROVIDER=dev_mock`, strictly blocked when ENVIRONMENT=production)
- Safe Disabled state (`SMS_PROVIDER=disabled`, returns HTTP 503 instead of simulating success)
"""

import logging
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Dict, Optional

import httpx
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.rbac import mask_phone_number
from app.models.auth_security import SmsDeliveryLog

sms_logger = logging.getLogger("aarogya_sms")


@dataclass
class SmsDeliveryResult:
    provider: str
    status: str  # sent | mock_test | failed
    attempt_count: int
    provider_status_code: Optional[int] = None
    provider_message_id: Optional[str] = None
    error_summary: Optional[str] = None


class SmsProvider(ABC):
    provider_name: str

    @abstractmethod
    def send_sms(self, phone_e164: str, otp_code: str, purpose: str) -> SmsDeliveryResult:
        """Dispatches OTP SMS and returns delivery result or raises HTTPException."""

    def health_check(self) -> Dict[str, object]:
        return {"provider": self.provider_name, "configured": self.provider_name != "disabled"}


class DisabledSmsProvider(SmsProvider):
    provider_name = "disabled"

    def send_sms(self, phone_e164: str, otp_code: str, purpose: str) -> SmsDeliveryResult:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SMS OTP delivery is not configured on this server. Set SMS_PROVIDER and gateway credentials.",
        )


class DevMockSmsProvider(SmsProvider):
    """
    Development and automated testing provider ONLY.
    Refuses execution if ENVIRONMENT=production so fake OTP delivery can never happen in production.
    """

    provider_name = "dev_mock"
    _test_inbox: Dict[str, str] = {}

    @classmethod
    def get_last_test_otp(cls, phone_e164: str) -> Optional[str]:
        if (settings.ENVIRONMENT or "").strip().lower() == "production":
            return None
        return cls._test_inbox.get(phone_e164)

    @classmethod
    def clear_test_inbox(cls) -> None:
        cls._test_inbox.clear()

    def send_sms(self, phone_e164: str, otp_code: str, purpose: str) -> SmsDeliveryResult:
        if (settings.ENVIRONMENT or "").strip().lower() == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Mock SMS provider is prohibited in production.",
            )
        DevMockSmsProvider._test_inbox[phone_e164] = otp_code
        sms_logger.info(
            "DevMockSmsProvider recorded test OTP challenge (purpose=%s, phone=%s).",
            purpose,
            mask_phone_number(phone_e164),
        )
        return SmsDeliveryResult(
            provider="dev_mock",
            status="mock_test",
            attempt_count=1,
            provider_status_code=200,
            provider_message_id=f"mock-{int(time.time())}",
        )


class TwilioSmsProvider(SmsProvider):
    provider_name = "twilio"

    def send_sms(self, phone_e164: str, otp_code: str, purpose: str) -> SmsDeliveryResult:
        sid = (settings.TWILIO_ACCOUNT_SID or "").strip()
        token = (settings.TWILIO_AUTH_TOKEN or "").strip()
        from_num = (settings.TWILIO_FROM_NUMBER or "").strip()
        if not sid or not token or not from_num:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Twilio SMS credentials are incomplete on the server.",
            )

        url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
        body_text = f"Your AarogyaSeva verification code is {otp_code}. Valid for 5 minutes. Do not share this code."
        max_retries = max(0, int(getattr(settings, "SMS_MAX_RETRIES", 2)))
        total_attempts = 1 + max_retries
        last_status: Optional[int] = None
        last_err: Optional[str] = None

        for attempt in range(1, total_attempts + 1):
            try:
                resp = httpx.post(
                    url,
                    data={"To": phone_e164, "From": from_num, "Body": body_text},
                    auth=(sid, token),
                    timeout=10.0,
                )
                last_status = resp.status_code
                if resp.status_code in (200, 201):
                    msg_id = None
                    try:
                        msg_id = resp.json().get("sid")
                    except Exception:
                        pass
                    return SmsDeliveryResult(
                        provider="twilio",
                        status="sent",
                        attempt_count=attempt,
                        provider_status_code=resp.status_code,
                        provider_message_id=msg_id,
                    )
                last_err = f"Twilio HTTP {resp.status_code}"
            except Exception as exc:
                last_err = type(exc).__name__

        return SmsDeliveryResult(
            provider="twilio",
            status="failed",
            attempt_count=total_attempts,
            provider_status_code=last_status,
            error_summary=last_err or "SMS gateway request failed",
        )


class Msg91SmsProvider(SmsProvider):
    provider_name = "msg91"

    def send_sms(self, phone_e164: str, otp_code: str, purpose: str) -> SmsDeliveryResult:
        auth_key = (settings.MSG91_AUTH_KEY or "").strip()
        template_id = (settings.MSG91_TEMPLATE_ID or "").strip()
        if not auth_key or not template_id:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="MSG91 SMS credentials are incomplete on the server.",
            )

        url = "https://control.msg91.com/api/v5/flow/"
        mobile_digits = phone_e164.lstrip("+")
        payload = {
            "template_id": template_id,
            "short_url": "0",
            "recipients": [{"mobiles": mobile_digits, "otp": otp_code}],
        }
        headers = {"authkey": auth_key, "content-type": "application/json"}
        max_retries = max(0, int(getattr(settings, "SMS_MAX_RETRIES", 2)))
        total_attempts = 1 + max_retries
        last_status: Optional[int] = None
        last_err: Optional[str] = None

        for attempt in range(1, total_attempts + 1):
            try:
                resp = httpx.post(url, json=payload, headers=headers, timeout=10.0)
                last_status = resp.status_code
                if resp.status_code in (200, 201, 202):
                    req_id = None
                    try:
                        req_id = resp.json().get("request_id")
                    except Exception:
                        pass
                    return SmsDeliveryResult(
                        provider="msg91",
                        status="sent",
                        attempt_count=attempt,
                        provider_status_code=resp.status_code,
                        provider_message_id=req_id,
                    )
                last_err = f"MSG91 HTTP {resp.status_code}"
            except Exception as exc:
                last_err = type(exc).__name__

        return SmsDeliveryResult(
            provider="msg91",
            status="failed",
            attempt_count=total_attempts,
            provider_status_code=last_status,
            error_summary=last_err or "MSG91 gateway request failed",
        )


def get_sms_provider() -> SmsProvider:
    name = (getattr(settings, "SMS_PROVIDER", "disabled") or "disabled").strip().lower()
    if name == "twilio":
        return TwilioSmsProvider()
    if name == "msg91":
        return Msg91SmsProvider()
    if name == "dev_mock":
        if (settings.ENVIRONMENT or "").strip().lower() == "production":
            return DisabledSmsProvider()
        return DevMockSmsProvider()
    return DisabledSmsProvider()


def ensure_sms_provider_ready() -> SmsProvider:
    """
    Validates upfront that an active SMS provider is configured with credentials before
    processing OTP request/resend/recovery endpoints (fail-closed HTTP 503 if unconfigured).
    """
    provider = get_sms_provider()
    if isinstance(provider, DisabledSmsProvider):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SMS OTP delivery is not configured on this server. Set SMS_PROVIDER and gateway credentials.",
        )
    if isinstance(provider, TwilioSmsProvider):
        if not (settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN and settings.TWILIO_FROM_NUMBER):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Twilio SMS credentials are incomplete on the server.",
            )
    if isinstance(provider, Msg91SmsProvider):
        if not (settings.MSG91_AUTH_KEY and settings.MSG91_TEMPLATE_ID):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="MSG91 SMS credentials are incomplete on the server.",
            )
    return provider


def record_sms_delivery_log(
    db: Session,
    challenge_id: Optional[int],
    phone_e164: str,
    purpose: str,
    result: SmsDeliveryResult,
) -> None:
    try:
        db.add(
            SmsDeliveryLog(
                challenge_id=challenge_id,
                provider=result.provider,
                phone_masked=mask_phone_number(phone_e164) or "****",
                purpose=purpose,
                status=result.status,
                attempt_count=result.attempt_count,
                provider_status_code=result.provider_status_code,
                provider_message_id=result.provider_message_id,
                error_summary=result.error_summary,
            )
        )
        db.commit()
    except Exception:
        db.rollback()
