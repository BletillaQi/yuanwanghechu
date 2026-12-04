"""Train/evaluate once, preserve raw observations; never synthesize output curves."""
import json, time, platform, hashlib
from pathlib import Path
from dataclasses import asdict
import numpy as np
import pandas as pd
import torch
from .config import Config, ROOT, preset
from .environment import Market
from .learner import MASAC

METHODS=['RA-HMASAC','Sim-MASAC','NoRep-HMASAC','TOU-Response','Random']
LEARNED=METHODS[:3]

def method_cfg(c,method): return c.copy(reputation=method!='NoRep-HMASAC')

def paths(mode):
    out=ROOT/'outputs'/mode
    for d in ['data','models','figures']: (out/d).mkdir(parents=True,exist_ok=True)
    return out

def rule_action(env,random=False,rng=None):
    if random:return rng.uniform(-1,1,env.adim)
    cg=env.cg[env.t]; pa=np.clip(cg+0.19,.35,1.2);ps=np.clip(cg-0.02,.2,1.)
    z=np.zeros(env.adim);z[:3]=[2*(pa-.35)/.85-1,2*(ps-.2)/.8-1,1]
    # Equation (17), conditional on uncongested individual demand bounds.
    d=np.clip((env.a+env.c*env.D[env.t]-pa)/(env.b+env.c),env.Dmin[env.t],env.D[env.t])
    z[3:3+env.n]=2*(d-env.Dmin[env.t])/(env.D[env.t]-env.Dmin[env.t])-1
    # Transparent time-of-use heuristic, neither an optimum nor a learned baseline.
    z[3+env.n:]=0.85 if cg>.8 else (-0.75 if cg<.4 else 0.)
    return z

def rollout(c,method,seed,policy=None,bias=None,leader_bias=None,force_action=None):
    env=Market(method_cfg(c,method),seed);obs=env.observe();rng=np.random.default_rng(seed+200000)
    rows=[]; returns=np.zeros(env.k);wall=[]
    for t in range(c.horizon):
        start=time.perf_counter()
        a=policy.act(obs) if policy else rule_action(env,method=='Random',rng)
        if leader_bias is not None:
            g=np.clip(a[:3]+leader_bias,-1,1)
            if policy:
                with torch.no_grad():
                    s=torch.as_tensor(obs,device=policy.device).unsqueeze(0)
                    a=policy.joint(s,True,torch.as_tensor(g,dtype=torch.float32,device=policy.device).unsqueeze(0))[0][0].cpu().numpy()
            else:a[:3]=g
        if bias is not None:a[3:]=np.clip(a[3:]+bias,-1,1)
        if force_action is not None:a=np.asarray(force_action[t]).copy()
        obs,r,done,info=env.step(a)
        wall.append(1000*(time.perf_counter()-start)); returns+=info.pop('agent_returns')
        info.pop('normalized_reward');info['decision_ms']=wall[-1];rows.append(info)
    frame=pd.DataFrame(rows)
    totals={k:float(frame[k].sum()) for k in ['operator_profit','user_utility','storage_profit','social_welfare',
            'external_cost','renewable_available','renewable_used','renewable_curtailment','grid','demand','charge','discharge',
            'contract_discharge','shortfall','unserved']}
    totals.update({'renewable_utilization':100*totals['renewable_used']/max(1e-9,totals['renewable_available']),
                   'delivery_shortfall_rate':100*totals['shortfall']/max(1e-9,totals['contract_discharge']),
                   'correction':float(frame.correction.mean()),'peak_grid_kw':float(frame.grid.max()/c.dt),
                   'balance_residual':float(frame.balance_residual.max()),'voltage_min':float(frame.voltage_min.min()),
                   'voltage_max':float(frame.voltage_max.max()),'line_loading':float(frame.line_loading.max()),
                   'terminal_deficit':float(frame.terminal_deficit.max()),'decision_ms':float(np.median(wall)),
                   'decision_p95_ms':float(np.percentile(wall,95))})
    return totals,frame,returns

