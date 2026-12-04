"""Synthetic market, constrained clearing and metered settlement.
Units: kWh per slot, kW, CNY, p.u. (voltage). Positive storage q = discharge.
This is a disclosed 3-node radial sensitivity model, not an IEEE test feeder.
"""
import numpy as np
from scipy.optimize import minimize
from time import perf_counter
from .config import Config

class InfeasibleMarket(RuntimeError):
    pass

class Market:
    def __init__(self, cfg: Config, seed=0):
        self.cfg=cfg; self.n=cfg.n_users; self.m=cfg.n_storage
        self.k=1+self.n+self.m; self.adim=3+self.n+self.m
        i=np.arange(self.n); j=np.arange(self.m)
        self.base=(17+4*(i%4))*cfg.load_scale
        self.a=1.65+0.08*(i%3); self.b=0.012/self.base*23
        self.c=(0.045+0.01*(i%3))/cfg.load_scale
        self.emax=70+15*(j%3); self.emin=0.15*self.emax
        self.eend=0.50*self.emax; self.power=16+3*(j%3)
        self.eta=0.94; self.deg=0.025+0.008*(j%3)
        self.maxch=float(self.power.sum()*cfg.dt)
        self.user_bus=i%3; self.store_bus=j%3
        self.rshare=np.array([0.25,0.45,0.30])
        self.H=-np.array([[1,1,1],[0,1,1],[0,0,1]],float)
        self.B=np.array([[1,1,1],[1,2,2],[1,2,3]],float)*0.00010/(self.n/5)
        self.fmax=np.array([150,105,70])*self.n/5*cfg.network_scale
        self.gmax=180*self.n/5*cfg.network_scale
        self.reset(seed)

    def reset(self, seed):
        self.seed=int(seed); rng=np.random.default_rng(seed); T=self.cfg.horizon
        h=np.arange(T)*24/T
        residential=0.68+0.25*np.exp(-((h-8)/2.8)**2)+0.56*np.exp(-((h-19)/3.8)**2)
        commercial=0.63+0.55*np.exp(-((h-13)/5.8)**2)
        patterns=np.stack([np.roll(residential,int(i%3)-1) if i%2==0 else commercial for i in range(self.n)],1)
        shock=rng.normal(0,self.cfg.volatility,(T,self.n))
        self.D=np.clip(patterns*(1+shock),0.4,1.55)*self.base
        self.Dmin=self.D*0.62
        pv=85*self.n/5*np.maximum(0,np.sin(np.pi*(h-6)/12))
        wind=23*self.n/5*(1+0.30*np.sin(2*np.pi*(h+3)/24))
        self.R=np.maximum(0,(pv+wind)*(1+rng.normal(0,self.cfg.volatility,T)))*self.cfg.renewable_scale
        self.cg=np.where((h>=17)&(h<21),0.95,np.where((h>=8)&(h<17),0.62,0.30))
        self.cr=np.full(T,0.22)
        self.fail_u=rng.random((T,self.m)); self.fail_fraction=rng.uniform(0.2,0.7,(T,self.m))
        self.failprob=np.clip(np.resize([0.02,0.10,0.32],self.m)*self.cfg.failure_scale,0,0.9)
        # Histories are synthetic confirmed Bernoulli records, separate from evaluation-day events.
        historical=rng.random((self.m,20)) > self.failprob[:,None]
        self.ok=historical.sum(1).astype(float); self.bad=20-self.ok
        self.E=self.eend.copy(); self.t=0; self.prev_grid=0.; self.prev_v=1.
        self.trace=[]; return self.observe()

    def reputation(self):
        c=self.cfg; total=self.ok+self.bad+c.prior_weight
        rho=(self.ok+c.prior_rate*c.prior_weight)/total
        unc=c.prior_weight/total
        chi=np.where(rho>=c.rho_min,np.maximum(0,rho-c.uncertainty_discount*unc),0)
        return rho,unc,chi if c.reputation else np.ones(self.m)

    def limits(self):
        dt=self.cfg.dt; rho,u,chi=self.reputation()
        ch=np.minimum(self.power*dt,(self.emax-self.E)/self.eta)
        dis=np.minimum(self.power*dt,self.eta*(self.E-self.emin))*chi
        remaining=max(0,self.cfg.horizon-self.t-1)
        # Backward reachable reserve. Mandatory charge is included in leader capacity mapping.
        floor=np.maximum(self.emin,self.eend-remaining*self.eta*self.power*dt)
        mandatory=np.maximum(0,(floor-self.E)/self.eta)
        dis=np.minimum(dis,np.maximum(0,(self.E-floor)*self.eta))
        if np.any(mandatory>ch+1e-6): raise InfeasibleMarket('Terminal energy is unreachable')
        return ch,np.maximum(0,dis),mandatory

    def observe(self):
        t=min(self.t,self.cfg.horizon-1); h=t/self.cfg.horizon
        rho,u,chi=self.reputation(); ch,dis,mandatory=self.limits()
        o=np.zeros((self.k,12),dtype=np.float32)
        # First six entries are public market information.
        o[:,:6]=[np.sin(2*np.pi*h),np.cos(2*np.pi*h),self.R[t]/(150*self.n/5),
                  self.cg[t],self.D[t].sum()/(150*self.n/5),h]
        o[0,6:]=[self.E.sum()/self.emax.sum(),rho.mean(),self.prev_grid/self.gmax,
                   self.prev_v,mandatory.sum()/self.maxch,self.maxch/(100*self.n/5)]
        for i in range(self.n):
            o[1+i,6:]=[self.D[t,i]/40,self.Dmin[t,i]/40,self.a[i]/2,self.b[i],self.c[i],0]
        for j in range(self.m):
            o[1+self.n+j,6:]=[self.E[j]/self.emax[j],rho[j],u[j],chi[j],self.deg[j],self.eend[j]/self.emax[j]]
        return o

    def announce(self,z):
        _,_,mandatory=self.limits()
        return np.array([0.35+0.85*(z[0]+1)/2,0.20+0.80*(z[1]+1)/2,
                         mandatory.sum()+(self.maxch-mandatory.sum())*(z[2]+1)/2])

    def requests(self, action):
        z=np.clip(action,-1,1); ch,dis,mandatory=self.limits(); t=self.t
        d=self.Dmin[t]+(self.D[t]-self.Dmin[t])*(z[3:3+self.n]+1)/2
        qz=z[3+self.n:]; raw=np.where(qz>=0,qz*dis,qz*ch)
        q=np.where(mandatory>1e-8,-np.maximum(mandatory,-raw),raw)
        return d,q,raw

    def grid_values(self,d,q,r):
        inj=self.rshare*r
        np.add.at(inj,self.user_bus,-d); np.add.at(inj,self.store_bus,q)
        inj=inj/self.cfg.dt
        return float(d.sum()-q.sum()-r),self.H@inj,1+self.B@inj

    def clear(self,d0,q0,cap, fixed_d=False, fixed_q=False):
        """Convex projection for the mapped storage mode. QP includes backup feasibility.
        R has a tiny positive quadratic tie-break toward max renewable use; followers
        have positive normalized least-adjustment weights. No claim of global MIQP.
        """
        t=self.t; n=self.n; m=self.m; dt=self.cfg.dt; ch,dis,mandatory=self.limits()
        scales=np.r_[self.base,self.power*dt,max(self.R[t],1)]
        target=np.r_[d0,q0,self.R[t]]/scales
        qlo=np.where(q0<0,-ch,0.0); qhi=np.where(q0<0,0.0,dis)
        forced=mandatory>1e-8; qhi[forced]=-mandatory[forced]; qlo[forced]=-ch[forced]
        lo=np.r_[self.Dmin[t],qlo,0.]/scales; hi=np.r_[self.D[t],qhi,self.R[t]]/scales
        if fixed_d: lo[:n]=hi[:n]=np.asarray(d0)/scales[:n]
        if fixed_q: lo[n:n+m]=hi[n:n+m]=np.asarray(q0)/scales[n:n+m]
        # Linear map x -> grid energy, branch flows, voltages minus one, charging.
        def values(x):
            d=x[:n]*scales[:n]; q=x[n:n+m]*scales[n:n+m]; r=x[-1]*scales[-1]
            g,f,v=self.grid_values(d,q,r)
            # Reserve for total nondelivery, paid as ordinary grid purchases after metering.
            gb,fb,vb=self.grid_values(d,q*(q0<0),r)
            return np.r_[g/self.gmax,f/self.fmax,(v-1)/0.05,
                          gb/self.gmax,fb/self.fmax,(vb-1)/0.05,
                          -np.minimum(q0,0).__ne__(0).astype(float)@q/self.maxch]
        zero=np.zeros(n+m+1); A=np.column_stack([values(np.eye(n+m+1)[i])-values(zero) for i in range(n+m+1)])
        lower=np.r_[0,[-1]*6,0,[-1]*6,0]
        upper=np.r_[1,[1]*6,1,[1]*6,cap/self.maxch]
        weights=np.r_[np.ones(n+m),1e-5]
        def fun(x): return float(np.sum(weights*(x-target)**2))
        def jac(x): return 2*weights*(x-target)
        r0=np.clip(min(self.R[t],d0.sum()-q0.sum()),0,self.R[t])
        x0=np.clip(np.r_[d0,q0,r0]/scales,lo,hi)
        feasible=lambda x: min(np.min(x-lo),np.min(hi-x),np.min(A@x-lower),np.min(upper-A@x))>=-2e-7
        # Exact optimum when follower declarations are feasible and R is at its upper bound.
        if feasible(x0) and abs(x0[-1]-hi[-1])<1e-9:
            x=x0; iterations=0
        else:
            constraints=[{'type':'ineq','fun':lambda x:A@x-lower,'jac':lambda x:A},
                         {'type':'ineq','fun':lambda x:upper-A@x,'jac':lambda x:-A}]
            res=minimize(fun,x0,jac=jac,bounds=list(zip(lo,hi)),constraints=constraints,
                         method='SLSQP',options={'ftol':1e-9,'maxiter':100})
            if not res.success or not feasible(res.x):
                raise InfeasibleMarket(f'Clearing failed at slot {t}: {res.message}; residual={min(A@res.x-lower):.3g}')
            x=res.x; iterations=int(res.nit)
        physical=x*scales
        return physical[:n],physical[n:n+m],float(physical[-1]),iterations

    def step(self,action):
        start=perf_counter(); c=self.cfg; t=self.t
        prices=self.announce(action[:3]); pa,ps,cap=prices
        d0,q0,qraw=self.requests(action); rho,unc,chi=self.reputation(); E0=self.E.copy()
        d,contract,r,it=self.clear(d0,q0,cap)
        ch_contract=np.maximum(-contract,0); dis_contract=np.maximum(contract,0)
        failure=(self.fail_u[t]<self.failprob)&(dis_contract>1e-6)
        delivered=dis_contract*np.where(failure,self.fail_fraction[t],1)
        q=delivered-ch_contract
        # Actual network is convex combination of planned and backed-up feasible injections.
        # Partial failures at separate nodes are checked explicitly, with fixed d/q re-clearing.
        g,f,v=self.grid_values(d,q,r)
        if g< -1e-6 or g>self.gmax+1e-6 or np.any(abs(f)>self.fmax+1e-6) or np.any(abs(v-1)>0.050001):
            d,q,r,_=self.clear(d,q,cap,fixed_d=True,fixed_q=True)
            g,f,v=self.grid_values(d,q,r)
        ch=np.maximum(-q,0); dis=np.maximum(q,0)
        self.E=self.E+self.eta*ch-dis/self.eta
        user=self.a*d-self.b*d*d/2-pa*d-self.c*(self.D[t]-d)**2/2
        storage=ps*dis-pa*ch-self.deg*(ch+dis)
        operating=0.006*(d.sum()+ch.sum())
        operator=pa*(d.sum()+ch.sum())-ps*dis.sum()-self.cr[t]*r-self.cg[t]*g-operating
        base_reward=np.r_[operator,user,storage]
        adjustment=np.r_[0,(d-d0)/self.base,(q-qraw)/(self.power*c.dt)]
        # Normalize profit magnitudes per agent, without adding transfer payments twice.
        reward_scale=np.r_[50*self.n/5,np.full(self.n,25.),np.full(self.m,10.)]
        reward=base_reward/reward_scale-c.reward_penalty*adjustment**2
        active=dis_contract>1e-6
        self.ok=c.evidence_decay*self.ok+active*(~failure)
        self.bad=c.evidence_decay*self.bad+failure
        balance=g+r+dis.sum()-d.sum()-ch.sum()
        assert abs(balance)<1e-5 and np.all(self.E>=self.emin-1e-5) and np.all(self.E<=self.emax+1e-5)
        self.prev_grid=g; self.prev_v=float(v.min()); self.t+=1
        done=self.t==c.horizon
        if done and np.any(self.E<self.eend-1e-5): raise InfeasibleMarket('Terminal SOC failed')
        info={'slot':t,'hour':t*c.dt,'pa':pa,'ps':ps,'charge_cap':cap,'renewable_available':self.R[t],
              'renewable_used':r,'renewable_curtailment':self.R[t]-r,'grid':g,'demand':d.sum(),
              'base_demand':self.D[t].sum(),'charge':ch.sum(),'discharge':dis.sum(),
              'operator_profit':operator,'user_utility':user.sum(),'storage_profit':storage.sum(),
              'social_welfare':base_reward.sum(),'external_cost':self.cr[t]*r+self.cg[t]*g+operating+np.dot(self.deg,ch+dis),
              'contract_discharge':dis_contract.sum(),'shortfall':(dis_contract-dis).sum(),
              'correction':float(np.mean(abs(adjustment[1:]))),'balance_residual':abs(balance),
              'voltage_min':v.min(),'voltage_max':v.max(),'line_loading':np.max(abs(f)/self.fmax),
              'clearing_ms':1000*(perf_counter()-start),'qp_iterations':it,'unserved':0.,
              'min_soc':np.min(self.E/self.emax),'terminal_deficit':float(np.maximum(self.eend-self.E,0).sum()) if done else 0.}
        for j in range(self.m):
            info.update({f'soc_{j}':self.E[j]/self.emax[j],f'energy_start_{j}':E0[j],f'rho_{j}':rho[j],
                         f'chi_{j}':chi[j],f'charge_{j}':ch[j],f'discharge_{j}':dis[j],f'contract_{j}':dis_contract[j]})
        info['user_demand'] = d.copy()
        info['user_request'] = d0.copy()
        info['storage_request'] = q0.copy()
        info['agent_returns']=base_reward.copy(); info['normalized_reward']=reward.copy()
        self.trace.append(info)
        return self.observe(),reward.astype(np.float32),done,info
