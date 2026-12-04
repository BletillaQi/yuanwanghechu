"""Figure 2: separately account for operator, users, storage and welfare."""
import numpy as np
import pandas as pd
from sgls.experiments import ensure_data,METHODS
from sgls.plotting import axes,panel,boot_stats,COLORS,LABELS,legend,save,cli

def make(mode='verification'):
    out=ensure_data(mode,'evaluation');df=pd.read_csv(out/'data/evaluation.csv')
    fig,ax=axes(4,2,5.2)
    cols=['operator_profit','user_utility','storage_profit','social_welfare']
    titles=['（a）运营商利润','（b）用户总净效用','（c）储能商总利润','（d）社会福利']
    for a,col,title in zip(ax,cols,titles):
        for i,m in enumerate(METHODS):
            mean,lo,hi=boot_stats(df[df.method==m],col)
            a.bar(i,mean,width=.65,color=COLORS[m],alpha=.83,edgecolor='black',linewidth=.5,
                  hatch=['','//','..','\\\\','xx'][i],label=LABELS[m])
            a.errorbar(i,mean,yerr=np.array([[lo],[hi]]),fmt='none',ecolor='#333333',capsize=2.5,lw=.8)
        a.set_xticks(range(5),['本文方法','同步更新','去除信誉','分时响应','随机策略']);a.set_ylabel('日累计收益/元');a.axhline(0,color='black',lw=.6)
        panel(a,title)
    legend(fig,ax,3);save(fig,mode,'fig02_returns')
if __name__=='__main__':cli(make)
