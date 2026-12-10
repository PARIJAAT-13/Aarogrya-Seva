from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.dependencies import get_current_user
from app.core.rbac import verify_staff_patient_access
from app.database.session import get_db
from app.models.document import MedicalDocument
from app.models.medical_record import PatientHistory
from app.models.milestone3 import FamilyMember, WorkerPatientAssignment
from app.models.patient import PatientProfile
from app.models.user import ADMIN_PORTAL_ROLES, User, UserRole
from app.schemas.document import DocumentResponse
from app.services.audit_service import log_activity
from app.services.file_service import (
    delete_stored_file,
    read_stored_file_bytes,
    save_uploaded_file_with_metadata,
)

router = APIRouter(prefix="/medical-documents", tags=["Medical Documents"])


def map_document_response(doc: MedicalDocument) -> DocumentResponse:
    uploaded_name = "System"
    if doc.uploader:
        if doc.uploader.worker_profile:
            uploaded_name = doc.uploader.worker_profile.full_name
        elif doc.uploader.patient_profile:
            uploaded_name = doc.uploader.patient_profile.full_name
        elif doc.uploader.role in ADMIN_PORTAL_ROLES:
            uploaded_name = "Administrator"
        else:
            uploaded_name = doc.uploader.email

    return DocumentResponse(
        id=doc.id,
        patient_id=doc.patient_id,
        family_member_id=doc.family_member_id,
        patient_name=doc.patient.full_name if doc.patient else "Unknown",
        uploaded_by_id=doc.uploaded_by_id,
        uploaded_by_name=uploaded_name,
        document_type=doc.document_type,
        title=doc.title,
        description=doc.description,
        file_name=doc.file_name,
        original_filename=doc.original_filename,
        file_size=doc.file_size,
        mime_type=doc.mime_type,
        storage_backend=getattr(doc, "storage_backend", "local") or "local",
        checksum_sha256=getattr(doc, "checksum_sha256", None),
        retention_until=getattr(doc, "retention_until", None),
        status=doc.status,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


def _authorize_document_access(
    db: Session,
    current_user: User,
    doc: MedicalDocument,
    request: Optional[Request] = None,
) -> None:
    if current_user.role == UserRole.PATIENT.value:
        if not current_user.patient_profile or current_user.patient_profile.id != doc.patient_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        return
    if current_user.role not in ADMIN_PORTAL_ROLES:
        verify_staff_patient_access(db, current_user, doc.patient_id, request)


@router.get("/", response_model=List[DocumentResponse])
def list_documents(
    request: Request,
    patient_id: Optional[int] = Query(None, description="Filter by patient ID"),
    family_member_id: Optional[int] = Query(None, description="Filter by family member profile ID"),
    document_type: Optional[str] = Query(None, description="Filter by type: prescription, discharge_summary, medical_report, other"),
    search: Optional[str] = Query(None, description="Search title or filename"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(MedicalDocument).filter(MedicalDocument.deleted_at.is_(None))

    if current_user.role == UserRole.PATIENT.value:
        if not current_user.patient_profile:
            return []
        query = query.filter(MedicalDocument.patient_id == current_user.patient_profile.id)
    elif current_user.role not in ADMIN_PORTAL_ROLES:
        assigned_ids = [
            row.patient_id
            for row in db.query(WorkerPatientAssignment.patient_id)
            .filter(
                WorkerPatientAssignment.worker_user_id == current_user.id,
                WorkerPatientAssignment.is_active.is_(True),
                WorkerPatientAssignment.consent_status == "granted",
            )
            .all()
        ]
        if patient_id is not None:
            if patient_id not in assigned_ids:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Access denied: patient has not granted active consent assignment.",
                )
            query = query.filter(MedicalDocument.patient_id == patient_id)
        else:
            query = query.filter(MedicalDocument.patient_id.in_(assigned_ids or [-1]))
    elif patient_id:
        query = query.filter(MedicalDocument.patient_id == patient_id)

    if family_member_id is not None:
        query = query.filter(MedicalDocument.family_member_id == family_member_id)

    if document_type:
        query = query.filter(MedicalDocument.document_type == document_type)

    if search:
        search_fmt = f"%{search.strip()}%"
        query = query.filter(
            (MedicalDocument.title.ilike(search_fmt))
            | (MedicalDocument.original_filename.ilike(search_fmt))
        )

    docs = query.order_by(MedicalDocument.created_at.desc()).all()
    return [map_document_response(d) for d in docs]


@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    document_type: str = Form(..., description="prescription, discharge_summary, medical_report, or other"),
    title: str = Form(...),
    description: Optional[str] = Form(None),
    patient_id: Optional[int] = Form(None),
    family_member_id: Optional[int] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    is_prod = (settings.ENVIRONMENT or "").strip().lower() == "production"
    storage_backend = (settings.STORAGE_PROVIDER or "local").strip().lower()
    if is_prod and storage_backend != "s3":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Medical document upload is temporarily unavailable because persistent cloud storage (S3/R2) is not configured in production.",
        )

    if current_user.role == UserRole.PATIENT.value:
        if not current_user.patient_profile:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No patient profile found for this account.")
        target_patient_id = current_user.patient_profile.id
    else:
        if not patient_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="patient_id is required when uploading as healthcare staff.")
        verify_staff_patient_access(db, current_user, patient_id, request)
        target_patient_id = patient_id

    patient = db.query(PatientProfile).filter(PatientProfile.id == target_patient_id).first()
    if not patient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target patient not found.")

    if family_member_id is not None:
        member = (
            db.query(FamilyMember)
            .filter(
                FamilyMember.id == family_member_id,
                FamilyMember.account_user_id == patient.user_id,
                FamilyMember.is_active.is_(True),
            )
            .first()
        )
        if not member:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected family profile was not found.")

    meta = await save_uploaded_file_with_metadata(file)
    retention_days = max(30, int(getattr(settings, "DOCUMENT_DEFAULT_RETENTION_DAYS", 2555)))
    retention_until = datetime.now(timezone.utc) + timedelta(days=retention_days)

    doc = MedicalDocument(
        patient_id=target_patient_id,
        family_member_id=family_member_id,
        uploaded_by_id=current_user.id,
        document_type=document_type.lower().strip(),
        title=title.strip(),
        description=description.strip() if description else None,
        file_name=meta["stored_name"],
        original_filename=file.filename or meta["stored_name"],
        file_path=meta["file_path"],
        file_size=meta["file_size"],
        mime_type=file.content_type or "application/octet-stream",
        storage_backend=meta["storage_backend"],
        storage_key=meta["storage_key"],
        checksum_sha256=meta["checksum_sha256"],
        retention_until=retention_until,
        status="Verified",
    )
    db.add(doc)
    db.flush()

    type_labels = {
        "prescription": "Prescription Uploaded",
        "discharge_summary": "Discharge Summary Uploaded",
        "medical_report": "Medical Lab Report Uploaded",
        "other": "Medical Document Uploaded",
    }
    history = PatientHistory(
        patient_id=target_patient_id,
        family_member_id=family_member_id,
        recorded_by_id=current_user.id,
        event_type="Document Upload",
        title=type_labels.get(doc.document_type, "Document Uploaded"),
        description=f"Uploaded '{doc.title}' ({doc.original_filename})",
        event_date=datetime.now().strftime("%Y-%m-%d"),
    )
    db.add(history)
    db.commit()
    db.refresh(doc)

    log_activity(db, current_user.id, "UPLOAD_DOCUMENT", "document", str(doc.id), f"Uploaded {doc.document_type} ({doc.storage_backend})")
    return map_document_response(doc)


