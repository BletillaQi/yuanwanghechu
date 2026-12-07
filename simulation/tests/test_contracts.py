import unittest
from topic2_game import evaluate_scheme
from topic2_game.contracts import RESPONSE, SHARING, ADMISSION
from topic2_game.evaluation import InputError


class WorkspaceSchemeTests(unittest.TestCase):
    def scheme(self, tools, **values):
        return {"name": "验收方案", "source": "手动配置", "tools": tools, "values": values}

    def test_disabled_tools_have_no_effect(self):
        result = evaluate_scheme({}, self.scheme([], compensation=4, minStorageReputation=1))
        self.assertEqual(result["after"]["intervals"], result["before"]["intervals"])
        self.assertEqual(result["responseHours"], [])

    def test_metered_settlement_and_recommended_replay(self):
        scheme = self.scheme([RESPONSE, SHARING], compensation=1, resourceSharePercent=50,
                             responseStartHour=17, responseEndHour=21)
        result = evaluate_scheme({}, scheme)
        before, after = result["before"], result["after"]
        self.assertEqual(before["sceneHash"], after["sceneHash"])
        self.assertEqual(after["intervals"][:17], before["intervals"][:17])
        self.assertGreater(after["summary"]["qualifiedResponseKwh"], 0)
        for base, row in zip(before["intervals"], after["intervals"]):
            reduction = sum(max(b - a, 0) for b, a in zip(base["userDemandKwh"], row["userDemandKwh"]))
            expected = reduction if row["hour"] in range(17, 21) else 0
            self.assertAlmostEqual(expected, row["gridCompensationYuan"])
            self.assertAlmostEqual(expected * 0.5, row["resourceCompensationYuan"])
            welfare = row["userUtilityYuan"] + row["operatorProfitYuan"] + row["storageProfitYuan"] - expected
            self.assertAlmostEqual(welfare, row["socialWelfareYuan"])
        replay = evaluate_scheme({}, {**scheme, "source": "目标优化推荐"})
        self.assertEqual(after, replay["after"])
        short = evaluate_scheme({}, {**scheme, "values": {**scheme["values"], "responseEndHour": 18}})
        self.assertEqual(short["responseHours"], [17])
        self.assertLess(short["after"]["summary"]["gridCompensationYuan"], after["summary"]["gridCompensationYuan"])

    def test_admission_and_contract_validation(self):
        result = evaluate_scheme({}, self.scheme([ADMISSION], minStorageReputation=0.9))
        self.assertLess(result["after"]["summary"]["deliveredKwh"], result["before"]["summary"]["deliveredKwh"])
        for invalid in (self.scheme([SHARING]), self.scheme(["未知工具"]), self.scheme([RESPONSE], compensation=1),
                        self.scheme([RESPONSE], compensation=1, responseStartHour=21, responseEndHour=17)):
            with self.subTest(invalid=invalid), self.assertRaises(InputError):
                evaluate_scheme({}, invalid)
