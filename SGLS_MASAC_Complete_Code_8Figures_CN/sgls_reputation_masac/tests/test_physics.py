"""Run with: python -m unittest discover -s tests -v"""
import unittest
import numpy as np
from sgls.config import Config
from sgls.environment import Market

class PhysicsTests(unittest.TestCase):
    def test_balance_bounds_settlement_and_terminal(self):
        for scale in [.5,1.5]:
            c=Config(renewable_scale=scale,failure_scale=2)
            e=Market(c,13);rng=np.random.default_rng(4)
            for t in range(24):
                E=e.E.copy();a=rng.uniform(-1,1,e.adim)
                _,_,done,x=e.step(a)
                ch=np.array([x[f'charge_{j}'] for j in range(e.m)])
                dis=np.array([x[f'discharge_{j}'] for j in range(e.m)])
                np.testing.assert_allclose(e.E,E+e.eta*ch-dis/e.eta,atol=1e-7)
                self.assertTrue(np.all(ch*dis<1e-8)); self.assertLess(x['balance_residual'],1e-6)
                self.assertLessEqual(ch.sum(),x['charge_cap']+1e-5)
                self.assertLessEqual(x['line_loading'],1.00001)
                self.assertGreaterEqual(x['voltage_min'],.94999)
                self.assertLessEqual(x['voltage_max'],1.05001)
                np.testing.assert_allclose(x['social_welfare'],x['agent_returns'].sum(),atol=1e-7)
                # Derive non-transfer welfare independently from user utility + customer bill.
                gross=x['user_utility']+x['pa']*x['demand']
                self.assertAlmostEqual(x['social_welfare'],gross-x['external_cost'],places=7)
            self.assertTrue(done);self.assertLess(x['terminal_deficit'],1e-5)

    def test_seed_reproducibility(self):
        a=Market(Config(),11);b=Market(Config(),11);rng=np.random.default_rng(9)
        for _ in range(24):
            z=rng.uniform(-1,1,a.adim);sa,ra,_,ia=a.step(z);sb,rb,_,ib=b.step(z)
            np.testing.assert_array_equal(sa,sb);np.testing.assert_array_equal(ra,rb)

    def test_reputation_changes_contract_not_physical_capacity(self):
        e=Market(Config(),1);physical=e.emax.copy();e.ok[:]=0;e.bad[:]=100
        rho,u,chi=e.reputation();self.assertTrue(np.all(chi==0))
        np.testing.assert_array_equal(e.emax,physical)
        self.assertTrue(np.all(e.limits()[1]==0))

    def test_end_of_horizon_recovery(self):
        e=Market(Config(),5)
        for _ in range(24):
            z=np.ones(e.adim);z[2]=-1 # try to block charging while fully discharging
            _,_,_,x=e.step(z)
        self.assertLess(x['terminal_deficit'],1e-5)

if __name__=='__main__':unittest.main()
