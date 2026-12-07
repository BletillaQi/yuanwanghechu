import copy
import json
from importlib.resources import files
import unittest
import numpy as np
from topic2_game import evaluate_scene
from topic2_game.asset_policy import DEFAULTS, dispatch, validate_assets
from topic2_game.evaluation import InputError


def fixture(scene_id="offshore"):
    return dict(schema="asset-policy-v1",id=scene_id,period="测试代表日",provenance="测试构造，非现场数据",
        stepHours=12,annualCycles=365,horizonYears={"近期":1,"中期":5,"远期":10},priceShape=[-.5,.5],
        grid=dict(owner=1,importLimitMw=5,contingencyImportLimitMw=3,
                  priceYuanPerMwh=[400,600],retailYuanPerMwh=700,emissionTonPerMwh=.6,criticalLoadFraction=.5),
        fundingActor=None,baselinePolicy={},
        assets=[dict(name="风电",owner=0,kind="renewable",capacityMw=0,expansionMw=1,capitalYuanPerMw=3000000,
                    fixedOpexYuanPerMwYear=10000,variableYuanPerMwh=10,bilateralYuanPerMwh=450,
                    emissionTonPerMwh=0,availability=[.5,.5],durationHours=0,efficiency=1,fuelHours=0)],
        loads=[dict(owner=2,mw=[2,3],valueYuanPerMwh=2000,flexibleFraction=.2,responseCostYuanPerMwh=900)])


def scheme(**values):
    return dict(model="asset-policy",name="政策测试",source="测试",tools=[],values={**DEFAULTS,**values})


class AssetPolicyTests(unittest.TestCase):
    def test_downloadable_examples_run_with_default_and_companion_policies(self):
        examples = json.loads(files('topic2_game').joinpath('asset_examples.json').read_text(encoding='utf-8'))
        self.assertEqual(set(examples), {'offshore', 'island', 'distribution', 'weather', 'vpp', 'carbon'})
        for scene_id, example in examples.items():
            with self.subTest(scene=scene_id):
                scene = example['scene']
                validate_assets(scene_id, scene)
                self.assertIn('合成样例', scene['provenance'])
                self.assertEqual(len(scene['priceShape']), 24)
                self.assertNotIn('outcomes', scene)
                for values in (DEFAULTS, example['policy']):
                    result = evaluate_scene(scene_id, scene, scheme(**values))
                    for side in ('before', 'after'):
                        selected = result[side]['selected']
                        operation = selected['operation']
                        self.assertTrue(np.isfinite(selected['payoffsYuan']).all())
                        delivered = np.array(operation['importMw']) + sum(
                            np.array(a['outputMw']) - np.array(a['chargeMw']) for a in operation['assets'])
                        np.testing.assert_allclose(delivered, operation['loadMw'], atol=1e-7)
                        self.assertAlmostEqual(sum(selected['payoffsYuan']) - selected['externalTransferYuan'],
                                               sum(selected['basePayoffsYuan']), places=4)

    def test_six_scenes_compute_payoffs_from_raw_inputs_and_subsidy_changes_investment(self):
        for scene_id in ["offshore","island","distribution","weather","carbon","vpp"]:
            s=fixture(scene_id)
            result=evaluate_scene(scene_id,s,scheme(subsidyRatio=50))
            self.assertEqual(result["before"]["selected"]["choices"][0],0)
            self.assertEqual(result["after"]["selected"]["choices"][0],1)
            self.assertAlmostEqual(result["after"]["summary"]["externalTransferYuan"],1500000)
            for side in ("before","after"):
                for row in result[side]["candidates"]:
                    self.assertAlmostEqual(sum(row["payoffsYuan"])-row["externalTransferYuan"],sum(row["basePayoffsYuan"]),places=4)
                    op=row["operation"]
                    delivered=np.array(op["importMw"])+sum(np.array(a["outputMw"])-np.array(a["chargeMw"]) for a in op["assets"])
                    np.testing.assert_allclose(delivered,op["loadMw"],atol=1e-7)
            self.assertNotIn("outcomes",result["after"]["scene"])
            self.assertEqual(s,fixture(scene_id))

    def test_five_category_fields_reach_costs_prices_and_constraints(self):
        s=fixture()
        base=dispatch(s,DEFAULTS,(1,0,1),1,3)[0]
        # Price/cost fields affect real settlements, not merely input snapshots.
        for change in [dict(peakValleySpread=1),dict(spotPriceCap=.1),dict(carbonPrice=100),
                       dict(subsidyRatio=50),dict(compensation=1),dict(tradingMode="集中竞价"),
                       dict(pricingMechanism="现货联动")]:
            with self.subTest(change=change):
                row,_=dispatch(s,{**DEFAULTS,**change},(1,0,1),1,3)
                self.assertIsNotNone(row)
                self.assertNotEqual(row["payoffsYuan"],base["payoffsYuan"])
        for change in [dict(capacityTarget=2),dict(storageRatio=20),dict(greenQuota=100),
                       dict(supplyDuration=4)]:
            with self.subTest(change=change):
                row,reason=dispatch(s,{**DEFAULTS,**change},(1,0,0),1,3)
                self.assertIsNone(row); self.assertTrue(reason)
        s["grid"]["importLimitMw"]=3
        self.assertIsNone(dispatch(s,{**DEFAULTS,"reserveMargin":10},(1,0,0),1,3)[0])
        s["grid"]["contingencyImportLimitMw"]=2
        self.assertIsNone(dispatch(s,{**DEFAULTS,"securityCheck":"N-1 校核"},(1,0,0),1,3)[0])
        s=fixture();s["assets"][0]["capacityMw"]=10;s["assets"][0]["expansionMw"]=0
        self.assertIsNone(dispatch(s,{**DEFAULTS,"consumptionTarget":100},(0,0,0),1,3)[0])
        self.assertIsNotNone(dispatch(s,{**DEFAULTS,"consumptionTarget":100,"assessmentMode":"配额履约考核"},(0,0,0),1,3)[0])
        result=evaluate_scene("offshore",fixture(),scheme(planningHorizon="中期"))
        self.assertEqual(result["before"]["evaluationYears"],5)
        self.assertEqual(result["after"]["evaluationYears"],5)

    def test_storage_cycle_and_no_simultaneous_charge_discharge(self):
        s=fixture()
        a=copy.deepcopy(s["assets"][0]);a.update(name="储能",kind="storage",owner=1,capacityMw=1,expansionMw=0,durationHours=4,efficiency=.9,availability=[1,1])
        s["assets"].append(a)
        row,_=dispatch(s,DEFAULTS,(1,0,0),1,3)
        storage=row["operation"]["assets"][1]
        self.assertTrue(all(c*d==0 for c,d in zip(storage["chargeMw"],storage["outputMw"])))
        self.assertAlmostEqual(sum(storage["chargeMw"])*.9,sum(storage["outputMw"])/.9,places=6)
        self.assertGreaterEqual(min(storage["energyMwh"]),0)

    def test_invalid_inputs_and_unachievable_policy_are_explicit(self):
        s=fixture();s["assets"][0]["capitalYuanPerMw"]=None
        with self.assertRaises(InputError): validate_assets("offshore",s)
        s=fixture();s["annualCycles"]=1
        with self.assertRaises(InputError): validate_assets("offshore",s)
        with self.assertRaisesRegex(InputError,"新增装机目标"):
            evaluate_scene("offshore",fixture(),scheme(capacityTarget=200))
        s=fixture();s["outcomes"]=[]
        with self.assertRaises(InputError): validate_assets("offshore",s)
