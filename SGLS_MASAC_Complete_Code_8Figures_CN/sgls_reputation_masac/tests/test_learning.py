import unittest
import numpy as np
import torch
from sgls.config import Config
from sgls.environment import Market
from sgls.learner import MASAC

class LearningTests(unittest.TestCase):
    def setUp(self):
        torch.set_num_threads(1);self.c=Config(hidden=16,batch_size=16)
        self.p=MASAC(self.c,19);e=Market(self.c,19);obs=e.observe()
        rng=np.random.default_rng(19)
        for _ in range(24):
            a=rng.uniform(-1,1,e.adim);ns,r,d,_=e.step(a);self.p.replay.add(obs,a,r,ns,d);obs=ns

    def test_update_levels_are_isolated_and_nonzero(self):
        p=self.p
        p.update(True) # establish Adam momentum first
        before=[x.detach().clone() for x in p.actor.parameters()]
        qbefore=[x.detach().clone() for x in p.q1.parameters()]
        loss=p.update(False)
        self.assertTrue(np.isfinite(loss).all())
        self.assertTrue(any(not torch.equal(x[1:],old[1:]) for x,old in zip(p.actor.parameters(),before)))
        for x,old in zip(p.actor.parameters(),before):self.assertTrue(torch.equal(x[0],old[0]))
        for x,old in zip(p.q1.parameters(),qbefore):self.assertTrue(torch.equal(x[0],old[0]))
        before=[x.detach().clone() for x in p.actor.parameters()]
        p.update(True)
        for x,old in zip(p.actor.parameters(),before):self.assertTrue(torch.equal(x[1:],old[1:]))

    def test_follower_conditions_on_new_quote(self):
        s=torch.tensor(self.p.replay.s[:2])
        a,_=self.p.joint(s,True,torch.full((2,3),-.8))
        b,_=self.p.joint(s,True,torch.full((2,3),.8))
        self.assertFalse(torch.allclose(a[:,3:],b[:,3:]))

if __name__=='__main__':unittest.main()