@router.get("/{document_id}", response_model=DocumentResponse)
def get_document_details(
    document_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(MedicalDocument).filter(MedicalDocument.id == document_id, MedicalDocument.deleted_at.is_(None)).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    _authorize_document_access(db, current_user, doc, request)
    return map_document_response(doc)


@router.get("/{document_id}/download")
def download_document(
    document_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(MedicalDocument).filter(MedicalDocument.id == document_id, MedicalDocument.deleted_at.is_(None)).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    _authorize_document_access(db, current_user, doc, request)

    file_bytes = read_stored_file_bytes(
        doc.file_path,
        storage_backend=getattr(doc, "storage_backend", "local") or "local",
        storage_key=getattr(doc, "storage_key", None),
    )
    log_activity(db, current_user.id, "DOWNLOAD_DOCUMENT", "document", str(doc.id), f"Downloaded document #{doc.id}")
    return Response(
        content=file_bytes,
        media_type=doc.mime_type,
        headers={"Content-Disposition": f'attachment; filename="{doc.original_filename}"'},
    )


@router.get("/{document_id}/view")
def view_document_inline(
    document_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(MedicalDocument).filter(MedicalDocument.id == document_id, MedicalDocument.deleted_at.is_(None)).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    _authorize_document_access(db, current_user, doc, request)

    file_bytes = read_stored_file_bytes(
        doc.file_path,
        storage_backend=getattr(doc, "storage_backend", "local") or "local",
        storage_key=getattr(doc, "storage_key", None),
    )
    log_activity(db, current_user.id, "VIEW_DOCUMENT", "document", str(doc.id), f"Viewed inline document #{doc.id}")
    return Response(
        content=file_bytes,
        media_type=doc.mime_type,
        headers={"Content-Disposition": f'inline; filename="{doc.original_filename}"'},
    )


@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(MedicalDocument).filter(MedicalDocument.id == document_id, MedicalDocument.deleted_at.is_(None)).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    is_admin = current_user.role in ADMIN_PORTAL_ROLES
    is_uploader = doc.uploaded_by_id == current_user.id
    is_owner_patient = (
        current_user.role == UserRole.PATIENT.value
        and current_user.patient_profile is not None
        and current_user.patient_profile.id == doc.patient_id
    )
    if not (is_admin or is_uploader or is_owner_patient):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission to delete this document.")

    delete_stored_file(
        doc.file_path,
        storage_backend=getattr(doc, "storage_backend", "local") or "local",
        storage_key=getattr(doc, "storage_key", None),
    )
    doc.deleted_at = datetime.now(timezone.utc)
    doc.status = "Deleted"
    db.commit()

    log_activity(
        db,
        current_user.id,
        "DELETE_DOCUMENT",
        "document",
        str(document_id),
        f"Deleted document #{document_id}",
        ip_address=request.client.host if request and request.client else None,
    )
    return {"message": "Document deleted successfully."}
