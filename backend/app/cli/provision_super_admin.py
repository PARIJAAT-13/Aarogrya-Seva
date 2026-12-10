"""
Secure owner-controlled CLI to inspect or provision a Super Admin account.

Usage (from backend/):
  python -m app.cli.provision_super_admin --email owner@example.com
"""

import argparse
import secrets
import sys
from getpass import getpass

from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models.user import User, UserRole
from app.services.audit_service import record_audit_event


def provision_super_admin(email: str, prompt_password: bool = False, create_additional: bool = False) -> int:
    normalized_email = email.strip().lower()
    if "@" not in normalized_email or "." not in normalized_email.split("@", 1)[-1]:
        print("Error: Please provide a valid email address.", file=sys.stderr)
        return 1

    db = SessionLocal()
    try:
        existing_super_admins = (
            db.query(User)
            .filter(User.role == UserRole.SUPER_ADMIN.value)
            .order_by(User.id.asc())
            .all()
        )
        if existing_super_admins and not create_additional:
            print("Existing Super Admin account(s) found (preserved):")
            for sa in existing_super_admins:
                print(f"  - ID={sa.id}, email={sa.email}, status={sa.account_status}, mfa_enabled={sa.mfa_enabled}")
            print("Pass --create-additional if you intentionally need another Super Admin account.")
            return 0

        existing_user = db.query(User).filter(User.email == normalized_email).first()
        if existing_user:
            if existing_user.role == UserRole.SUPER_ADMIN.value:
                print(f"Super Admin '{normalized_email}' already exists (ID={existing_user.id}, mfa_enabled={existing_user.mfa_enabled}).")
                return 0
            print(
                f"Refused: '{normalized_email}' already belongs to a '{existing_user.role}' account. "
                "Automatic promotion of patient/doctor/worker accounts is prohibited.",
                file=sys.stderr,
            )
            return 2

        if prompt_password:
            password = getpass("Enter initial Super Admin password (min 12 chars): ")
            if len(password) < 12:
                print("Error: Password must be at least 12 characters.", file=sys.stderr)
                return 1
            generated = False
        else:
            password = secrets.token_urlsafe(18)
            generated = True

        admin = User(
            email=normalized_email,
            hashed_password=hash_password(password),
            role=UserRole.SUPER_ADMIN.value,
            is_active=True,
            account_status="active",
            mfa_enabled=False,
            preferred_language="English",
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)

        record_audit_event(
            db,
            actor_user_id=admin.id,
            actor_role=UserRole.SUPER_ADMIN.value,
            action="SUPER_ADMIN_PROVISIONED",
            category="security",
            resource_type="user",
            resource_id=str(admin.id),
            details="Super Admin provisioned via backend CLI",
        )

        print(f"Super Admin created: ID={admin.id}, email={admin.email}")
        if generated:
            print(f"Temporary one-time password: {password}")
        print("Next required steps at first login (/admin/login):")
        print("  1. Sign in with this email and password.")
        print("  2. Immediately change your password in Profile / Account Security.")
        print("  3. Enroll TOTP Multi-Factor Authentication in 'My Admin MFA'.")
        return 0
    finally:
        db.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Provision an AarogyaSeva Super Admin account.")
    parser.add_argument("--email", required=True, help="Explicitly supplied Super Admin email address")
    parser.add_argument("--prompt-password", action="store_true", help="Prompt interactively instead of generating a random temporary password")
    parser.add_argument("--create-additional", action="store_true", help="Allow creating an additional Super Admin if one already exists")
    args = parser.parse_args()
    return provision_super_admin(
        email=args.email,
        prompt_password=args.prompt_password,
        create_additional=args.create_additional,
    )


if __name__ == "__main__":
    raise SystemExit(main())
