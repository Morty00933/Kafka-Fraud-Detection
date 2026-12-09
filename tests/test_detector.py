import unittest

from services.detector.model_iforest import IFConfig, IsolationForestDetector


class DetectorTests(unittest.TestCase):
    def test_scale_and_threshold_belong_to_fitted_model(self):
        detector = IsolationForestDetector(IFConfig(n_estimators=5, score_threshold=-0.7))
        score, _ = detector.score({"amount": 1})
        self.assertFalse(detector.is_anomalous(score))
        for i in range(999):
            detector.score({"amount": i % 100})
        before = detector.score({"amount": 50})
        detector.score({"amount": 1000000})
        self.assertEqual(before, detector.score({"amount": 50}))
        self.assertIn("threshold=-0.700", before[1])

    def test_invalid_amount_does_not_enter_history(self):
        detector = IsolationForestDetector()
        with self.assertRaises(ValueError):
            detector.score({"amount": float("nan")})
        self.assertEqual(detector._seen, 0)
