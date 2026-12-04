"""Figure 8: measured training-update and execution cost (architecture benchmark)."""
import numpy as np
import pandas as pd
from sgls.experiments import ensure_data
from sgls.plotting import axes,panel,save,cli

def make(mode='verification'):
    out=ensure_data(mode,'scalability');d=pd.read_csv(out/'data/scalability.csv');fig,ax=axes()
    x=[];mu=[];low=[];high=[];med=[];p95=[]
    for n,g in d.groupby('users'):
        x.append(n);v=g.update_ms.to_numpy();mu.append(np.median(v));low.append(np.percentile(v,10));high.append(np.percentile(v,90))
        perseed=g.groupby('seed')[['decision_ms','decision_p95_ms']].first();med.append(perseed.decision_ms.mean());p95.append(perseed.decision_p95_ms.mean())
    ax[0].plot(x,mu,'o-',color='#225b91',label='更新耗时中位数')
    ax[0].fill_between(x,low,high,color='#225b91',alpha=.15,label='第10至第90百分位区间')
    ax[1].plot(x,med,'o-',color='#225b91',label='决策耗时中位数')
    ax[1].plot(x,p95,'s--',color='#e58a2b',label='决策耗时第95百分位数')
    for a in ax:a.set_xlabel('用户数量/个');a.set_xticks(x);a.legend(fontsize=8);a.set_ylim(bottom=0)
    ax[0].set_ylabel('单次更新周期耗时/ms');ax[1].set_ylabel('策略推理与出清耗时/ms')
    panel(ax[0],'（a）训练计算开销');panel(ax[1],'（b）在线执行开销')
    save(fig,mode,'fig08_scalability')
if __name__=='__main__':cli(make)
