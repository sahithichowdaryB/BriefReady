"""Daily caps on analyses, per session (signed-in user) and per network address, so a runaway script
cannot run up the bill. Demo sessions are free to create, which is why the address is capped too.

Counts live in memory, per process, and reset at midnight UTC (or when the server restarts).
That is enough to bound the cost of one visitor; it is not a billing system. If the backend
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

    def claim(self, key: str, limit: int, now: datetime | None = None) -> Claim:
        """Use one of this key's analyses for today, if it has any left. A limit of 0 means no cap."""
        return self.claim_all([(key, limit)], now)[0]

    def claim_all(self, wanted: list[tuple[str, int]], now: datetime | None = None) -> list[Claim]:
        """One analysis against several caps at once (the session and the network it comes from).

        Nothing is counted unless every cap still has room, so a refusal never uses anything up.
        """
        now = now or datetime.now(UTC)
        if now.date() != self._day:  # a new day: everyone starts again, and old counts are dropped
            self._day, self._counts = now.date(), {}

        midnight = datetime.combine(now.date() + timedelta(days=1), datetime.min.time(), tzinfo=UTC)
        retry_after = max(1, int((midnight - now).total_seconds()))

        claims = []
        for key, limit in wanted:
            used = self._counts.get(key, 0)
            claims.append(Claim(limit <= 0 or used < limit, used, max(limit, 0), retry_after))
        if all(c.allowed for c in claims):
            for key, limit in wanted:
                if limit > 0:
                    self._counts[key] = self._counts.get(key, 0) + 1
        return claims


limiter = DailyLimiter()
