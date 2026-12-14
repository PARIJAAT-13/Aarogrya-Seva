"""
AarogyaSeva SMTP Email & Responsive HTML Template Service.
Supports SMTP_TLS (STARTTLS), SMTP_SSL, and dev_mock (tests only).
Never logs OTP codes, invitation tokens, or SMTP credentials.
"""

import html
import logging
import os
import smtplib
from email.message import EmailMessage
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status

from app.core.config import settings

email_logger = logging.getLogger("aarogya_email")
_DEV_MOCK_OUTBOX: List[Dict[str, str]] = []


def clear_mock_email_outbox() -> None:
    _DEV_MOCK_OUTBOX.clear()


def get_mock_email_outbox() -> List[Dict[str, str]]:
    return list(_DEV_MOCK_OUTBOX)


def _get_smtp_config() -> Dict[str, Any]:
    provider = (getattr(settings, "SMTP_PROVIDER", "disabled") or "disabled").strip().lower()
    from_email = (
        getattr(settings, "SMTP_FROM_EMAIL", "").strip()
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
    from_name = getattr(settings, "SMTP_FROM_NAME", "AarogyaSeva").strip() or "AarogyaSeva"
    return {
        "provider": provider,
        "host": getattr(settings, "SMTP_HOST", "").strip(),
        "port": int(getattr(settings, "SMTP_PORT", 587) or 587),
        "username": username,
        "password": password,
        "from_email": from_email,
        "from_name": from_name,
        "use_tls": bool(getattr(settings, "SMTP_USE_TLS", True)),
        "use_ssl": bool(getattr(settings, "SMTP_USE_SSL", False)),
    }


def is_email_otp_configured() -> bool:
    cfg = _get_smtp_config()
    if cfg["provider"] == "dev_mock":
        return True
    if cfg["provider"] == "smtp":
        return bool(cfg["host"] and cfg["username"] and cfg["password"])
    return False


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


def send_templated_email(
    to_email: str,
    template_name: str,
    context: Dict[str, Any],
    raise_on_disabled: bool = True,
) -> str:
    cfg = _get_smtp_config()
    provider = cfg["provider"]

    if provider == "disabled":
        if raise_on_disabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Email delivery is not configured on this server (SMTP_PROVIDER=disabled).",
            )
        return "disabled"

    rendered = render_email_template(template_name, context)

    if provider == "dev_mock":
        if (settings.ENVIRONMENT or "").strip().lower() == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Mock email provider cannot be used in production.",
            )
        _DEV_MOCK_OUTBOX.append({
            "to_email": to_email,
            "template": template_name,
            "purpose": str(context.get("purpose", template_name)),
            "otp": str(context.get("otp_code", "")),
            "setup_url": str(context.get("setup_url", "")),
            "subject": rendered["subject"],
        })
        return "mock_sent"

    if provider != "smtp":
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Unsupported SMTP provider.")

    if not cfg["host"] or not cfg["username"] or not cfg["password"]:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="SMTP credentials are incomplete on the server.",
        )

    msg = EmailMessage()
    msg["Subject"] = rendered["subject"]
    msg["From"] = f"{cfg['from_name']} <{cfg['from_email']}>"
    msg["To"] = to_email
    msg.set_content(rendered["text"])
    msg.add_alternative(rendered["html"], subtype="html")

    try:
        if cfg["use_ssl"]:
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=12) as server:
                server.login(cfg["username"], cfg["password"])
                server.send_message(msg)
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=12) as server:
                if cfg["use_tls"]:
                    server.starttls()
                server.login(cfg["username"], cfg["password"])
                server.send_message(msg)
        email_logger.info("Sent templated email template=%s", template_name)
        return "smtp_sent"
    except Exception as exc:
        email_logger.warning("SMTP delivery failed (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Email delivery failed ({type(exc).__name__}).",
        ) from exc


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
    cfg = _get_smtp_config()
    result: Dict[str, Any] = {
        "provider": cfg["provider"],
        "configured": is_email_otp_configured(),
        "host": cfg["host"] or None,
        "port": cfg["port"],
        "use_tls": cfg["use_tls"],
        "use_ssl": cfg["use_ssl"],
        "from_email": cfg["from_email"] or None,
        "smtp_connected": False,
        "authenticated": False,
        "test_email_sent": False,
        "error": None,
    }
    if cfg["provider"] != "smtp":
        result["error"] = "SMTP_PROVIDER is not set to 'smtp'."
        return result
    if not result["configured"]:
        result["error"] = "Missing SMTP_HOST, SMTP_USERNAME, or SMTP_PASSWORD."
        return result

    try:
        if cfg["use_ssl"]:
            with smtplib.SMTP_SSL(cfg["host"], cfg["port"], timeout=10) as server:
                result["smtp_connected"] = True
                server.login(cfg["username"], cfg["password"])
                result["authenticated"] = True
                if test_recipient:
                    rendered = render_email_template("security_notification", {"event_summary": "SMTP health verification test"})
                    msg = EmailMessage()
                    msg["Subject"] = "AarogyaSeva SMTP Health Check"
                    msg["From"] = f"{cfg['from_name']} <{cfg['from_email']}>"
                    msg["To"] = test_recipient
                    msg.set_content(rendered["text"])
                    msg.add_alternative(rendered["html"], subtype="html")
                    server.send_message(msg)
                    result["test_email_sent"] = True
        else:
            with smtplib.SMTP(cfg["host"], cfg["port"], timeout=10) as server:
                result["smtp_connected"] = True
                if cfg["use_tls"]:
                    server.starttls()
                server.login(cfg["username"], cfg["password"])
                result["authenticated"] = True
                if test_recipient:
                    rendered = render_email_template("security_notification", {"event_summary": "SMTP health verification test"})
                    msg = EmailMessage()
                    msg["Subject"] = "AarogyaSeva SMTP Health Check"
                    msg["From"] = f"{cfg['from_name']} <{cfg['from_email']}>"
                    msg["To"] = test_recipient
                    msg.set_content(rendered["text"])
                    msg.add_alternative(rendered["html"], subtype="html")
                    server.send_message(msg)
                    result["test_email_sent"] = True
    except Exception as exc:
        result["error"] = f"{type(exc).__name__}"
    return result
