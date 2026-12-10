"""
Centralized Observability Middleware & Structured JSON Logging.
Tracks request IDs, API latency, status codes, and error rates while
strictly avoiding logging secrets, tokens, or patient health records.
"""

import json
import logging
import time
import uuid
from typing import Optional
from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.security import decode_access_token
from app.database.session import SessionLocal
from app.models.enterprise import ApiRequestMetric

obs_logger = logging.getLogger("aarogya_observability")


class ObservabilityMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:16]
        request.state.request_id = request_id
        start = time.perf_counter()

        user_id: Optional[int] = None
        user_role: Optional[str] = None
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            payload = decode_access_token(auth_header[7:].strip())
            if payload and payload.get("sub"):
                try:
                    user_id = int(payload["sub"])
                    user_role = payload.get("role")
                except Exception:
                    pass

        error_type: Optional[str] = None
        status_code = 500
        try:
            response = await call_next(request)
            status_code = response.status_code
        except Exception as exc:
            error_type = type(exc).__name__
            raise
        finally:
            latency_ms = round((time.perf_counter() - start) * 1000.0, 2)
            path = request.url.path
            if path.startswith("/api"):
                self._record_metric(
                    request_id=request_id,
                    method=request.method,
                    path=path[:250],
                    status_code=status_code,
                    latency_ms=latency_ms,
                    user_id=user_id,
                    user_role=user_role,
                    error_type=error_type,
                )
            obs_logger.info(
                json.dumps(
                    {
                        "event": "http_request",
                        "request_id": request_id,
                        "method": request.method,
                        "path": path,
                        "status_code": status_code,
                        "latency_ms": latency_ms,
                    }
                )
            )

        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), geolocation=(), microphone=(self)"
        return response

    @staticmethod
    def _record_metric(
        request_id: str,
        method: str,
        path: str,
        status_code: int,
        latency_ms: float,
        user_id: Optional[int],
        user_role: Optional[str],
        error_type: Optional[str],
    ) -> None:
        db = SessionLocal()
        try:
            db.add(
                ApiRequestMetric(
                    request_id=request_id,
                    method=method,
                    path=path,
                    status_code=status_code,
                    latency_ms=latency_ms,
                    user_id=user_id,
                    user_role=user_role,
                    error_type=error_type,
                )
            )
            db.commit()
        except Exception:
            db.rollback()
        finally:
            db.close()
