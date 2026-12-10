import uuid
from fastapi import UploadFile, HTTPException, status
from app.core.config import settings
from app.services.storage_service import (
    compute_sha256,
    get_storage_provider,
    validate_magic_bytes,
)

ALLOWED_EXTENSIONS = {"pdf", "jpg", "jpeg", "png"}
ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
}

MAX_FILE_SIZE = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024


def validate_file(file: UploadFile) -> str:
    """Validate file extension and MIME type and return canonical extension."""
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file has no filename.",
        )

    ext = file.filename.split(".")[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    if file.content_type and file.content_type.lower() not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file MIME type '{file.content_type}'. Allowed types: PDF, JPEG, PNG",
        )
    return ext


async def save_uploaded_file_with_metadata(file: UploadFile) -> dict:
    """
    Validates extension, MIME type, magic bytes, and size limit, computes SHA-256,
    and saves via active StorageProvider (local or S3/R2).
    """
    ext = validate_file(file)
    unique_filename = f"{uuid.uuid4().hex}.{ext}"

    chunks = []
    file_size = 0
    while chunk := await file.read(1024 * 1024):
        file_size += len(chunk)
        if file_size > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB}MB.",
            )
        chunks.append(chunk)

    raw_bytes = b"".join(chunks)
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")

    validate_magic_bytes(ext, raw_bytes)
    checksum = compute_sha256(raw_bytes)

    provider = get_storage_provider()
    storage_key = unique_filename
    stored_path = provider.save_bytes(
        storage_key=storage_key,
        content=raw_bytes,
        mime_type=file.content_type or "application/octet-stream",
    )

    return {
        "stored_name": unique_filename,
        "file_path": stored_path,
        "file_size": file_size,
        "storage_backend": provider.backend_name,
        "storage_key": storage_key,
        "checksum_sha256": checksum,
    }


async def save_uploaded_file(file: UploadFile) -> tuple[str, str, int]:
    """Backward-compatible wrapper returning (stored_filename, filepath, size)."""
    meta = await save_uploaded_file_with_metadata(file)
    return meta["stored_name"], meta["file_path"], meta["file_size"]


def read_stored_file_bytes(file_path: str, storage_backend: str = "local", storage_key: str | None = None) -> bytes:
    provider = get_storage_provider(storage_backend)
    target = storage_key if (storage_backend == "s3" and storage_key) else file_path
    return provider.read_bytes(target)


def delete_stored_file(filepath: str, storage_backend: str = "local", storage_key: str | None = None) -> None:
    try:
        provider = get_storage_provider(storage_backend)
        target = storage_key if (storage_backend == "s3" and storage_key) else filepath
        provider.delete(target)
    except Exception:
        pass
