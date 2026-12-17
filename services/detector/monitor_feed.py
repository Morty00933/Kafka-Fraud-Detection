"""Rolling, identifier-free view of the local demonstration stream."""
from collections import deque
from datetime import datetime, timezone


class MonitorFeed:
    def __init__(self):
        self._events = deque(maxlen=120)
        self._count = 0

    def record(self, tx, score, threshold, *, now=None):
        self._count += 1
        event = {
            "id": self._count,
            "amount": float(tx.get("amount", 0)),
            "location": str(tx.get("location", "XX"))[:2],
            "score": score if threshold is not None else None,
            "threshold": threshold,
        }
        if isinstance(tx.get("injected"), bool):
            event["injected"] = tx["injected"]
        created = tx.get("ts")
        if isinstance(created, datetime) and created.utcoffset() is not None:
            elapsed = ((now or datetime.now(timezone.utc)) - created).total_seconds()
            if elapsed >= 0 and not tx.get("_invalid_ts"):
                event["latency_ms"] = round(elapsed * 1000)
        self._events.append(event)

    def snapshot(self):
        return list(self._events)
