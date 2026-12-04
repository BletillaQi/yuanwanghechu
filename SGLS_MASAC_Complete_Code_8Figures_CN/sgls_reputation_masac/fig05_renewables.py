"""Figure 5: out-of-training-distribution renewable supply sensitivity."""
import pandas as pd
from sgls.experiments import ensure_data,METHODS
from sgls.plotting import axes,panel,curve,legend,save,cli

def make(mode='verification'):
    out=ensure_data(mode,'renewable_sweep');d=pd.read_csv(out/'data/renewable_sweep.csv');fig,ax=axes()
    for m in METHODS:
        curve(ax[0],d,'renewable_scale','operator_profit',m)
        curve(ax[1],d,'renewable_scale','renewable_utilization',m)
    ax[0].set(xlabel='新能源供给倍数',ylabel='运营商日利润/元')
    ax[1].set(xlabel='新能源供给倍数',ylabel='新能源利用率/%')
    panel(ax[0],'（a）交易利润变化');panel(ax[1],'（b）新能源消纳情况')
    legend(fig,ax);save(fig,mode,'fig05_renewables')
if __name__=='__main__':cli(make)
