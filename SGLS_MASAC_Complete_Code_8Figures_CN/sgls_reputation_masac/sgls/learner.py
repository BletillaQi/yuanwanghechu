"""Independent actors and twin centralized critics, vectorized across agents.
Vectorization is computational only: every agent owns separate weights and reward.
Entropy is defined in normalized declaration coordinates z; see MODEL_NOTES.md.
"""
import copy
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

class ParallelMLP(nn.Module):
    def __init__(self,k,d,h,out):
        super().__init__()
        self.weights=nn.ParameterList(); self.biases=nn.ParameterList()
        for a,b in [(d,h),(h,h),(h,out)]:
            w=nn.Parameter(torch.randn(k,a,b)*(2/a)**0.5)
            if b==out: w.data*=0.1
            self.weights.append(w); self.biases.append(nn.Parameter(torch.zeros(k,1,b)))
    def forward(self,x):
        y=x.transpose(0,1)
        for i,(w,b) in enumerate(zip(self.weights,self.biases)):
            y=torch.bmm(y,w)+b
            if i<2:y=F.relu(y)
        return y.transpose(0,1)

class Actor(nn.Module):
    def __init__(self,k,h):
        super().__init__(); self.net=ParallelMLP(k,15,h,6)
        mask=torch.zeros(k,3); mask[0,:]=1; mask[1:,0]=1
        self.register_buffer('mask',mask)
    def forward(self,obs,announcement,deterministic=False):
        out=self.net(torch.cat([obs,announcement],-1))
        mu,ls=out[...,:3],out[...,3:].clamp(-4,1)
        noise=torch.zeros_like(mu) if deterministic else torch.randn_like(mu)
        pre=mu+ls.exp()*noise; z=pre.tanh()
        # Stable tanh Jacobian: log(1-tanh(x)^2)=2(log2-x-softplus(-2x)).
        logp=-0.5*(noise**2+2*ls+np.log(2*np.pi))-2*(np.log(2)-pre-F.softplus(-2*pre))
        return z,(logp*self.mask).sum(-1)

class Replay:
    def __init__(self,size,k,adim,seed):
        self.size=size; self.pos=0; self.length=0; self.rng=np.random.default_rng(seed)
        self.s=np.zeros((size,k,12),np.float32); self.ns=np.zeros_like(self.s)
        self.a=np.zeros((size,adim),np.float32); self.r=np.zeros((size,k),np.float32)
        self.done=np.zeros((size,1),np.float32)
    def add(self,s,a,r,ns,done):
        i=self.pos; self.s[i]=s;self.ns[i]=ns;self.a[i]=a;self.r[i]=r;self.done[i]=done
        self.pos=(i+1)%self.size;self.length=min(self.length+1,self.size)
    def batch(self,n,device):
        ix=self.rng.integers(self.length,size=n)
        return [torch.as_tensor(x[ix],device=device) for x in (self.s,self.a,self.r,self.ns,self.done)]

