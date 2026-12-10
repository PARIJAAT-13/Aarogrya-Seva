"""
Provider-abstracted Document Storage Layer.
Supports local filesystem storage (development) and S3-compatible object storage
(Cloudflare R2 / AWS S3) for persistent production medical document storage,
with magic-byte signature validation and SHA-256 integrity checksums.
"""

import hashlib
import os
from abc import ABC, abstractmethod
from typing import Optional, Tuple
from fastapi import HTTPException, status

from app.core.config import settings

MAGIC_SIGNATURES = {
    "pdf": (b"%PDF-",),
    "png": (b"\x89PNG\r\n\x1a\n",),
    "jpg": (b"\xff\xd8\xff",),
    "jpeg": (b"\xff\xd8\xff",),
}


def validate_magic_bytes(ext: str, content: bytes) -> None:
    """Reject spoofed files whose header signature does not match PDF/JPG/PNG."""
    sigs = MAGIC_SIGNATURES.get(ext.lower())
    if not sigs:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{ext}'. Allowed: pdf, jpg, jpeg, png",
        )
    if not any(content.startswith(sig) for sig in sigs):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content does not match its declared PDF/image format.",
        )


def compute_sha256(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


class StorageProvider(ABC):
    backend_name: str = "local"

    @abstractmethod
    def save_bytes(self, storage_key: str, content: bytes, mime_type: str) -> str:
        """Persist bytes under storage_key and return stored location/path."""

    @abstractmethod
    def read_bytes(self, storage_key_or_path: str) -> bytes:
        """Load file bytes cleanly or raise HTTPException 404."""

    @abstractmethod
    def delete(self, storage_key_or_path: str) -> None:
        """Delete stored object/file safely."""

    @abstractmethod
    def exists(self, storage_key_or_path: str) -> bool:
        """Check whether stored file/object exists."""


class LocalStorageProvider(StorageProvider):
    backend_name = "local"

    def __init__(self, base_dir: Optional[str] = None):
        self.base_dir = base_dir or settings.UPLOAD_DIR
        os.makedirs(self.base_dir, exist_ok=True)

    def _resolve_safe_path(self, key_or_path: str) -> str:
        if os.path.isabs(key_or_path) or key_or_path.startswith("."):
            return os.path.abspath(key_or_path)
        joined = os.path.abspath(os.path.join(self.base_dir, key_or_path))
        base_abs = os.path.abspath(self.base_dir)
        if not joined.startswith(base_abs):
            raise HTTPException(status_code=400, detail="Invalid storage path.")
        return joined

    def save_bytes(self, storage_key: str, content: bytes, mime_type: str) -> str:
        dest = self._resolve_safe_path(storage_key)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with open(dest, "wb") as f:
            f.write(content)
        return dest

    def read_bytes(self, storage_key_or_path: str) -> bytes:
        path = self._resolve_safe_path(storage_key_or_path)
        if not os.path.exists(path):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found on storage server.")
        with open(path, "rb") as f:
            return f.read()

    def delete(self, storage_key_or_path: str) -> None:
        try:
            path = self._resolve_safe_path(storage_key_or_path)
            if os.path.exists(path):
                os.remove(path)
        except Exception:
            pass

    def exists(self, storage_key_or_path: str) -> bool:
        try:
            return os.path.exists(self._resolve_safe_path(storage_key_or_path))
        except Exception:
            return False


class S3CompatibleStorageProvider(StorageProvider):
    """Persistent S3-compatible object storage (Cloudflare R2, AWS S3, MinIO)."""

    backend_name = "s3"

    def __init__(self) -> None:
        if not settings.S3_BUCKET_NAME or not settings.S3_ACCESS_KEY_ID or not settings.S3_SECRET_ACCESS_KEY:
            raise RuntimeError(
                "STORAGE_PROVIDER=s3 requires S3_BUCKET_NAME, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY."
            )
        try:
            import boto3  # type: ignore
        except ImportError as exc:
            raise RuntimeError("boto3 is required when STORAGE_PROVIDER=s3.") from exc

        kwargs = {
            "aws_access_key_id": settings.S3_ACCESS_KEY_ID,
            "aws_secret_access_key": settings.S3_SECRET_ACCESS_KEY,
            "region_name": settings.S3_REGION or "auto",
        }
        if settings.S3_ENDPOINT_URL:
            kwargs["endpoint_url"] = settings.S3_ENDPOINT_URL
        self._client = boto3.client("s3", **kwargs)
        self._bucket = settings.S3_BUCKET_NAME

    def save_bytes(self, storage_key: str, content: bytes, mime_type: str) -> str:
        self._client.put_object(
            Bucket=self._bucket,
            Key=storage_key,
            Body=content,
            ContentType=mime_type or "application/octet-stream",
        )
        return f"s3://{self._bucket}/{storage_key}"

    def read_bytes(self, storage_key_or_path: str) -> bytes:
        key = storage_key_or_path.replace(f"s3://{self._bucket}/", "")
        try:
            resp = self._client.get_object(Bucket=self._bucket, Key=key)
            return resp["Body"].read()
        except Exception as exc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Object not found in cloud storage.") from exc

    def delete(self, storage_key_or_path: str) -> None:
        key = storage_key_or_path.replace(f"s3://{self._bucket}/", "")
        try:
            self._client.delete_object(Bucket=self._bucket, Key=key)
        except Exception:
            pass

    def exists(self, storage_key_or_path: str) -> bool:
        key = storage_key_or_path.replace(f"s3://{self._bucket}/", "")
        try:
            self._client.head_object(Bucket=self._bucket, Key=key)
            return True
        except Exception:
            return False


def get_storage_provider(backend_override: Optional[str] = None) -> StorageProvider:
    backend = (backend_override or settings.STORAGE_PROVIDER or "local").strip().lower()
    if backend == "s3":
        return S3CompatibleStorageProvider()
    return LocalStorageProvider()


def get_storage_status() -> Tuple[str, bool, str]:
    """Returns (provider_name, configured_ok, summary)."""
    provider = (settings.STORAGE_PROVIDER or "local").strip().lower()
    if provider == "s3":
        configured = bool(settings.S3_BUCKET_NAME and settings.S3_ACCESS_KEY_ID and settings.S3_SECRET_ACCESS_KEY)
        return ("s3", configured, "S3/R2 object storage configured" if configured else "Missing S3 credentials")
    return ("local", True, f"Local storage directory ({settings.UPLOAD_DIR})")
