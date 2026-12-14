"""
AarogyaSeva Transactional Email Service & Provider Abstraction.
Supports:
- Resend HTTPS API (`EMAIL_PROVIDER=resend` over port 443 — works on Railway free/hobby tiers)
- Optional SMTP (`EMAIL_PROVIDER=smtp` or `SMTP_PROVIDER=smtp` where outbound SMTP is permitted)
- Dev Mock (`dev_mock` for automated testing only, strictly blocked when ENVIRONMENT=production)
Never logs OTP codes, invitation tokens, message bodies, or provider API keys.
"""

import html
import logging
import os
import smtplib
from abc import ABC, abstractmethod
from email.message import EmailMessage
from typing import Any, Dict, List, Optional

import httpx
from fastapi import HTTPException, status

from app.core.config import settings

email_logger = logging.getLogger("aarogya_email")
_DEV_MOCK_OUTBOX: List[Dict[str, str]] = []


def clear_mock_email_outbox() -> None:
    _DEV_MOCK_OUTBOX.clear()


def get_mock_email_outbox() -> List[Dict[str, str]]:
    return list(_DEV_MOCK_OUTBOX)


def _format_from_header(from_name: str, from_email: str) -> str:
    if "<" in from_email and ">" in from_email:
        return from_email
    return f"{from_name} <{from_email}>" if from_name else from_email


def _get_smtp_config() -> Dict[str, Any]:
    explicit_email_provider = (getattr(settings, "EMAIL_PROVIDER", "") or "").strip().lower()
    smtp_provider = (getattr(settings, "SMTP_PROVIDER", "disabled") or "disabled").strip().lower()
    provider = explicit_email_provider or smtp_provider

    from_email = (
        getattr(settings, "EMAIL_FROM", "").strip()
        or getattr(settings, "SMTP_FROM_EMAIL", "").strip()
        or os.environ.get("SMTP_FROM", "").strip()
    )
    username = (
        getattr(settings, "SMTP_USERNAME", "").strip()
        or getattr(settings, "SMTP_USER", "").strip()
        or from_email
    )
    password = (
        getattr(settings, "SMTP_PASSWORD", "").strip()
        or os.environ.get("SMTP_password", "").strip()
    )
    from_email = from_email or username
    from_name = (
        getattr(settings, "EMAIL_FROM_NAME", "").strip()
        or getattr(settings, "SMTP_FROM_NAME", "").strip()
        or "AarogyaSeva"
    )
    reply_to = getattr(settings, "EMAIL_REPLY_TO", "").strip()
    resend_api_key = getattr(settings, "RESEND_API_KEY", "").strip()

    return {
        "provider": provider,
        "resend_api_key": resend_api_key,
        "host": getattr(settings, "SMTP_HOST", "").strip(),
        "port": int(getattr(settings, "SMTP_PORT", 587) or 587),
        "username": username,
        "password": password,
        "from_email": from_email,
        "from_name": from_name,
        "reply_to": reply_to,
        "use_tls": bool(getattr(settings, "SMTP_USE_TLS", True)),
        "use_ssl": bool(getattr(settings, "SMTP_USE_SSL", False)),
    }


def _wrap_html_layout(title: str, preheader: str, body_html: str) -> str:
    safe_title = html.escape(title)
    safe_preheader = html.escape(preheader)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>{safe_title}</title>
