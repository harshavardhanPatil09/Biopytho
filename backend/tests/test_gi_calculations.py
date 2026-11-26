import unittest
import sqlite3
import os
import sys

backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from services.phytotoxicity import (
    calculate_gi,
    calculate_gi_from_trials,
    calculate_r_squared_from_trials,
    predict_future_gi,
    predict_optimal_treatment,
    is_control_ratio,
)


class DummyTrial:
    """Helper class to mock TrialData ORM objects."""
    def __init__(self, treatment_ratio, germ_count, root_length, day_number=1, shoot_height=0.0, replicate=1):
        self.treatment_ratio = treatment_ratio
        self.germ_count = germ_count
        self.root_length = root_length
        self.day_number = day_number
        self.shoot_height = shoot_height
        self.replicate = replicate


class TestGICalculations(unittest.TestCase):

    def test_control_identification(self):
        """Verify is_control_ratio recognizes numeric zero, string control, etc."""
        self.assertTrue(is_control_ratio(0))
        self.assertTrue(is_control_ratio(0.0))
        self.assertTrue(is_control_ratio("0"))
        self.assertTrue(is_control_ratio("0.0"))
        self.assertTrue(is_control_ratio("control"))
        self.assertTrue(is_control_ratio("Control"))
        self.assertTrue(is_control_ratio("CONTROL"))
        self.assertTrue(is_control_ratio("0%"))
        self.assertTrue(is_control_ratio("ctrl"))

        self.assertFalse(is_control_ratio("25"))
        self.assertFalse(is_control_ratio(25))
        self.assertFalse(is_control_ratio("50%"))
        self.assertFalse(is_control_ratio("100% Compost"))
        self.assertFalse(is_control_ratio(None))
        self.assertFalse(is_control_ratio(""))

    def test_case_1_numeric_zero_control(self):
        """Case 1: Numeric zero control (0 / 0.0)."""
        trials = [
            DummyTrial(treatment_ratio=0, germ_count=100, root_length=10.0),
            DummyTrial(treatment_ratio="50%", germ_count=90, root_length=9.0),
        ]
        res = calculate_gi_from_trials(trials)
        self.assertEqual(res["rsg_pct"], 90.0)
        self.assertEqual(res["rrg_pct"], 90.0)
        self.assertEqual(res["gi_index"], 81.0)
        self.assertEqual(res["inhibition_pct"], 19.0)
        self.assertEqual(res["verdict"], "SAFE")

    def test_case_2_string_control(self):
        """Case 2: String 'control' control."""
        trials = [
            DummyTrial(treatment_ratio="Control", germ_count=100, root_length=10.0),
            DummyTrial(treatment_ratio="Test", germ_count=50, root_length=5.0),
        ]
        res = calculate_gi_from_trials(trials)
        self.assertEqual(res["gi_index"], 25.0)
        self.assertEqual(res["inhibition_pct"], 75.0)
        self.assertEqual(res["verdict"], "TOXIC")

    def test_case_3_multiple_records_per_treatment(self):
        """Case 3: Multiple replicates per treatment ratio; averages preserved."""
        trials = [
            DummyTrial(treatment_ratio="0", germ_count=98, root_length=11.5, replicate=1),
            DummyTrial(treatment_ratio="0", germ_count=102, root_length=12.5, replicate=2),
            DummyTrial(treatment_ratio="50", germ_count=78, root_length=8.5, replicate=1),
            DummyTrial(treatment_ratio="50", germ_count=82, root_length=9.5, replicate=2),
        ]
        res = calculate_gi_from_trials(trials)
        self.assertEqual(res["gi_index"], 60.0)
        self.assertEqual(res["inhibition_pct"], 40.0)
        self.assertEqual(res["verdict"], "MARGINAL")

    def test_case_4_missing_control(self):
        """Case 4: Missing control group returns MISSING_CONTROL."""
        trials = [
            DummyTrial(treatment_ratio="25", germ_count=80, root_length=8.0),
            DummyTrial(treatment_ratio="50", germ_count=70, root_length=6.0),
        ]
        res = calculate_gi_from_trials(trials)
        self.assertEqual(res["verdict"], "MISSING_CONTROL")
        self.assertEqual(res["gi_index"], 0.0)
        self.assertEqual(res["inhibition_pct"], 100.0)

    def test_case_5_zero_control_germination(self):
        """Case 5: Zero control germination handled safely (INVALID, no ZeroDivisionError)."""
        trials = [
            DummyTrial(treatment_ratio="0", germ_count=0, root_length=5.0),
            DummyTrial(treatment_ratio="50", germ_count=20, root_length=4.0),
        ]
        res = calculate_gi_from_trials(trials)
        self.assertEqual(res["verdict"], "INVALID")
        self.assertEqual(res["gi_index"], 0.0)
        self.assertEqual(res["inhibition_pct"], 100.0)

    def test_case_6_zero_control_root_length(self):
        """Case 6: Zero control root length handled safely (INVALID, no ZeroDivisionError)."""
        trials = [
            DummyTrial(treatment_ratio="control", germ_count=20, root_length=0.0),
            DummyTrial(treatment_ratio="50", germ_count=18, root_length=4.0),
        ]
        res = calculate_gi_from_trials(trials)
        self.assertEqual(res["verdict"], "INVALID")
        self.assertEqual(res["gi_index"], 0.0)
        self.assertEqual(res["inhibition_pct"], 100.0)

    def test_case_7_null_measurements(self):
        """Case 7: Null measurements handled safely."""
        trials = [
            DummyTrial(treatment_ratio="0", germ_count=None, root_length=5.0),
            DummyTrial(treatment_ratio="50", germ_count=20, root_length=4.0),
        ]
        res = calculate_gi_from_trials(trials)
        self.assertEqual(res["verdict"], "INVALID")
        self.assertEqual(res["gi_index"], 0.0)

    def test_case_8_multiple_treatment_ratios_per_treatment_gi(self):
        """
        Case 8: Multiple treatment ratios on the same day.
        25%: (18/20)*(9/10)*100 = 81.0
        50%: (16/20)*(8/10)*100 = 64.0
        75%: (14/20)*(7/10)*100 = 49.0
        Mean GI across treatments = (81.0 + 64.0 + 49.0) / 3 = 64.67
        """
        trials = [
            DummyTrial(treatment_ratio="0", germ_count=20, root_length=10.0),
            DummyTrial(treatment_ratio="25", germ_count=18, root_length=9.0),
            DummyTrial(treatment_ratio="50", germ_count=16, root_length=8.0),
            DummyTrial(treatment_ratio="75", germ_count=14, root_length=7.0),
        ]
        res = calculate_gi_from_trials(trials)
        self.assertEqual(res["gi_index"], 64.67)
        self.assertEqual(res["inhibition_pct"], 35.33)
        self.assertEqual(res["verdict"], "MARGINAL")
        self.assertEqual(len(res["treatment_breakdown"]), 3)

    def test_day_matched_control_isolation(self):
        """Ensure Day 1 treatment is NOT paired with Day 5 control."""
        trials = [
            DummyTrial(treatment_ratio="control", germ_count=10, root_length=2.0, day_number=1),
            DummyTrial(treatment_ratio="50%", germ_count=9, root_length=1.8, day_number=1),
            DummyTrial(treatment_ratio="control", germ_count=20, root_length=10.0, day_number=5),
            DummyTrial(treatment_ratio="50%", germ_count=18, root_length=9.0, day_number=5),
        ]
        res = calculate_gi_from_trials(trials)
        # Day 1 GI = 81.0, Day 5 GI = 81.0 -> Mean = 81.0
        self.assertEqual(res["gi_index"], 81.0)
        self.assertEqual(len(res["day_breakdown"]), 2)

    def test_batch_3_from_database(self):
        """Verify Batch 3 calculation directly from database records without modifying DB."""
        db_path = os.path.join(backend_dir, "biophyto.db")
        if not os.path.exists(db_path):
            self.skipTest("biophyto.db not present")
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, batch_id, treatment_ratio, day_number, germ_count, root_length, shoot_height "
            "FROM trial_data WHERE batch_id = 3"
        )
        cols = ["id", "batch_id", "treatment_ratio", "day_number", "germ_count", "root_length", "shoot_height"]
        trials = [dict(zip(cols, row)) for row in cursor.fetchall()]
        conn.close()

        self.assertEqual(len(trials), 8)
        res = calculate_gi_from_trials(trials)
        self.assertEqual(res["verdict"], "MARGINAL")
        self.assertGreater(res["gi_index"], 50.0)
        self.assertLess(res["gi_index"], 80.0)
        self.assertAlmostEqual(res["gi_index"] + res["inhibition_pct"], 100.0, places=1)

    def test_r_squared_requires_three_distinct_levels(self):
        """Two levels should return None instead of fabricating R² = 1.0."""
        two_level_trials = [
            DummyTrial(treatment_ratio="0", germ_count=20, root_length=6.3),
            DummyTrial(treatment_ratio="0", germ_count=20, root_length=6.5),
            DummyTrial(treatment_ratio="50", germ_count=16, root_length=5.4),
            DummyTrial(treatment_ratio="50", germ_count=18, root_length=5.8),
        ]
        self.assertIsNone(calculate_r_squared_from_trials(two_level_trials))

        four_level_trials = [
            DummyTrial(treatment_ratio="0", germ_count=20, root_length=10.0),
            DummyTrial(treatment_ratio="25", germ_count=18, root_length=8.0),
            DummyTrial(treatment_ratio="50", germ_count=16, root_length=6.0),
            DummyTrial(treatment_ratio="75", germ_count=14, root_length=4.0),
        ]
        r_sq = calculate_r_squared_from_trials(four_level_trials)
        self.assertEqual(r_sq, 1.0)


if __name__ == "__main__":
    unittest.main()
