"""A daily cap on analyses per user, so a runaway script or a leaked login cannot run up the bill.

Counts live in memory, per process, and reset at midnight UTC (or when the server restarts).
That is enough to bound the cost of one account; it is not a billing system. If the backend
is ever run as several processes, each keeps its own count, so the real limit is the cap
times the number of processes.
"""

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta


@dataclass(frozen=True)
class Claim:
    allowed: bool
    used: int
    limit: int
    retry_after: int  # seconds until the count resets


class DailyLimiter:
    def __init__(self) -> None:
        self._day: date | None = None
        self._counts: dict[str, int] = {}

    def claim(self, user_id: str, limit: int, now: datetime | None = None) -> Claim:
        """Use one of the user's analyses for today, if they have any left. A limit of 0 means no cap."""
        now = now or datetime.now(UTC)
        if now.date() != self._day:  # a new day: everyone starts again, and old counts are dropped
            self._day, self._counts = now.date(), {}

        midnight = datetime.combine(now.date() + timedelta(days=1), datetime.min.time(), tzinfo=UTC)
        retry_after = max(1, int((midnight - now).total_seconds()))

        if limit <= 0:
            return Claim(True, 0, 0, retry_after)
        used = self._counts.get(user_id, 0)
        if used >= limit:
            return Claim(False, used, limit, retry_after)
        self._counts[user_id] = used + 1
        return Claim(True, used + 1, limit, retry_after)


limiter = DailyLimiter()
