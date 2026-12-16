import unittest

from services.detector.monitor_feed import MonitorFeed


class MonitorTests(unittest.TestCase):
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
