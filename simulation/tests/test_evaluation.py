import csv
import unittest
from pathlib import Path

from topic2_game import evaluate_policy
from topic2_game.evaluation import InputError


class EvaluationTests(unittest.TestCase):
    def test_paper_trace_and_settlement(self):
        root = Path(__file__).resolve().parents[2]
        fixture = root / "SGLS_MASAC_Complete_Code_8Figures_CN/sgls_reputation_masac/outputs/verification/data/trace_RA-HMASAC.csv"
        with fixture.open(encoding="utf-8") as f:
            reference = list(csv.DictReader(f))
        result = evaluate_policy({}, {"id": "paper"})
        pairs = {"contractKwh": "contract_discharge", "deliveredKwh": "discharge", "chargeKwh": "charge",
                 "gridKwh": "grid", "demandKwh": "demand", "renewableUsedKwh": "renewable_used",
                 "operatorProfitYuan": "operator_profit", "storageProfitYuan": "storage_profit",
                 "userUtilityYuan": "user_utility", "socialWelfareYuan": "social_welfare",
                 "retailPriceYuanPerKwh": "pa", "storagePurchasePriceYuanPerKwh": "ps"}
        self.assertEqual(len(result["intervals"]), 24)
        self.assertEqual(len(reference), 24)
        for row, ref in zip(result["intervals"], reference):
            for new, old in pairs.items():
                self.assertAlmostEqual(row[new], float(ref[old]), delta=1e-4, msg=f"{row['hour']} {new}")
            for j, battery in enumerate(row["storage"]):
                self.assertAlmostEqual(battery["endSoc"], float(ref[f"soc_{j}"]), delta=1e-5)
            self.assertAlmostEqual(sum(row["userDemandKwh"]), row["demandKwh"])
        s = result["summary"]
        self.assertAlmostEqual(s["socialWelfareYuan"], s["operatorProfitYuan"] + sum(s["storageProfitsYuan"]) + sum(s["userUtilitiesYuan"]))
        self.assertLess(s["maxBalanceResidualKwh"], 1e-5)
        self.assertLess(s["terminalDeficitKwh"], 1e-5)

    def test_same_scene_and_recommendation(self):
        original = evaluate_policy({"seed": 910000}, {"id": "A"})
        restriction = evaluate_policy({}, {"id": "B", "minStorageReputation": 1})
        replay = evaluate_policy(original["scene"], {**original["policy"], "id": "C"})
        self.assertEqual(original["sceneHash"], restriction["sceneHash"])
        self.assertEqual(original["intervals"], replay["intervals"])
        self.assertGreater(original["summary"]["deliveredKwh"], 80)
        self.assertAlmostEqual(restriction["summary"]["contractKwh"], 0)
        self.assertTrue(all(b["commitmentFactor"] == 0 for x in restriction["intervals"] for b in x["storage"]))

    def test_external_scene_and_fixed_quotes(self):
        scene = {"demandKwh": [[15]*5 for _ in range(24)], "renewableKwh": [20]*24,
                 "initialStorageKwh": [35, 42.5, 50], "storageHistory": [[3, 1]]*3,
                 "gridPriceYuanPerKwh": [0.62]*24}
        result = evaluate_policy(scene, {"id": "fixed", "retailPriceYuanPerKwh": 0.50, "storagePurchasePriceYuanPerKwh": 0.80})
        other = evaluate_policy(scene, {"id": "learned"})
        for row in result["intervals"]:
            self.assertEqual(row["baseDemandKwh"], 75)
            self.assertAlmostEqual(row["retailPriceYuanPerKwh"], .5, places=6)
            self.assertAlmostEqual(row["storagePurchasePriceYuanPerKwh"], .8, places=6)
        self.assertNotEqual(result["intervals"][0]["userRequestKwh"], other["intervals"][0]["userRequestKwh"])
        self.assertEqual(result["sceneHash"], other["sceneHash"])

    def test_invalid_inputs(self):
        for scene, policy in [({"seed": True}, {"id": "x"}), ({"storageHistory": [[4, 2]]}, {"id": "x"}),
                              ({"initialStorageKwh": [1]*3}, {"id": "x"}),
                              ({"renewableKwh": [True]*24}, {"id": "x"}),
                              ({}, {"id": "x", "minStorageReputation": 1.1}),
                              ({}, {"id": "x", "compensation": 3})]:
            with self.subTest(scene=scene, policy=policy), self.assertRaises(InputError):
                evaluate_policy(scene, policy)
