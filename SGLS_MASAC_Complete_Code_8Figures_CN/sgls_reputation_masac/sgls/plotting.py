"""Shared journal style only. All plotting data are read from saved simulation CSVs."""
import argparse
import os
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager
from .config import ROOT
from .experiments import METHODS, paths
COLORS={'RA-HMASAC':'#225b91','Sim-MASAC':'#e58a2b','NoRep-HMASAC':'#44845c','TOU-Response':'#b04b50','Random':'#8876a4'}
MARKERS=dict(zip(METHODS,['o','s','^','D','v']))
LINES=dict(zip(METHODS,['-','--','-.',':','--']))
LABELS={'RA-HMASAC':'本文方法','Sim-MASAC':'同步更新方法','NoRep-HMASAC':'无信誉约束方法','TOU-Response':'分时电价响应','Random':'随机策略'}

def style():
    """中文采用随包附带的思源宋体风格字体；西文和数字采用衬线字体。"""
    bundled=ROOT/'fonts'/'NotoSerifSC-Regular.ttf'
    if not bundled.is_file():
        raise FileNotFoundError('缺少中文字体，请完整解压代码包并保留 fonts 文件夹。')
    font_manager.fontManager.addfont(str(bundled))
    chinese=font_manager.FontProperties(fname=str(bundled)).get_name()
    available={f.name for f in font_manager.fontManager.ttflist}
    latin=next((f for f in ['Times New Roman','STIXGeneral','DejaVu Serif'] if f in available),'DejaVu Serif')
    plt.rcParams.update({'font.family':[latin,chinese],'font.size':10,'axes.labelsize':10,
        'xtick.labelsize':9,'ytick.labelsize':9,'legend.fontsize':8.5,'axes.linewidth':.7,
        'lines.linewidth':1.5,'lines.markersize':4.5,'grid.linewidth':.45,'grid.linestyle':':',
        'grid.alpha':.6,'grid.color':'#b6b6b6','axes.axisbelow':True,'xtick.direction':'in','ytick.direction':'in',
        'xtick.top':True,'ytick.right':True,'pdf.fonttype':42,'ps.fonttype':42,'svg.fonttype':'path',
        'savefig.facecolor':'white','axes.unicode_minus':True,'mathtext.fontset':'stix',
        'axes.labelpad':5})

def axes(n=2,rows=1,height=3.1):
    """每个子图下方单独预留题注行，防止题注与横坐标或下一行子图重叠。"""
    style()
    fig=plt.figure(figsize=(7.2,height+0.50*rows),layout='constrained')
    outer=fig.add_gridspec(rows,n//rows)
    axs=[]
    for i in range(n):
        inner=outer[i//(n//rows),i%(n//rows)].subgridspec(2,1,height_ratios=[1,.12])
        ax=fig.add_subplot(inner[0]);ax.grid(True)
        caption=fig.add_subplot(inner[1]);caption.set_axis_off()
        ax._panel_caption_axis=caption
        axs.append(ax)
    return fig,np.asarray(axs)

def panel(ax,text):
    """子图编号和中文子图题均居中置于子图下方。"""
    ax._panel_caption_axis.text(.5,.45,text,ha='center',va='center',fontsize=10)

def legend(fig,axs,ncol=3):
    handles,labels=axs[0].get_legend_handles_labels()
    fig.legend(handles,labels,loc='outside upper center',ncol=ncol,frameon=False,columnspacing=1.3,handlelength=2.4)

def save(fig,mode,name):
    out=paths(mode)/'figures'
    for ext in ['pdf','svg','png']:
        target=out/f'{name}.{ext}'
        temporary=out/f'{name}.tmp.{ext}'
        fig.savefig(temporary,format=ext,dpi=600 if ext=='png' else 150,bbox_inches='tight',pad_inches=.04)
        if ext=='png':
            from PIL import Image
            with Image.open(temporary) as check: check.load()
        os.replace(temporary,target)
    plt.close(fig)

def boot_stats(df,column):
    """Crossed seed/day bootstrap; resample entire test days shared by all seeds.
    Nonlearned policies are collapsed across repeated seed labels before bootstrap.
    """
    if 'day' in df.columns:
        mat=df.pivot_table(index='seed',columns='day',values=column).to_numpy()
    else:
        mat=df.groupby('seed')[column].mean().to_numpy()[:,None]
    rng=np.random.default_rng(742);b=1500
    ix=rng.integers(mat.shape[0],size=(b,mat.shape[0])); iy=rng.integers(mat.shape[1],size=(b,mat.shape[1]))
    means=mat[ix[:,:,None],iy[:,None,:]].mean(axis=(1,2))
    mean=mat.mean();low,high=np.percentile(means,[2.5,97.5])
    return mean,max(0,mean-low),max(0,high-mean)

def curve(ax,df,x,col,method,percent=False):
    stats=[(v,*boot_stats(g,col)) for v,g in df[df.method==method].groupby(x)]
    a=np.asarray(stats);xx,mu,lo,hi=a.T
    ax.plot(xx,mu,label=LABELS[method],color=COLORS[method],marker=MARKERS[method],ls=LINES[method])
    ax.fill_between(xx,mu-lo,mu+hi,color=COLORS[method],alpha=.11,lw=0)

def cli(make):
    p=argparse.ArgumentParser();p.add_argument('--mode',choices=['smoke','verification','paper'],default='verification')
    a=p.parse_args();make(a.mode)