</head>
<body style="margin:0;padding:0;background-color:#F8FAF4;font-family:'Segoe UI',Arial,sans-serif;color:#18201B;">
  <div style="display:none;max-height:0;overflow:hidden;">{safe_preheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8FAF4;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #C0C9BF;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#004526;padding:20px 24px;color:#FFFFFF;">
              <div style="font-size:20px;font-weight:700;letter-spacing:0.3px;">AarogyaSeva</div>
              <div style="font-size:12px;color:#DCEAD9;margin-top:2px;">Community Healthcare Platform</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <h1 style="margin:0 0 12px 0;font-size:20px;color:#18201B;">{safe_title}</h1>
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="background-color:#F8FAF4;padding:16px 24px;border-top:1px solid #E1E8DF;font-size:12px;color:#47524B;">
              This is an automated security/service message from AarogyaSeva. Never share your OTP or password with anyone.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def render_email_template(template_name: str, context: Dict[str, Any]) -> Dict[str, str]:
    esc = lambda k, default="": html.escape(str(context.get(k, default) or default))
    otp = esc("otp_code")
    mins = esc("expiry_minutes", "5")
    name = esc("full_name", "User")
    role = esc("role", "member").replace("_", " ").title()
    setup_url = html.escape(str(context.get("setup_url", "") or ""))
    facility = esc("facility", "AarogyaSeva")

    templates = {
        "welcome": (
            "Welcome to AarogyaSeva",
            f"<p style='font-size:15px;line-height:1.6;'>Namaste {name},</p>"
            f"<p style='font-size:15px;line-height:1.6;'>Your AarogyaSeva account is active. You can sign in anytime using your registered email or mobile number.</p>",
            f"Namaste {name}, welcome to AarogyaSeva. Your account is active.",
        ),
        "email_verification_otp": (
            "Your AarogyaSeva Verification Code",
            f"<p style='font-size:15px;line-height:1.6;'>Namaste,</p>"
            f"<p style='font-size:15px;line-height:1.6;'>Use this 6-digit code to verify your email address:</p>"
            f"<div style='margin:18px 0;padding:14px;background:#EAF3E9;border:1px solid #C0C9BF;border-radius:12px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#004526;'>{otp}</div>"
            f"<p style='font-size:13px;color:#47524B;'>This code expires in {mins} minutes and can be used once.</p>",
            f"Your AarogyaSeva verification code is {otp}. Expires in {mins} minutes.",
        ),
        "password_reset_otp": (
            "AarogyaSeva Password Reset Code",
            f"<p style='font-size:15px;line-height:1.6;'>We received a request to reset your AarogyaSeva password.</p>"
            f"<div style='margin:18px 0;padding:14px;background:#EAF3E9;border:1px solid #C0C9BF;border-radius:12px;text-align:center;font-size:28px;font-weight:700;letter-spacing:6px;color:#004526;'>{otp}</div>"
            f"<p style='font-size:13px;color:#47524B;'>This code expires in {mins} minutes. If you did not request a reset, ignore this email.</p>",
            f"Your AarogyaSeva password reset code is {otp}. Expires in {mins} minutes.",
        ),
        "account_created": (
            "Your AarogyaSeva Account Was Created",
            f"<p style='font-size:15px;line-height:1.6;'>Namaste {name},</p>"
            f"<p style='font-size:15px;line-height:1.6;'>An administrator created your AarogyaSeva account with role <strong>{role}</strong>.</p>"
            + (f"<p><a href='{setup_url}' style='display:inline-block;padding:12px 20px;background:#004526;color:#FFFFFF;text-decoration:none;border-radius:10px;font-weight:600;'>Verify Email &amp; Set Password</a></p>" if setup_url else ""),
            f"Namaste {name}, your AarogyaSeva account ({role}) was created. Setup link: {setup_url}",
        ),
        "admin_invitation": (
            "AarogyaSeva Administrator Invitation",
            f"<p style='font-size:15px;line-height:1.6;'>Namaste {name},</p>"
            f"<p style='font-size:15px;line-height:1.6;'>You have been invited as <strong>{role}</strong> on AarogyaSeva.</p>"
            + (f"<p><a href='{setup_url}' style='display:inline-block;padding:12px 20px;background:#004526;color:#FFFFFF;text-decoration:none;border-radius:10px;font-weight:600;'>Accept Invitation &amp; Set Password</a></p>" if setup_url else "")
            + "<p style='font-size:13px;color:#47524B;'>You will be required to set your own password and enroll Two-Factor Authentication.</p>",
            f"You have been invited as {role} on AarogyaSeva. Accept here: {setup_url}",
        ),
        "doctor_approved": (
            "Doctor Account Verified & Approved",
            f"<p style='font-size:15px;line-height:1.6;'>Namaste Dr. {name},</p>"
            f"<p style='font-size:15px;line-height:1.6;'>Your medical credentials at <strong>{facility}</strong> have been verified and approved. You now have full access to the Doctor Portal.</p>",
            f"Namaste Dr. {name}, your AarogyaSeva doctor credentials have been approved.",
        ),
        "clinic_staff_created": (
            "Clinic Staff Account Ready",
            f"<p style='font-size:15px;line-height:1.6;'>Namaste {name},</p>"
            f"<p style='font-size:15px;line-height:1.6;'>Your Clinic Staff account for <strong>{facility}</strong> is ready.</p>"
            + (f"<p><a href='{setup_url}' style='display:inline-block;padding:12px 20px;background:#004526;color:#FFFFFF;text-decoration:none;border-radius:10px;font-weight:600;'>Verify &amp; Set Your Password</a></p>" if setup_url else ""),
            f"Your AarogyaSeva Clinic Staff account for {facility} is ready. Setup: {setup_url}",
        ),
        "security_notification": (
            "AarogyaSeva Security Alert",
            f"<p style='font-size:15px;line-height:1.6;'>A security-sensitive action occurred on your account: <strong>{esc('event_summary', 'Account update')}</strong>.</p>"
            f"<p style='font-size:13px;color:#47524B;'>If this was not you, reset your password immediately and contact an administrator.</p>",
            f"AarogyaSeva Security Alert: {context.get('event_summary', 'Account update')}",
        ),
        "password_changed": (
            "Your AarogyaSeva Password Was Changed",
            "<p style='font-size:15px;line-height:1.6;'>Your AarogyaSeva password was recently updated and older sessions were signed out.</p>"
            "<p style='font-size:13px;color:#47524B;'>If you did not perform this change, contact support immediately.</p>",
            "Your AarogyaSeva password was changed. If this was not you, contact support immediately.",
        ),
    }

    subject, body_html, text_body = templates.get(template_name, templates["security_notification"])
    return {
        "subject": subject,
        "html": _wrap_html_layout(subject, subject, body_html),
        "text": text_body,
    }


class EmailProvider(ABC):
    provider_name: str

    @abstractmethod
    def is_configured(self) -> bool:
        ...

    @abstractmethod
    def send_email(self, to_email: str, subject: str, html_body: str, text_body: str) -> str:
        ...

    @abstractmethod
    def health_check(self, test_recipient: Optional[str] = None) -> Dict[str, Any]:
        ...

    def send_otp(self, to_email: str, otp_code: str, purpose: str) -> str:
        tpl = "password_reset_otp" if "recover" in (purpose or "").lower() else "email_verification_otp"
        mins = max(1, int(getattr(settings, "OTP_EXPIRY_SECONDS", 300)) // 60)
        rendered = render_email_template(tpl, {"otp_code": otp_code, "expiry_minutes": mins, "purpose": purpose})
        return self.send_email(to_email, rendered["subject"], rendered["html"], rendered["text"])

    def send_password_reset(self, to_email: str, otp_code: str) -> str:
        return self.send_otp(to_email, otp_code, "recover_email")

    def send_invitation(self, to_email: str, full_name: str, role: str, setup_url: str, facility: str = "AarogyaSeva") -> str:
        tpl = "clinic_staff_created" if role == "clinic_staff" else ("admin_invitation" if "admin" in role else "account_created")
        rendered = render_email_template(tpl, {"full_name": full_name, "role": role, "setup_url": setup_url, "facility": facility})
        return self.send_email(to_email, rendered["subject"], rendered["html"], rendered["text"])

    def send_notification(self, to_email: str, template_name: str, context: Dict[str, Any]) -> str:
        rendered = render_email_template(template_name, context)
        return self.send_email(to_email, rendered["subject"], rendered["html"], rendered["text"])


class DisabledEmailProvider(EmailProvider):
    provider_name = "disabled"

    def is_configured(self) -> bool:
        return False

    def send_email(self, to_email: str, subject: str, html_body: str, text_body: str) -> str:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Email delivery is not configured on this server. Configure Resend HTTPS API or SMTP.",
        )

    def health_check(self, test_recipient: Optional[str] = None) -> Dict[str, Any]:
        return {
            "provider": "disabled",
            "transport": "none",
            "configured": False,
            "smtp_connected": False,
            "authenticated": False,
            "test_email_sent": False,
            "error": "Email provider is disabled.",
        }


class DevMockEmailProvider(EmailProvider):
    provider_name = "dev_mock"

    def is_configured(self) -> bool:
        return (settings.ENVIRONMENT or "").strip().lower() != "production"

    def send_email(self, to_email: str, subject: str, html_body: str, text_body: str) -> str:
        if (settings.ENVIRONMENT or "").strip().lower() == "production":
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Mock email provider cannot be used in production.")
        _DEV_MOCK_OUTBOX.append({"to_email": to_email, "subject": subject, "text": text_body})
        return "mock_sent"

    def health_check(self, test_recipient: Optional[str] = None) -> Dict[str, Any]:
        return {
            "provider": "dev_mock",
            "transport": "memory",
            "configured": self.is_configured(),
            "smtp_connected": True,
            "authenticated": True,
            "test_email_sent": False,
            "error": None,
        }


class ResendEmailProvider(EmailProvider):
    provider_name = "resend"

    def __init__(self, cfg: Dict[str, Any]):
        self.cfg = cfg

    def is_configured(self) -> bool:
        return bool(self.cfg["resend_api_key"] and self.cfg["from_email"])

    def send_email(self, to_email: str, subject: str, html_body: str, text_body: str) -> str:
        if not self.is_configured():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Resend email delivery is incomplete (missing RESEND_API_KEY or EMAIL_FROM).",
            )
        payload: Dict[str, Any] = {
            "from": _format_from_header(self.cfg["from_name"], self.cfg["from_email"]),
            "to": [to_email],
            "subject": subject,
            "html": html_body,
            "text": text_body,
        }
        if self.cfg.get("reply_to"):
            payload["reply_to"] = self.cfg["reply_to"]

        try:
            resp = httpx.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {self.cfg['resend_api_key']}", "Content-Type": "application/json"},
                json=payload,
                timeout=12.0,
            )
            if resp.status_code >= 400:
                email_logger.warning("Resend HTTP error status=%s", resp.status_code)
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail=f"Transactional email provider rejected request (HTTP {resp.status_code}).",
                )
            email_logger.info("Sent email via Resend HTTPS API")
            return "resend_sent"
        except HTTPException:
            raise
        except Exception as exc:
            email_logger.warning("Resend request failed (%s)", type(exc).__name__)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Email delivery failed ({type(exc).__name__}).",
            ) from exc

    def health_check(self, test_recipient: Optional[str] = None) -> Dict[str, Any]:
        result: Dict[str, Any] = {
            "provider": "resend",
            "transport": "https_443",
            "configured": self.is_configured(),
            "from_email": self.cfg["from_email"] or None,
            "smtp_connected": False,
            "authenticated": False,
            "test_email_sent": False,
            "error": None,
        }
        if not self.is_configured():
            result["error"] = "Missing RESEND_API_KEY or EMAIL_FROM."
            return result
        try:
            if test_recipient:
                rendered = render_email_template("security_notification", {"event_summary": "Resend HTTPS health verification test"})
                self.send_email(test_recipient, "AarogyaSeva Email Health Check", rendered["html"], rendered["text"])
                result["smtp_connected"] = True
                result["authenticated"] = True
                result["test_email_sent"] = True
            else:
                r = httpx.get(
                    "https://api.resend.com/domains",
                    headers={"Authorization": f"Bearer {self.cfg['resend_api_key']}"},
                    timeout=10.0,
                )
                result["smtp_connected"] = r.status_code < 500
                result["authenticated"] = r.status_code == 200
                if r.status_code != 200:
                    result["error"] = f"HTTP {r.status_code}"
        except Exception as exc:
            result["error"] = type(exc).__name__
        return result


