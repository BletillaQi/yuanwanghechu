"""Figure 1: recorded validation profit and clearing correction during training."""
import pandas as pd
from sgls.experiments import ensure_data, LEARNED
from sgls.plotting import axes,panel,curve,legend,save,cli

def make(mode='verification'):
    out=ensure_data(mode,'training');df=pd.read_csv(out/'data/training.csv')
    fig,ax=axes()
    for method in LEARNED:
        curve(ax[0],df,'episode','eval_operator_profit',method)
        curve(ax[1],df,'episode','eval_correction',method)
    ax[0].set(xlabel='训练回合数',ylabel='运营商日利润/元')
    ax[1].set(xlabel='训练回合数',ylabel='平均归一化出清修正量')
    panel(ax[0],'（a）验证集交易利润');panel(ax[1],'（b）申报出清修正')
    legend(fig,ax);save(fig,mode,'fig01_training')
if __name__=='__main__':cli(make)
