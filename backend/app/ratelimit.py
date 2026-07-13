"""A tiny dependency-free, in-memory fixed-window rate limiter.

Keyed by client IP + a logical bucket name (e.g. "login"). Good enough to blunt
brute-force / credential-stuffing against the auth endpoints on a single-process
deployment. For a multi-replica deployment this should be backed by Redis, but
the interface here (``enforce``) would stay the same.
"""
from __future__ import annotations

import threading
import time

from fastapi import HTTPException, Request, status

from .config import get_settings

settings = get_settings()

# (bucket, client_ip) -> (window_start_epoch, count)
_hits: dict[tuple[str, str], tuple[float, int]] = {}
_lock = threading.Lock()


def reset() -> None:
    """Clear all counters (used by tests)."""
    with _lock:
        _hits.clear()


def _client_ip(request: Request) -> str:
    # Honour a single proxy hop (Railway/most PaaS set X-Forwarded-For).
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def enforce(request: Request, bucket: str, limit: int) -> None:
    """Raise HTTP 429 if this client has exceeded ``limit`` hits in the window."""
    if not settings.rate_limit_enabled or limit <= 0:
        return

    window = settings.rate_limit_window_seconds
    now = time.time()
    key = (bucket, _client_ip(request))

    with _lock:
        window_start, count = _hits.get(key, (now, 0))
        if now - window_start >= window:
            window_start, count = now, 0
        count += 1
        _hits[key] = (window_start, count)
        retry_after = int(window - (now - window_start)) + 1

    if count > limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many requests. Please slow down and try again shortly.",
            headers={"Retry-After": str(retry_after)},
        )
