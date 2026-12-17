import unittest
from datetime import datetime, timedelta, timezone

from services.detector.monitor_feed import MonitorFeed


class MonitorTests(unittest.TestCase):
    def test_labels_and_clock_skew(self):
        feed = MonitorFeed()
        ts = datetime(2026, 12, 1, tzinfo=timezone.utc)
        tx = {"ts": ts, "injected": False}
        feed.record(tx, -.7, -.5, now=ts + timedelta(milliseconds=123))
        first = feed.snapshot()[0]
        self.assertEqual(first["latency_ms"], 123)
        self.assertIs(first["injected"], False)
        for item in [tx, {"ts": ts.replace(tzinfo=None)}, {"ts": ts, "_invalid_ts": True}]:
            feed.record(item, -.7, -.5, now=ts - timedelta(milliseconds=1))
            self.assertNotIn("latency_ms", feed.snapshot()[-1])

    def test_limit_redaction_and_warmup(self):
        feed = MonitorFeed()
        self.assertEqual(feed.snapshot(), [])
        tx = {"user_id": 1, "tx_id": "tx_1", "amount": 16.4, "location": "GB"}
        feed.record(tx, -1, None)
        self.assertEqual(feed.snapshot()[0], {
            "id": 1, "amount": 16.4, "location": "GB", "score": None, "threshold": None,
        })
        for _ in range(120):
            feed.record(tx, -0.5, -0.55)
        self.assertEqual(len(feed.snapshot()), 120)
        self.assertEqual(feed.snapshot()[0]["id"], 2)
        self.assertEqual(feed.snapshot()[-1]["threshold"], -0.55)
        self.assertEqual(feed.snapshot()[-1]["score"], -0.5)
