from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.milestone3 import FamilyMember
from app.models.user import User
from app.schemas.milestone3 import (
    FamilyMemberCreate,
    FamilyMemberResponse,
    FamilyMemberUpdate,
)
from app.services.audit_service import log_activity

router = APIRouter(prefix="/family", tags=["Family Profiles"])


@router.get("/", response_model=List[FamilyMemberResponse])
def list_family_members(
    include_inactive: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List family member profiles owned by the authenticated user."""
    query = db.query(FamilyMember).filter(FamilyMember.account_user_id == current_user.id)
    if not include_inactive:
        query = query.filter(FamilyMember.is_active.is_(True))
    return query.order_by(FamilyMember.created_at.asc()).all()


@router.post("/", response_model=FamilyMemberResponse, status_code=status.HTTP_201_CREATED)
def create_family_member(
    payload: FamilyMemberCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a family member profile under the authenticated user's account."""
    if payload.is_dependent and not payload.guardian_consent_given:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Guardian consent must be confirmed before adding a dependent family profile.",
        )

    member = FamilyMember(
        account_user_id=current_user.id,
        full_name=payload.full_name.strip(),
        relationship_type=payload.relationship_type.strip(),
        date_of_birth=payload.date_of_birth,
        gender=payload.gender,
        blood_group=payload.blood_group,
        village=payload.village,
        preferred_language=payload.preferred_language,
        is_dependent=payload.is_dependent,
        guardian_consent_given=payload.guardian_consent_given,
        notes=payload.notes,
        is_active=True,
    )
    db.add(member)
    db.commit()
    db.refresh(member)

    log_activity(
        db,
        user_id=current_user.id,
        action="FAMILY_MEMBER_CREATED",
        resource_type="family_member",
        resource_id=member.id,
        details=f"Added family member profile ({member.relationship_type})",
        ip_address=request.client.host if request.client else None,
    )
    return member


@router.get("/{member_id}", response_model=FamilyMemberResponse)
def get_family_member(
    member_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member = db.query(FamilyMember).filter(FamilyMember.id == member_id).first()
    if not member or member.account_user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Family member profile not found.",
        )
    return member


@router.put("/{member_id}", response_model=FamilyMemberResponse)
def update_family_member(
    member_id: int,
    payload: FamilyMemberUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    member = db.query(FamilyMember).filter(FamilyMember.id == member_id).first()
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Family member profile not found.")
    if member.account_user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to edit this family member profile.",
        )

    updates = payload.model_dump(exclude_unset=True)
    new_is_dependent = updates.get("is_dependent", member.is_dependent)
    new_consent = updates.get("guardian_consent_given", member.guardian_consent_given)
    if new_is_dependent and not new_consent:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Guardian consent must be confirmed for dependent family profiles.",
        )

    for key, value in updates.items():
        if isinstance(value, str):
            value = value.strip()
        setattr(member, key, value)

    db.commit()
    db.refresh(member)

    log_activity(
        db,
        user_id=current_user.id,
        action="FAMILY_MEMBER_UPDATED",
        resource_type="family_member",
        resource_id=member.id,
        details=f"Updated family member profile fields: {', '.join(updates.keys())}",
        ip_address=request.client.host if request.client else None,
    )
    return member


@router.delete("/{member_id}", status_code=status.HTTP_200_OK)
def deactivate_family_member(
    member_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Soft-remove a family member profile while preserving linked clinical history."""
    member = db.query(FamilyMember).filter(FamilyMember.id == member_id).first()
    if not member:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Family member profile not found.")
    if member.account_user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to remove this family member profile.",
        )

    member.is_active = False
    db.commit()

    log_activity(
        db,
        user_id=current_user.id,
        action="FAMILY_MEMBER_DEACTIVATED",
        resource_type="family_member",
        resource_id=member.id,
        details="Deactivated family member profile",
        ip_address=request.client.host if request.client else None,
    )
    return {"message": "Family member profile removed from active list.", "id": member.id}