class SmtpEmailProvider(EmailProvider):
    provider_name = "smtp"

    def __init__(self, cfg: Dict[str, Any]):
        self.cfg = cfg

    def is_configured(self) -> bool:
        return bool(self.cfg["host"] and self.cfg["username"] and self.cfg["password"])

    def send_email(self, to_email: str, subject: str, html_body: str, text_body: str) -> str:
        if not self.is_configured():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="SMTP credentials are incomplete on the server.",
            )
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = _format_from_header(self.cfg["from_name"], self.cfg["from_email"])
        msg["To"] = to_email
        msg.set_content(text_body)
        msg.add_alternative(html_body, subtype="html")
        try:
            if self.cfg["use_ssl"]:
                with smtplib.SMTP_SSL(self.cfg["host"], self.cfg["port"], timeout=12) as server:
                    server.login(self.cfg["username"], self.cfg["password"])
                    server.send_message(msg)
            else:
                with smtplib.SMTP(self.cfg["host"], self.cfg["port"], timeout=12) as server:
                    if self.cfg["use_tls"]:
                        server.starttls()
                    server.login(self.cfg["username"], self.cfg["password"])
                    server.send_message(msg)
            email_logger.info("Sent email via SMTP")
            return "smtp_sent"
        except Exception as exc:
            email_logger.warning("SMTP delivery failed (%s)", type(exc).__name__)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Email delivery failed ({type(exc).__name__}).",
            ) from exc

    def health_check(self, test_recipient: Optional[str] = None) -> Dict[str, Any]:
        result: Dict[str, Any] = {
            "provider": "smtp",
            "transport": "smtp_tls" if self.cfg["use_tls"] else ("smtp_ssl" if self.cfg["use_ssl"] else "smtp"),
            "configured": self.is_configured(),
            "host": self.cfg["host"] or None,
            "port": self.cfg["port"],
            "use_tls": self.cfg["use_tls"],
            "use_ssl": self.cfg["use_ssl"],
            "from_email": self.cfg["from_email"] or None,
            "smtp_connected": False,
            "authenticated": False,
            "test_email_sent": False,
            "error": None,
        }
        if not self.is_configured():
            result["error"] = "Missing SMTP_HOST, SMTP_USERNAME, or SMTP_PASSWORD."
            return result
        try:
            cls = smtplib.SMTP_SSL if self.cfg["use_ssl"] else smtplib.SMTP
            with cls(self.cfg["host"], self.cfg["port"], timeout=10) as server:
                result["smtp_connected"] = True
                if not self.cfg["use_ssl"] and self.cfg["use_tls"]:
                    server.starttls()
                server.login(self.cfg["username"], self.cfg["password"])
                result["authenticated"] = True
                if test_recipient:
                    rendered = render_email_template("security_notification", {"event_summary": "SMTP health verification test"})
                    msg = EmailMessage()
                    msg["Subject"] = "AarogyaSeva SMTP Health Check"
                    msg["From"] = _format_from_header(self.cfg["from_name"], self.cfg["from_email"])
                    msg["To"] = test_recipient
                    msg.set_content(rendered["text"])
                    msg.add_alternative(rendered["html"], subtype="html")
                    server.send_message(msg)
                    result["test_email_sent"] = True
        except Exception as exc:
            result["error"] = type(exc).__name__
        return result


