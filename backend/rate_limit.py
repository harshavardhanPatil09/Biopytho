import ipaddress
import logging
import time
from collections import defaultdict, deque
from threading import Lock
from typing import Optional
from fastapi import HTTPException, Request, status
from config import settings

logger = logging.getLogger("biophyto")


class SlidingWindowRateLimiter:
    """Process-local in-memory sliding-window rate limiter keyed by route and client IP."""

    def __init__(self, window_seconds: int = 60):
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, max_requests: int) -> None:
        if max_requests <= 0:
            return
        now = time.monotonic()
        cutoff = now - self.window_seconds

        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= max_requests:
                retry_after = max(1, int(bucket[0] + self.window_seconds - now))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many authentication attempts. Please wait and try again.",
                    headers={"Retry-After": str(retry_after)},
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


class OptionalRedisRateLimiter:
    """
    Uses Redis sorted sets when REDIS_URL is configured and `redis` is installed;
    otherwise falls back to process-local SlidingWindowRateLimiter.
    """

    def __init__(self, fallback: SlidingWindowRateLimiter):
        self.fallback = fallback
        self._redis_client = None
        self._redis_checked = False

    def _get_redis(self):
        if not settings.REDIS_URL:
            return None
        if not self._redis_checked:
            self._redis_checked = True
            try:
                import redis  # type: ignore

                self._redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)
                self._redis_client.ping()
                logger.info("Connected to Redis rate-limiter backend.")
            except Exception as exc:
                logger.warning("REDIS_URL configured but unavailable (%s); falling back to in-memory limiter.", exc)
                self._redis_client = None
        return self._redis_client

    def check(self, key: str, max_requests: int) -> None:
        if max_requests <= 0:
            return
        client = self._get_redis()
        if client is None:
            self.fallback.check(key, max_requests)
            return

        now = time.time()
        cutoff = now - self.fallback.window_seconds
        pipe = client.pipeline()
        pipe.zremrangebyscore(key, 0, cutoff)
        pipe.zcard(key)
        _, current_count = pipe.execute()

        if current_count >= max_requests:
            oldest = client.zrange(key, 0, 0, withscores=True)
            retry_after = max(1, int((oldest[0][1] + self.fallback.window_seconds) - now)) if oldest else self.fallback.window_seconds
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many authentication attempts. Please wait and try again.",
                headers={"Retry-After": str(retry_after)},
            )

        member = f"{now}:{time.monotonic_ns()}"
        pipe = client.pipeline()
        pipe.zadd(key, {member: now})
        pipe.expire(key, self.fallback.window_seconds + 5)
        pipe.execute()

    def reset(self) -> None:
        self.fallback.reset()
        self._redis_client = None
        self._redis_checked = False


_in_memory_limiter = SlidingWindowRateLimiter(window_seconds=60)
auth_rate_limiter = OptionalRedisRateLimiter(_in_memory_limiter)


def _ip_matches_trusted(ip_str: str, trusted_entries: list[str]) -> bool:
    if not ip_str or not trusted_entries:
        return False
    if "*" in trusted_entries:
        return True
    try:
        ip_obj = ipaddress.ip_address(ip_str)
    except ValueError:
        return False

    for entry in trusted_entries:
        try:
            if "/" in entry:
                if ip_obj in ipaddress.ip_network(entry, strict=False):
                    return True
            else:
                if ip_obj == ipaddress.ip_address(entry):
                    return True
        except ValueError:
            continue
    return False


def get_client_ip(request: Request, trusted_proxies: Optional[list[str]] = None) -> str:
    """
    Resolve client IP safely:
    - Uses direct peer IP (request.client.host) by default.
    - Only inspects X-Forwarded-For when the direct peer IP is in TRUSTED_PROXIES,
      walking right-to-left to strip trusted proxy hops and prevent client IP spoofing.
    """
    peer_ip = request.client.host if request.client and request.client.host else "unknown"
    proxies = settings.trusted_proxies_list if trusted_proxies is None else trusted_proxies

    if not proxies or not _ip_matches_trusted(peer_ip, proxies):
        return peer_ip

    forwarded_for = request.headers.get("x-forwarded-for")
    if not forwarded_for:
        return peer_ip

    hops = [h.strip() for h in forwarded_for.split(",") if h.strip()]
    for hop in reversed(hops):
        if not _ip_matches_trusted(hop, proxies):
            return hop
    return hops[0] if hops else peer_ip


async def enforce_auth_rate_limit(request: Request) -> None:
    ip = get_client_ip(request)
    route_key = f"auth:{request.url.path}:{ip}"
    auth_rate_limiter.check(route_key, settings.AUTH_RATE_LIMIT_PER_MINUTE)
