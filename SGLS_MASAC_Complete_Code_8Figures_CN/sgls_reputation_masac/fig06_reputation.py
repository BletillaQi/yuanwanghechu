"""Figure 6: reliability versus trade participation; no hidden monetary penalty."""
import pandas as pd
from sgls.experiments import ensure_data,METHODS
from sgls.plotting import axes,panel,curve,legend,save,cli

def make(mode='verification'):
    out=ensure_data(mode,'risk_sweep');d=pd.read_csv(out/'data/risk_sweep.csv');fig,ax=axes()
    for m in METHODS[:-1]:
        curve(ax[0],d,'failure_scale','shortfall',m)
        curve(ax[1],d,'failure_scale','contract_discharge',m)
    ax[0].set(xlabel='履约失败概率倍数',ylabel='日未交付电量/(kW·h)')
    ax[1].set(xlabel='履约失败概率倍数',ylabel='日放电承诺量/(kW·h)')
    panel(ax[0],'（a）合同未交付电量');panel(ax[1],'（b）储能交易参与规模')
    legend(fig,ax,2);save(fig,mode,'fig06_reputation')
if __name__=='__main__':cli(make)
