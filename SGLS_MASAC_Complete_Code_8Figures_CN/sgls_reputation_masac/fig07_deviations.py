"""Figure 7: finite-policy deviation diagnostics, explicitly not equilibrium proof."""
import numpy as np
import pandas as pd
from sgls.experiments import ensure_data,LEARNED
from sgls.plotting import axes,panel,boot_stats,COLORS,LABELS,save,cli

def make(mode='verification'):
    out=ensure_data(mode,'deviations');d=pd.read_csv(out/'data/deviations.csv');fig,ax=axes()
    for a,col in zip(ax,['follower_gain','leader_gain']):
        for i,m in enumerate(LEARNED[:2]):
            v,lo,hi=boot_stats(d[d.method==m],col)
            a.bar(i,v,color=COLORS[m],width=.5,edgecolor='black',linewidth=.6)
            a.errorbar(i,v,yerr=np.array([[lo],[hi]]),fmt='none',ecolor='black',capsize=4,lw=.8)
            points=d[d.method==m][col].values
            a.scatter(i+np.linspace(-.10,.10,len(points)),points,s=20,marker='o',facecolor='white',edgecolor='black',zorder=4)
        a.set_xticks([0,1],[LABELS[m] for m in LEARNED[:2]]);a.set_ylabel('日收益改进量/元');a.set_ylim(bottom=0)
    panel(ax[0],'（a）跟随者单边策略偏离')
    panel(ax[1],'（b）考虑下层响应的上层偏离')
    save(fig,mode,'fig07_deviations')
if __name__=='__main__':cli(make)
