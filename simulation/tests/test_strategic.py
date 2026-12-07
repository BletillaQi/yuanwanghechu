import copy
import itertools
import unittest

from topic2_game.evaluation import InputError
from topic2_game.strategic import CATALOG, evaluate_strategic
from topic2_game.__main__ import handle
import json


def fixture(scene_id):
    spec = CATALOG[scene_id]
    actors = [{"name": name, "strategies": strategies} for name, strategies in spec["actors"]]
    field = spec["fields"][0]
    return {"id": scene_id, "period": "测试周期", "provenance": "自动化测试构造，非现场数据",
            "actors": actors, "outcomes": [
                {"choices": list(choices), "payoffsYuan": [-10 * c for c in choices],
                 "effects": [{"parameter": field["key"], "quantity": 100 if choices[0] else 0,
                              "payer": 1, "recipient": 0}]}
                for choices in itertools.product(*[range(len(a["strategies"])) for a in actors])]}


def scheme(scene_id, enabled=True):
    f = CATALOG[scene_id]["fields"][0]
    # All fields sharing a selected tool are required.
    values = {a["key"]: 0 for a in CATALOG[scene_id]["fields"]}
    values[f["key"]] = 0.5 / f["scale"]
    return {"name": "验收方案", "source": "手动配置", "tools": [f["tool"]] if enabled else [], "values": values}


class StrategicTests(unittest.TestCase):
    def test_all_five_scene_policy_effects_and_transfer_conservation(self):
        for scene_id in CATALOG:
            with self.subTest(scene_id=scene_id):
                scene = fixture(scene_id)
                result = evaluate_strategic(scene_id, scene, scheme(scene_id))
                before, after = result["before"], result["after"]
                self.assertEqual(before["selected"]["choices"], [0]*len(scene["actors"]))
                self.assertEqual(after["selected"]["choices"], [1]+[0]*(len(scene["actors"])-1))
                self.assertEqual(after["summary"]["equilibriumCount"], 1)
                self.assertEqual(after["summary"]["maxRegretYuan"], 0)
                self.assertEqual(after["selected"]["payoffsYuan"][:2], [40, -50])
                self.assertEqual(after["summary"]["externalTransferYuan"], 0)
                self.assertEqual(after["summary"]["welfareYuan"], -10)
                self.assertEqual(after["trajectory"]["status"], "stable")
                for row in after["candidates"]:
                    self.assertAlmostEqual(sum(row["payoffsYuan"])-row["externalTransferYuan"], sum(row["basePayoffsYuan"]))
                disabled = evaluate_strategic(scene_id, scene, scheme(scene_id, False))
                self.assertEqual(disabled["before"], disabled["after"])
                self.assertEqual(scene, fixture(scene_id))

    def test_external_transfers_and_reproducibility(self):
        scene = fixture("weather")
        for row in scene["outcomes"]:
            row["effects"][0]["payer"] = None
        result = evaluate_strategic("weather", scene, scheme("weather"))
        after = result["after"]["summary"]
        self.assertEqual(after["externalTransferYuan"], 50)
        self.assertEqual(after["totalPayoffYuan"], 40)
        self.assertEqual(after["welfareYuan"], -10)
        self.assertEqual(result, evaluate_strategic("weather", scene, scheme("weather")))
        altered = copy.deepcopy(scene)
        altered["outcomes"][0]["payoffsYuan"][0] = 1
        self.assertNotEqual(result["after"]["sceneHash"], evaluate_strategic("weather", altered, scheme("weather"))["after"]["sceneHash"])

    def test_no_equilibrium_and_multiple_equilibria_are_reported(self):
        scene = fixture("offshore")
        for row in scene["outcomes"]:
            a,b,c = row["choices"]
            row["effects"] = []
            row["payoffsYuan"] = [1 if a == b else -1, -1 if a == b else 1, -c]
        result = evaluate_strategic("offshore", scene, scheme("offshore"))["after"]
        self.assertEqual(result["summary"]["equilibriumCount"], 0)
        self.assertEqual(result["summary"]["maxRegretYuan"], 2)
        self.assertEqual(result["trajectory"]["status"], "cycle")
        for row in scene["outcomes"]:
            row["payoffsYuan"] = [0, 0, 0]
        result = evaluate_strategic("offshore", scene, scheme("offshore"))["after"]
        self.assertEqual(len(result["equilibria"]), 8)
        self.assertEqual(result["selected"]["choices"], [0,0,0])

    def test_rejects_cross_scene_missing_outcomes_and_invalid_financial_data(self):
        original = fixture("island")
        edits = [
            lambda s: s.update(id="vpp"),
            lambda s: s["outcomes"].pop(),
            lambda s: s["outcomes"][0]["payoffsYuan"].__setitem__(0, None),
            lambda s: s["outcomes"][0]["payoffsYuan"].__setitem__(0, float("nan")),
            lambda s: s["outcomes"][0]["effects"][0].update(quantity=-1),
            lambda s: s["outcomes"][0]["effects"][0].update(payer=0),
            lambda s: s["outcomes"][0]["effects"][0].update(parameter="carbonPrice"),
        ]
        for edit in edits:
            scene = copy.deepcopy(original)
            edit(scene)
            with self.subTest(edit=edit), self.assertRaises(InputError):
                evaluate_strategic("island", scene, scheme("island"))
        bad = scheme("island")
        bad["tools"] = ["需求响应补偿"]
        with self.assertRaises(InputError):
            evaluate_strategic("island", original, bad)
        status, result = handle(json.dumps({"sceneId":"island","scene":original,"validate":True}))
        self.assertEqual((status,result), (200,{"valid":True}))
