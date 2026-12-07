import math
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.database.session import get_db
from app.models.milestone3 import LocalHealthResource
from app.models.user import User
from app.schemas.milestone3 import (
    LocalHealthResourceCreate,
    LocalHealthResourceResponse,
    LocalHealthResourceUpdate,
    LocalHealthResourceVerifyRequest,
)
from app.services.audit_service import log_activity

router = APIRouter(prefix="/resources", tags=["Verified Local Health Resources"])


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


@router.get("/", response_model=List[LocalHealthResourceResponse])
def search_local_health_resources(
    query: Optional[str] = Query(None),
    area: Optional[str] = Query(None),
    district: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    resource_type: Optional[str] = Query(None),
    verified_only: bool = Query(False),
    include_inactive: bool = Query(False),
    latitude: Optional[float] = Query(None),
    longitude: Optional[float] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Search verified/public health resources by area, district, type, or optional coordinates."""
    q = db.query(LocalHealthResource)
    if not (include_inactive and current_user.role == "admin"):
        q = q.filter(LocalHealthResource.is_active.is_(True))
    if verified_only:
        q = q.filter(LocalHealthResource.verification_status == "verified")
    if resource_type:
        q = q.filter(LocalHealthResource.resource_type == resource_type)

    rows = q.order_by(LocalHealthResource.verification_status.asc(), LocalHealthResource.name.asc()).all()

    filtered: List[LocalHealthResource] = []
    q_text = query.strip().lower() if query else ""
    area_text = area.strip().lower() if area else ""
    district_text = district.strip().lower() if district else ""
    state_text = state.strip().lower() if state else ""

    for item in rows:
        haystack = " ".join(
            filter(
                None,
                [
                    item.name,
                    item.address,
                    item.village_or_area,
                    item.district,
                    item.state,
                    item.pincode,
                    item.source_name,
                ],
            )
        ).lower()
        if q_text and q_text not in haystack:
            continue
        if area_text and area_text not in (item.village_or_area or "").lower() and area_text not in haystack:
            continue
        if district_text and district_text not in (item.district or "").lower():
            continue
        if state_text and state_text not in (item.state or "").lower():
            continue
        filtered.append(item)

    if latitude is not None and longitude is not None:
        filtered.sort(
            key=lambda item: (
                0 if item.latitude is not None and item.longitude is not None else 1,
                _haversine_km(latitude, longitude, item.latitude, item.longitude)
                if item.latitude is not None and item.longitude is not None
                else 99999.0,
            )
        )

    return filtered


@router.post("/", response_model=LocalHealthResourceResponse, status_code=status.HTTP_201_CREATED)
def create_local_health_resource(
    payload: LocalHealthResourceCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Admin creates a new local health resource listing (initially marked unverified until reviewed)."""
    resource = LocalHealthResource(
        name=payload.name.strip(),
        resource_type=payload.resource_type,
        address=payload.address.strip() if payload.address else None,
        village_or_area=payload.village_or_area.strip(),
        district=payload.district.strip(),
        state=payload.state.strip(),
        pincode=payload.pincode.strip() if payload.pincode else None,
        phone_number=payload.phone_number.strip() if payload.phone_number else None,
        opening_hours=payload.opening_hours.strip() if payload.opening_hours else None,
        latitude=payload.latitude,
        longitude=payload.longitude,
        source_name=payload.source_name.strip(),
        verification_status="unverified",
        is_active=True,
    )
    db.add(resource)
    db.commit()
    db.refresh(resource)

    log_activity(
        db,
        user_id=current_user.id,
        action="HEALTH_RESOURCE_CREATED",
        resource_type="local_health_resource",
        resource_id=resource.id,
        details=f"Created local health resource '{resource.name}' ({resource.resource_type})",
        ip_address=request.client.host if request.client else None,
    )
    return resource


@router.put("/{resource_id}", response_model=LocalHealthResourceResponse)
def update_local_health_resource(
    resource_id: int,
    payload: LocalHealthResourceUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    resource = db.query(LocalHealthResource).filter(LocalHealthResource.id == resource_id).first()
    if not resource:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Health resource not found.")

    updates = payload.model_dump(exclude_unset=True)
    for key, val in updates.items():
        if isinstance(val, str):
            val = val.strip()
        setattr(resource, key, val)

    db.commit()
    db.refresh(resource)

    log_activity(
        db,
        user_id=current_user.id,
        action="HEALTH_RESOURCE_UPDATED",
        resource_type="local_health_resource",
        resource_id=resource.id,
        details=f"Updated local health resource '{resource.name}'",
        ip_address=request.client.host if request.client else None,
    )
    return resource


@router.patch("/{resource_id}/verify", response_model=LocalHealthResourceResponse)
def verify_local_health_resource(
    resource_id: int,
    payload: LocalHealthResourceVerifyRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    """Admin marks a resource as verified, unverified, or needs_review with verification audit timestamp."""
    resource = db.query(LocalHealthResource).filter(LocalHealthResource.id == resource_id).first()
    if not resource:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Health resource not found.")

    resource.verification_status = payload.verification_status
    if payload.verification_status == "verified":
        resource.verified_by_user_id = current_user.id
        resource.verified_at = datetime.now(timezone.utc)
        resource.last_verified_date = (
            payload.last_verified_date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
        )
    elif payload.last_verified_date:
        resource.last_verified_date = payload.last_verified_date

    db.commit()
    db.refresh(resource)

    log_activity(
        db,
        user_id=current_user.id,
        action="HEALTH_RESOURCE_VERIFIED",
        resource_type="local_health_resource",
        resource_id=resource.id,
        details=f"Marked '{resource.name}' as {payload.verification_status}",
        ip_address=request.client.host if request.client else None,
    )
    return resource