class MASAC:
    def __init__(self,cfg,seed,variant='hierarchical',device='cpu'):
        torch.manual_seed(seed);self.cfg=cfg; self.device=torch.device(device);self.variant=variant
        self.k=1+cfg.n_users+cfg.n_storage; self.adim=self.k+2
        self.actor=Actor(self.k,cfg.hidden).to(device)
        self.q1=ParallelMLP(self.k,self.k*12+self.adim,cfg.hidden,1).to(device)
        self.q2=copy.deepcopy(self.q1); # initialize second critic independently
        torch.manual_seed(seed+101)
        self.q2=ParallelMLP(self.k,self.k*12+self.adim,cfg.hidden,1).to(device)
        self.tq1=copy.deepcopy(self.q1);self.tq2=copy.deepcopy(self.q2)
        self.aopt=torch.optim.Adam(self.actor.parameters(),lr=cfg.learning_rate)
        self.qopt=torch.optim.Adam(list(self.q1.parameters())+list(self.q2.parameters()),lr=cfg.learning_rate)
        self.replay=Replay(cfg.replay_size,self.k,self.adim,seed)
        mask=torch.zeros(self.k,self.adim,device=device);mask[0,:3]=1
        for m in range(1,self.k):mask[m,m+2]=1
        self.action_mask=mask;self.updates=0

    def announcement(self,s,leader):
        # Physical announcements normalized by fixed global units, including reserve-aware cap.
        req=s[:,0,10].clamp(0,1)
        return torch.stack([(0.35+0.425*(leader[:,0]+1))/1.2,
                            0.20+0.4*(leader[:,1]+1),
                            req+(1-req)*(leader[:,2]+1)/2],-1)

    def joint(self,s,deterministic=False,leader=None):
        empty=torch.zeros((s.shape[0],self.k,3),device=self.device)
        z0,lp0=self.actor(s,empty,deterministic)
        g=z0[:,0,:] if leader is None else leader
        announcement=self.announcement(s,g)[:,None,:].expand(-1,self.k,-1)
        announcement=announcement.clone();announcement[:,0]=0
        zf,lpf=self.actor(s,announcement,deterministic)
        return torch.cat([g,zf[:,1:,0]],-1),torch.cat([lp0[:,:1],lpf[:,1:]],-1)

    def qinput(self,s,a):
        return torch.cat([s.flatten(1)[:,None,:].expand(-1,self.k,-1),
                          a[:,None,:].expand(-1,self.k,-1) if a.ndim==2 else a],-1)

    def act(self,obs,deterministic=True):
        with torch.no_grad():
            s=torch.as_tensor(obs,device=self.device).unsqueeze(0)
            a,_=self.joint(s,deterministic)
            return a[0].cpu().numpy()

    def update(self,leader_step=False):
        c=self.cfg;s,a,r,ns,done=self.replay.batch(c.batch_size,self.device)
        active=torch.ones(self.k,device=self.device)
        active[0]=float(leader_step)
        if leader_step:active[1:]=0
        with torch.no_grad():
            na,nlp=self.joint(ns)
            ni=self.qinput(ns,na)
            target=r+c.gamma*(1-done)*(torch.minimum(self.tq1(ni).squeeze(-1),self.tq2(ni).squeeze(-1))-c.alpha*nlp)
        qi=self.qinput(s,a)
        qloss=(((self.q1(qi).squeeze(-1)-target)**2+(self.q2(qi).squeeze(-1)-target)**2)*active).sum()/active.sum()/len(s)
        self.qopt.zero_grad();qloss.backward()
        torch.nn.utils.clip_grad_norm_(list(self.q1.parameters())+list(self.q2.parameters()),10)
        self._masked_step(self.qopt,list(self.q1.parameters())+list(self.q2.parameters()),leader_step)
        for p in list(self.q1.parameters())+list(self.q2.parameters()):p.requires_grad_(False)
        if leader_step:
            na,lp=self.joint(s)
            if self.variant=='simultaneous':
                na=torch.cat([na[:,:3],a[:,3:].detach()],-1)
            # Stop gradients into follower parameters via per-agent gradient masks below,
            # while retaining the response derivative with respect to candidate prices.
            val=torch.minimum(self.q1(self.qinput(s,na)).squeeze(-1),self.q2(self.qinput(s,na)).squeeze(-1))[:,0]
            aloss=(c.alpha*lp[:,0]-val).mean()
        else:
            # Hold current public quote fixed; regenerate conditional follower responses.
            na,lp=self.joint(s,leader=a[:,:3].detach())
            # Critic m sees differentiable action m ONLY, all other actions are frozen.
            own=na.detach()[:,None,:]+self.action_mask[None,:,:]*(na-na.detach())[:,None,:]
            vals=torch.minimum(self.q1(self.qinput(s,own)).squeeze(-1),self.q2(self.qinput(s,own)).squeeze(-1))
            aloss=((c.alpha*lp[:,1:]-vals[:,1:]).mean())
        self.aopt.zero_grad();aloss.backward()
        # Each slice is an independent actor: update only the relevant level.
        for p in self.actor.parameters():
            if p.grad is not None:
                if leader_step:p.grad[1:]=0
                else:p.grad[0]=0
        torch.nn.utils.clip_grad_norm_(self.actor.parameters(),10)
        # Adam momentum must not move inactive slices. Preserve weights AND optimizer state.
        self._masked_actor_step(leader_step)
        for p in list(self.q1.parameters())+list(self.q2.parameters()):p.requires_grad_(True)
        with torch.no_grad():
            for q,tq in [(self.q1,self.tq1),(self.q2,self.tq2)]:
                for p,tp in zip(q.parameters(),tq.parameters()):tp.mul_(1-c.tau).add_(p,alpha=c.tau)
        self.updates+=1
        return float(qloss.detach()),float(aloss.detach())

    def _masked_actor_step(self,leader_step):
        self._masked_step(self.aopt,list(self.actor.parameters()),leader_step)

    @staticmethod
    def _masked_step(opt,params,leader_step):
        ix=slice(1,None) if leader_step else slice(0,1)
        originals=[p.data[ix].clone() for p in params]
        saved=[]
        for p in params:
            state=opt.state.get(p,{})
            saved.append({k:v[ix].clone() for k,v in state.items() if k in ('exp_avg','exp_avg_sq')})
        opt.step()
        for p,original,state in zip(params,originals,saved):
            p.data[ix]=original
            for k in ('exp_avg','exp_avg_sq'):
                if k in opt.state[p]:
                    opt.state[p][k][ix]=state.get(k,torch.zeros_like(p.data[ix]))

    def save(self,path):
        torch.save({'actor':self.actor.state_dict(),'q1':self.q1.state_dict(),'q2':self.q2.state_dict(),
                    'tq1':self.tq1.state_dict(),'tq2':self.tq2.state_dict(),'config':self.cfg.__dict__,
                    'variant':self.variant,'updates':self.updates},path)

    def load(self,path):
        payload=torch.load(path,map_location=self.device,weights_only=False)
        for name in ['actor','q1','q2','tq1','tq2']:getattr(self,name).load_state_dict(payload[name])
        self.updates=payload['updates'];return self
