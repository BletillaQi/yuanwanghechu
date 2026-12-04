"""Figure 3: fixed representative day, physical supply balance and network limits."""
import pandas as pd
from sgls.experiments import ensure_data
from sgls.plotting import axes,panel,save,cli

def make(mode='verification'):
    out=ensure_data(mode,'evaluation');d=pd.read_csv(out/'data/trace_RA-HMASAC.csv')
    fig,ax=axes();h=d.hour
    ax[0].stackplot(h,d.renewable_used,d.grid,d.discharge,colors=['#72a780','#6b91b7','#e3ae64'],
                    labels=['新能源供电','上级电网购电','储能放电'],alpha=.85)
    ax[0].plot(h,d.demand+d.charge,color='black',ls='--',label='用户用电与储能充电',lw=1.6)
    ax[0].set(xlabel='时间/h',ylabel='时隙电量/(kW·h)',xlim=(0,23));ax[0].legend(loc='upper left',fontsize=7.5)
    ax[1].fill_between(h,d.voltage_min,d.voltage_max,color='#225b91',alpha=.15,label='节点电压范围')
    ax[1].plot(h,d.voltage_min,color='#225b91',label='最低节点电压')
    ax[1].axhline(.95,color='#b04b50',ls='--',label='电压上下限');ax[1].axhline(1.05,color='#b04b50',ls='--')
    ax[1].set(xlabel='时间/h',ylabel='电压/标幺值',ylim=(.94,1.06),xlim=(0,23))
    twin=ax[1].twinx();twin.plot(h,d.line_loading*100,color='#44845c',ls='-.',label='最大线路负载率')
    twin.set_ylabel('线路负载率/%',color='#44845c');twin.set_ylim(0,110);twin.axhline(100,color='#44845c',ls=':',lw=.8)
    ha,la=ax[1].get_legend_handles_labels();hb,lb=twin.get_legend_handles_labels()
    ax[1].legend(ha+hb,la+lb,loc='upper left',bbox_to_anchor=(.01,.88),fontsize=7)
    panel(ax[0],'（a）实际成交电量平衡');panel(ax[1],'（b）配电网运行约束')
    save(fig,mode,'fig03_dispatch')
if __name__=='__main__':cli(make)