def train(c,method,seed,out):
    cfg=method_cfg(c,method); variant='simultaneous' if method=='Sim-MASAC' else 'hierarchical'
    policy=MASAC(cfg,seed,variant);rng=np.random.default_rng(seed);env=Market(cfg,seed)
    logs=[];global_step=0;start=time.perf_counter(); interval=max(1,c.episodes//20)
    for ep in range(1,c.episodes+1):
        obs=env.reset(seed*10000+ep);total=np.zeros(env.k);losses=[]
        for t in range(c.horizon):
            a=rng.uniform(-1,1,env.adim) if global_step<c.warmup else policy.act(obs,False)
            ns,reward,done,info=env.step(a);policy.replay.add(obs,a,reward,ns,done)
            total+=info['agent_returns'];obs=ns;global_step+=1
            if len_policy(policy)>=c.batch_size and global_step>=c.warmup and global_step%c.update_every==0:
                for _ in range(1 if variant=='simultaneous' else c.follower_updates):losses.append(policy.update(False))
                losses.append(policy.update(True))
        if ep==1 or ep%interval==0 or ep==c.episodes:
            # Validation seeds are fixed across epochs/methods, separate from final test days.
            val=[rollout(c,method,810000+d,policy)[0] for d in range(2)]
            log={'method':method,'seed':seed,'episode':ep,'train_operator_profit':total[0],
                 'eval_operator_profit':np.mean([v['operator_profit'] for v in val]),
                 'eval_social_welfare':np.mean([v['social_welfare'] for v in val]),
                 'eval_correction':np.mean([v['correction'] for v in val]),
                 'elapsed_s':time.perf_counter()-start,'gradient_steps':policy.updates,
                 'critic_loss':np.mean([x[0] for x in losses]) if losses else np.nan}
            logs.append(log)
        if ep%max(1,c.episodes//4)==0:print(f'{method} seed={seed}: {ep}/{c.episodes}',flush=True)
    policy.save(out/'models'/f'{method}_seed{seed}.pt')
    pd.DataFrame(logs).to_csv(out/'data'/f'train_{method}_{seed}.csv',index=False)
    return policy,logs

def len_policy(policy):return policy.replay.length

def load_policy(c,method,seed,out):
    cfg=method_cfg(c,method);variant='simultaneous' if method=='Sim-MASAC' else 'hierarchical'
    return MASAC(cfg,seed,variant).load(out/'models'/f'{method}_seed{seed}.pt')

def setup(c,mode):
    torch.set_num_threads(1); torch.use_deterministic_algorithms(True)
    out=paths(mode)
    if (out/'config.json').exists():
        old=json.loads((out/'config.json').read_text())
        new=json.loads(json.dumps(asdict(c)))
        if old!=new:
            raise ValueError('Configuration changed. Rename the old output directory before recomputing.')
    c.save(out/'config.json');return out

def train_all(c,mode):
    out=setup(c,mode);logs=[]
    for method in LEARNED:
        for seed in c.seeds:
            checkpoint=out/'models'/f'{method}_seed{seed}.pt';csv=out/'data'/f'train_{method}_{seed}.csv'
            if checkpoint.exists() and csv.exists():logs.extend(pd.read_csv(csv).to_dict('records'));continue
            _,log=train(c,method,seed,out);logs.extend(log)
    pd.DataFrame(logs).to_csv(out/'data'/'training.csv',index=False)
    return out

def evaluate_all(c,mode):
    out=paths(mode);rows=[];sensitivity=[];risk=[]
    for method in METHODS:
        for seed in c.seeds:
            policy=load_policy(c,method,seed,out) if method in LEARNED else None
            for day in range(c.eval_days):
                testseed=910000+day  # paired weather / load / delivery random numbers for every method
                total,trace,_=rollout(c,method,testseed,policy)
                total.update(method=method,seed=seed,day=day);rows.append(total)
                if seed==c.seeds[0] and day==0:trace.to_csv(out/'data'/f'trace_{method}.csv',index=False)
            for scale in [.5,.75,1.,1.25,1.5]:
                for day in range(c.eval_days):
                    total,_,_=rollout(c.copy(renewable_scale=scale),method,920000+day,policy)
                    total.update(method=method,seed=seed,day=day,renewable_scale=scale);sensitivity.append(total)
            if method!='Random':
                for failure in [0.,.5,1.,1.5,2.]:
                    for day in range(c.eval_days):
                        total,_,_=rollout(c.copy(failure_scale=failure),method,930000+day,policy)
                        total.update(method=method,seed=seed,day=day,failure_scale=failure);risk.append(total)
            print(f'Evaluated {method}, seed={seed}',flush=True)
    for name,records in [('evaluation',rows),('renewable_sweep',sensitivity),('risk_sweep',risk)]:
        pd.DataFrame(records).to_csv(out/'data'/f'{name}.csv',index=False)
    # Save exogenous data, not only aggregated outputs, for exact trace audit.
    env=Market(c,910000)
    np.savez_compressed(out/'data'/'scenario_example.npz',demand=env.D,minimum_demand=env.Dmin,renewable=env.R,
                        grid_price=env.cg,renewable_price=env.cr,failure_uniform=env.fail_u,failure_fraction=env.fail_fraction)

# Finite deterministic coordinate response search. This is NOT a GNE certificate.
def response_search(c,method,policy,scenario,leader_bias,sweeps):
    bias=np.zeros(c.n_users+c.n_storage)
    baseline=rollout(c,method,scenario,policy,bias,leader_bias)[2]
    for _ in range(sweeps):
        for j in range(len(bias)):
            best=baseline[j+1];chosen=bias[j];bestret=baseline
            for delta in [-.35,.35]:
                candidate=bias.copy();candidate[j]=np.clip(bias[j]+delta,-1,1)
                ret=rollout(c,method,scenario,policy,candidate,leader_bias)[2]
                if ret[j+1]>best+1e-8:best=ret[j+1];chosen=candidate[j];bestret=ret
            bias[j]=chosen;baseline=bestret
    return bias,baseline

def deviations(c,mode):
    out=paths(mode);rows=[]
    for method in LEARNED[:2]:
        for seed in c.seeds:
            policy=load_policy(c,method,seed,out)
            for day in range(1 if mode!='paper' else 3):
                scenario=940000+day;base=rollout(c,method,scenario,policy)[2]
                gains=[]
                for j in range(c.n_users+c.n_storage):
                    for delta in [-.35,.35]:
                        bias=np.zeros(c.n_users+c.n_storage);bias[j]=delta
                        ret=rollout(c,method,scenario,policy,bias)[2]
                        gains.append(max(0.,ret[j+1]-base[j+1]))
                # Re-solve response with identical sweep budget and zero initialization for EVERY quote,
                # including baseline quote. Evaluate only finite price-offset policies, no exact epsilon claim.
                _,base_br=response_search(c,method,policy,scenario,np.zeros(3),c.deviation_sweeps)
                leaderg=[]
                for dimension in range(3):
                    for delta in [-.25,.25]:
                        gb=np.zeros(3);gb[dimension]=delta
                        _,ret=response_search(c,method,policy,scenario,gb,c.deviation_sweeps)
                        leaderg.append(max(0.,ret[0]-base_br[0]))
                rows.append({'method':method,'seed':seed,'day':day,'follower_gain':max(gains),
                             'leader_gain':max(leaderg),'follower_candidates':2*(c.n_users+c.n_storage),
                             'leader_candidates':6,'response_sweeps':c.deviation_sweeps})
            print(f'Deviation search {method}, seed={seed}',flush=True)
    pd.DataFrame(rows).to_csv(out/'data'/'deviations.csv',index=False)

def benchmark(c,mode):
    """Architecture overhead only; initialized policies here make NO performance claim."""
    out=paths(mode);rows=[]
    for n in [5,10,15,20]:
        cfg=c.copy(n_users=n,n_storage=max(3,round(n*.6)))
        for seed in c.seeds:
            p=MASAC(cfg,seed);env=Market(cfg,seed);rng=np.random.default_rng(seed)
            while len_policy(p)<max(c.batch_size,96):
                obs=env.reset(seed+len_policy(p))
                for t in range(cfg.horizon):
                    a=rng.uniform(-1,1,env.adim);ns,r,d,_=env.step(a);p.replay.add(obs,a,r,ns,d);obs=ns
            for _ in range(3):p.update(False);p.update(True)
            timings=[]
            for _ in range(12):
                st=time.perf_counter()
                for j in range(c.follower_updates):p.update(False)
                p.update(True);timings.append(1000*(time.perf_counter()-st))
            total,frame,_=rollout(cfg,'RA-HMASAC',950000,p)
            params=sum(x.numel() for net in [p.actor,p.q1,p.q2,p.tq1,p.tq2] for x in net.parameters())
            for rep,ms in enumerate(timings):rows.append({'users':n,'storage':cfg.n_storage,'seed':seed,'repeat':rep,
                 'update_ms':ms,'decision_ms':total['decision_ms'],'decision_p95_ms':total['decision_p95_ms'],
                 'parameters':params,'policy_status':'initialized_timing_only'})
    pd.DataFrame(rows).to_csv(out/'data'/'scalability.csv',index=False)

def validate_results(mode):
    out=paths(mode);summary={}
    for name in ['evaluation','renewable_sweep','risk_sweep']:
        df=pd.read_csv(out/'data'/f'{name}.csv')
        checks={'balance':bool((df.balance_residual<1e-5).all()),'voltage':bool(((df.voltage_min>=.94999)&(df.voltage_max<=1.05001)).all()),
                'lines':bool((df.line_loading<=1.00001).all()),'terminal':bool((df.terminal_deficit<1e-5).all()),
                'unserved':bool((df.unserved==0).all()),'finite':bool(np.isfinite(df.select_dtypes('number')).all().all())}
        summary[name]={'rows':len(df),'checks':checks}
        if not all(checks.values()):raise AssertionError(summary[name])
    (out/'validation.json').write_text(json.dumps(summary,indent=2))
    files={str(p.relative_to(out)):hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted((out/'data').glob('*'))}
    manifest={'data_origin':'synthetic model simulation, outputs computed from actual rollouts','python':platform.python_version(),
              'platform':platform.platform(),'processor':platform.processor(),'torch':torch.__version__,'numpy':np.__version__,
              'cpu_threads':torch.get_num_threads(),'mode':mode,'hashes':files,
              'warning':'Finite-budget training and finite-policy deviation search do not prove equilibrium or convergence.'}
    (out/'manifest.json').write_text(json.dumps(manifest,indent=2))
    return summary

def ensure_data(mode,kind):
    out=paths(mode);needed=out/'data'/f'{kind}.csv'
    if needed.exists():return out
    c=preset(mode);train_all(c,mode)
    if kind=='training':return out
    if kind in ['evaluation','renewable_sweep','risk_sweep']:evaluate_all(c,mode)
    elif kind=='deviations':deviations(c,mode)
    elif kind=='scalability':benchmark(c,mode)
    return out
