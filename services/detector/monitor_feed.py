"""Rolling, identifier-free view of the local demonstration stream."""
from collections import deque


class MonitorFeed:
    def __init__(self):
        self._events = deque(maxlen=120)
        self._count = 0

    def record(self, tx, score, threshold):
        self._count += 1
        self._events.append({
            "id": self._count,
            "amount": float(tx.get("amount", 0)),
            "location": str(tx.get("location", "XX"))[:2],
            "score": score if threshold is not None else None,
            "threshold": threshold,
        })

    def snapshot(self):
        return list(self._events)
