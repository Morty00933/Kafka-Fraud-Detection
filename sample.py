"""Reproducible stream for the public UI. No external systems or customer data."""
import json
import random
from datetime import datetime, timedelta

from services.detector.model_iforest import IsolationForestDetector
from services.detector.monitor_feed import MonitorFeed
from services.producer.generator import gen_tx


def run():
    random.seed(42)
    delays = random.Random(2026)
    model = IsolationForestDetector()
    feed = MonitorFeed()
    for i in range(1, 1121):
        tx = gen_tx(i)
        score, _ = model.score(tx)
        tx["ts"] = datetime.fromisoformat(tx["ts"].replace("Z", "+00:00"))
        now = tx["ts"] + timedelta(milliseconds=delays.randint(20, 90) + (220 if i % 16 == 0 else 0))
        feed.record(tx, score, model.active_threshold, now=now)
    return feed.snapshot()


if __name__ == "__main__":
    print(json.dumps(run(), allow_nan=False, separators=(",", ":")))