def get_email_provider() -> EmailProvider:
    cfg = _get_smtp_config()
    p = cfg["provider"]
    if p == "resend":
        return ResendEmailProvider(cfg)
    if p == "smtp":
        return SmtpEmailProvider(cfg)
    if p == "dev_mock":
        return DevMockEmailProvider()
    return DisabledEmailProvider()


def is_email_otp_configured() -> bool:
    return get_email_provider().is_configured()


def send_templated_email(
    to_email: str,
    template_name: str,
    context: Dict[str, Any],
    raise_on_disabled: bool = True,
) -> str:
    provider = get_email_provider()
    if provider.provider_name == "disabled":
        if raise_on_disabled:
            provider.send_email(to_email, "", "", "")
        return "disabled"
    rendered = render_email_template(template_name, context)
    if provider.provider_name == "dev_mock":
        if (settings.ENVIRONMENT or "").strip().lower() == "production":
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Mock email provider cannot be used in production.")
        _DEV_MOCK_OUTBOX.append({
            "to_email": to_email,
            "template": template_name,
            "purpose": str(context.get("purpose", template_name)),
            "otp": str(context.get("otp_code", "")),
            "setup_url": str(context.get("setup_url", "")),
            "subject": rendered["subject"],
        })
        return "mock_sent"
    return provider.send_email(to_email, rendered["subject"], rendered["html"], rendered["text"])


def send_otp_email(to_email: str, otp_code: str, purpose: str) -> str:
    template_name = "password_reset_otp" if "recover" in (purpose or "").lower() else "email_verification_otp"
    expiry_minutes = max(1, int(getattr(settings, "OTP_EXPIRY_SECONDS", 300)) // 60)
    return send_templated_email(
        to_email=to_email,
        template_name=template_name,
        context={"otp_code": otp_code, "expiry_minutes": expiry_minutes, "purpose": purpose},
        raise_on_disabled=True,
    )


def test_smtp_health(test_recipient: Optional[str] = None) -> Dict[str, Any]:
    return get_email_provider().health_check(test_recipient=test_recipient)
