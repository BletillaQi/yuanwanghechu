"""Figure 4: storage trajectories, independent decisions, hard terminal SOC."""
import numpy as np
import pandas as pd
from sgls.experiments import ensure_data
from sgls.plotting import axes,panel,save,cli

def make(mode='verification'):
    out=ensure_data(mode,'evaluation');d=pd.read_csv(out/'data/trace_RA-HMASAC.csv')
    fig,ax=axes();colors=['#225b91','#e58a2b','#44845c'];marks=['o','s','^']
    for j in range(3):
        soc=np.r_[.5,d[f'soc_{j}']]
        ax[0].plot(np.arange(25),100*soc,color=colors[j],marker=marks[j],markevery=3,label=f'储能商{j+1}')
        q=d[f'discharge_{j}']-d[f'charge_{j}']
        ax[1].bar(d.hour+(j-1)*.25,q,width=.23,color=colors[j],label=f'储能商{j+1}',alpha=.85)
    ax[0].axhline(15,color='gray',ls=':',label='荷电状态下限');ax[0].axhline(100,color='gray',ls=':')
    ax[0].scatter([24],[50],marker='*',s=60,color='#b04b50',zorder=5,label='终端最低荷电状态')
    ax[0].set(xlabel='时间/h',ylabel='荷电状态/%',xlim=(0,24),ylim=(10,105));ax[0].legend(fontsize=7)
    ax[1].axhline(0,color='black',lw=.7);ax[1].set(xlabel='时间/h',ylabel='充放电电量/(kW·h)',xlim=(-1,24))
    ax[1].legend(fontsize=8,loc='upper left')
    panel(ax[0],'（a）储能荷电状态变化');panel(ax[1],'（b）充放电量（放正充负）')
    save(fig,mode,'fig04_storage')
if __name__=='__main__':cli(make)
