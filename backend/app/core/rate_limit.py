"""
Thread-safe per-user AI request rate limiter for cost and abuse protection.
Enforces per-minute and daily request caps on endpoints that invoke OpenAI.
"""

import time
import threading
from collections import deque
from typing import Deque, Dict

from fastapi import Depends, HTTPException, status

from app.core.config import settings
from app.core.dependencies import get_current_active_user
from app.models.user import User


class UserAIRateLimiter:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._minute_buckets: Dict[int, Deque[float]] = {}
        self._day_buckets: Dict[int, Deque[float]] = {}

    def reset(self) -> None:
        """Clears in-memory counters (useful in automated tests)."""
        with self._lock:
            self._minute_buckets.clear()
            self._day_buckets.clear()

    def check_and_record(self, user_id: int) -> None:
        now = time.monotonic()
        per_minute = max(1, int(getattr(settings, "AI_RATE_LIMIT_PER_MINUTE", 20)))
        per_day = max(per_minute, int(getattr(settings, "AI_DAILY_LIMIT_PER_USER", 200)))

        with self._lock:
            min_q = self._minute_buckets.setdefault(user_id, deque())
            while min_q and now - min_q[0] > 60.0:
                min_q.popleft()
            if len(min_q) >= per_minute:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many AI requests in a short time. Please wait a minute before trying again.",
                )

            day_q = self._day_buckets.setdefault(user_id, deque())
            while day_q and now - day_q[0] > 86400.0:
                day_q.popleft()
            if len(day_q) >= per_day:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Daily AI request limit reached for this account. Please try again later.",
                )

            min_q.append(now)
            day_q.append(now)


ai_rate_limiter = UserAIRateLimiter()


def enforce_ai_rate_limit(
    current_user: User = Depends(get_current_active_user),
) -> User:
    ai_rate_limiter.check_and_record(current_user.id)
    return current_user
