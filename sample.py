"""Reproducible stream for the public UI. No external systems or customer data."""
import json
import random

from services.detector.model_iforest import IsolationForestDetector
from services.detector.monitor_feed import MonitorFeed
from services.producer.generator import gen_tx


def run():
    random.seed(42)
    model = IsolationForestDetector()
    feed = MonitorFeed()
    for i in range(1, 1121):
        tx = gen_tx(i)
        score, _ = model.score(tx)
        feed.record(tx, score, model.active_threshold)
    return feed.snapshot()


if __name__ == "__main__":
    print(json.dumps(run(), allow_nan=False, separators=(",", ":")))
