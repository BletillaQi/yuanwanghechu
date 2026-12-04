"""依据已保存 CSV 补齐论文；保留源文档原生公式与图1、图2。
依赖：python-docx、lxml、pandas。运行位置不限。
"""
from pathlib import Path
from copy import deepcopy
import json, hashlib, os
import pandas as pd
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
OUT=ROOT/'outputs'/'verification'
DATA=OUT/'data'
SOURCE=HERE/'source_manuscript.docx'
TARGET=HERE/'源网荷储论文_中文图表与实验完整版.docx'
doc=Document(SOURCE)
M='http://schemas.openxmlformats.org/officeDocument/2006/math'
W='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
ns={'m':M,'w':W}
original_math_count=len(doc._element.xpath('.//m:oMath'))

# 以真实数据计算汇总数字，避免手工改动图表结果后正文未同步。
means=pd.read_csv(DATA/'evaluation.csv').groupby('method').mean(numeric_only=True)
risk=pd.read_csv(DATA/'risk_sweep.csv').groupby(['method','failure_scale']).mean(numeric_only=True)
dev=pd.read_csv(DATA/'deviations.csv').groupby('method').mean(numeric_only=True)
scale=pd.read_csv(DATA/'scalability.csv')
shortfall_reduction=100*(1-risk.loc[('RA-HMASAC',2.),'shortfall']/risk.loc[('NoRep-HMASAC',2.),'shortfall'])
commit_reduction=100*(1-risk.loc[('RA-HMASAC',2.),'contract_discharge']/risk.loc[('NoRep-HMASAC',2.),'contract_discharge'])
leader_reduction=100*(1-dev.loc['RA-HMASAC','leader_gain']/dev.loc['Sim-MASAC','leader_gain'])


def font(run,size=10.5,bold=None):
    run.font.name='Times New Roman';run.font.size=Pt(size);run.font.color.rgb=RGBColor(0,0,0)
    run._element.get_or_add_rPr().get_or_add_rFonts().set(qn('w:eastAsia'),'Noto Serif SC')
    if bold is not None:run.bold=bold


def replace_plain(p,text,bold_prefix=None):
    p.clear();r=p.add_run(text);font(r)
    if bold_prefix and text.startswith(bold_prefix):
        p.clear();font(p.add_run(bold_prefix),bold=True);font(p.add_run(text[len(bold_prefix):]))


# 完整中英文摘要；原英文摘要中的中文占位内容同步移除。
abstract=(
'摘　要：针对电力运营商集中定价与用户、独立储能商自主响应之间的层级关系，研究考虑履约信誉的源网荷储多时隙交易问题。'
'建立包含用户效用、储能能量演化、配电网约束与实际成交结算的统一模型，通过主观逻辑将历史履约证据映射为储能可承诺电量；'
'以运营商为唯一领导者，将用户及储能商的共享约束非合作响应与上层定价构成Stackelberg博弈。'
'设计集中训练、分散执行的层级多智能体软演员—评论家方法，在上层候选报价下重新生成跟随者响应，并结合储能可行动作映射、终端能量恢复和受约束出清获得可执行交易。'
f'基于合成负荷、新能源与履约场景的实验显示，在履约失败概率放大至基准的2倍时，相较无信誉约束方法，未交付电量降低{shortfall_reduction:.2f}%，放电承诺量同时减少{commit_reduction:.2f}%；'
'用户规模由5增至20时，策略推理与出清的日内中位耗时均值由1.64 ms增至4.11 ms。'
'测试交易均满足设定的供需平衡、网络及储能约束，但有限训练预算下仍存在储能负收益和正的单边偏离收益，表明交易物理可行性、参与者收益与近似均衡需要分别评价。')
replace_plain(doc.paragraphs[1],abstract,'摘　要：')
english=(
'Abstract: This paper studies multi-period source-grid-load-storage trading in which one electricity operator announces prices and heterogeneous users and independent storage providers respond autonomously. '
'A unified model incorporates consumer utility, storage energy dynamics, distribution-network constraints, and metered settlement. Subjective logic converts verified delivery evidence into reputation-dependent commitment bounds. '
'The operator is modeled as the sole Stackelberg leader, while users and storage providers form a noncooperative follower game with shared constraints. '
'A hierarchical multi-agent soft actor-critic method is developed under centralized training and decentralized execution. '
'Follower responses are regenerated for candidate leader announcements, and feasible storage-action mappings, terminal-energy recovery, and constrained clearing determine executable trades. '
f'In synthetic experiments with delivery-failure probabilities doubled, the reputation-aware method reduces undelivered energy by {shortfall_reduction:.2f}% relative to its no-reputation counterpart, accompanied by a {commit_reduction:.2f}% reduction in discharge commitments. '
'When the number of users increases from 5 to 20, the seed-averaged within-day median time for policy inference and clearing increases from 1.64 to 4.11 ms. '
'All tested transactions satisfy the modeled balance, network, and storage constraints. Negative storage returns and positive unilateral deviation gains remain under the finite training budget, highlighting the distinction between physical feasibility, participant profitability, and approximate equilibrium.')
replace_plain(doc.paragraphs[4],english,'Abstract:')
kw=doc.paragraphs[4].insert_paragraph_before('')
# Move the new English keyword paragraph to directly follow the abstract.
kw._p.getparent().remove(kw._p);doc.paragraphs[4]._p.addnext(kw._p)
kw.style='Body Text';replace_plain(kw,'Keywords: source-grid-load-storage; electricity trading; Stackelberg game; reputation; multi-agent reinforcement learning','Keywords:')

# 原公式及行内数学保留，仅对与归一化策略概率对应的文字作局部修订。
for p in doc.paragraphs:
    if '线性缩放的变换修正' in p.text:
        for t in p._p.xpath('.//w:t'):
            if t.text and '及线性缩放的变换修正' in t.text:
                t.text=t.text.replace('及线性缩放的变换修正','变换的雅可比修正')
        font(p.add_run('策略熵在归一化申报动作空间计算；物理动作缩放及出清映射用于确定可执行成交量，不将其视为成交量概率密度的可逆变换。'))

# 将旧实验小节和结论占位段替换为完整正文。
start=next(p for p in doc.paragraphs if p.text.strip()=='4 仿真实验与性能分析')
body=doc._element.body
started=False
for e in list(body):
    if e is start._p:started=True
    if started and e.tag!=qn('w:sectPr'):body.remove(e)

# 正文样式沿用A4和原有页边距；公式仍为可编辑OMML。
for name in ['Normal','Body Text','First Paragraph']:
    s=doc.styles[name];s.font.name='Times New Roman';s.font.size=Pt(10.5);s.font.color.rgb=RGBColor(0,0,0)
    s._element.get_or_add_rPr().get_or_add_rFonts().set(qn('w:eastAsia'),'Noto Serif SC')
    s.paragraph_format.line_spacing=1.25
    s.paragraph_format.space_after=Pt(3)
for name in ['Heading 1','Heading 2','Heading 3']:
    s=doc.styles[name];s.font.color.rgb=RGBColor(0,0,0);s.font.bold=True
    s._element.get_or_add_rPr().get_or_add_rFonts().set(qn('w:eastAsia'),'Noto Serif SC')
    s.paragraph_format.keep_with_next=True
for s in doc.sections:
    s.page_width=Inches(8.268);s.page_height=Inches(11.693)
width=doc.sections[0].page_width-doc.sections[0].left_margin-doc.sections[0].right_margin


def para(text,style='Body Text'):
    p=doc.add_paragraph(style=style);font(p.add_run(text))
    p.paragraph_format.first_line_indent=Pt(21)
    p.paragraph_format.widow_control=True
    p.paragraph_format.keep_together=False
    return p


def heading(text,level=2):
    p=doc.add_paragraph(text,style=f'Heading {level}');p.paragraph_format.first_line_indent=Pt(0)
    for r in p.runs:font(r,12 if level==1 else 11,bold=True)
    return p


def caption(text):
    p=doc.add_paragraph(style='Image Caption');p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.first_line_indent=Pt(0);p.paragraph_format.space_before=Pt(3);p.paragraph_format.space_after=Pt(7)
    p.paragraph_format.keep_together=True
    font(p.add_run(text),10)
    return p


def figure(file,title):
    p=doc.add_paragraph();p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.first_line_indent=Pt(0);p.paragraph_format.line_spacing=1
    p.paragraph_format.keep_with_next=True;p.paragraph_format.space_before=Pt(5);p.paragraph_format.space_after=Pt(0)
    p.add_run().add_picture(str(OUT/'figures'/file),width=width)
    caption(title)


def table(title,heads,rows,colwidths=None):
    p=caption(title);p.paragraph_format.keep_with_next=True;p.paragraph_format.space_after=Pt(3)
    t=doc.add_table(rows=1,cols=len(heads));t.alignment=WD_TABLE_ALIGNMENT.CENTER;t.autofit=False
    if colwidths is None:colwidths=[1/len(heads)]*len(heads)
    for j,w in enumerate(colwidths):t.columns[j].width=int(width*w)
    for j,x in enumerate(heads):t.rows[0].cells[j].text=x
    for row in rows:
        cells=t.add_row().cells
        for j,x in enumerate(row):cells[j].text=str(x)
    border=OxmlElement('w:tblBorders')
    for n in ['top','left','bottom','right','insideH','insideV']:
        e=OxmlElement('w:'+n);e.set(qn('w:val'),'single');e.set(qn('w:sz'),'4');e.set(qn('w:color'),'D9D9D9');border.append(e)
    t._tbl.tblPr.append(border)
    for i,row in enumerate(t.rows):
        trpr=row._tr.get_or_add_trPr();trpr.append(OxmlElement('w:cantSplit'))
        if i==0:trpr.append(OxmlElement('w:tblHeader'))
        for j,cell in enumerate(row.cells):
            cell.width=int(width*colwidths[j]);cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
            pr=cell._tc.get_or_add_tcPr();marg=OxmlElement('w:tcMar')
            for edge in ['top','bottom','left','right']:
                x=OxmlElement('w:'+edge);x.set(qn('w:w'),'55' if edge in ['top','bottom'] else '70');x.set(qn('w:type'),'dxa');marg.append(x)
            pr.append(marg)
            if i==0:
                shade=OxmlElement('w:shd');shade.set(qn('w:fill'),'EDEDED');pr.append(shade)
            for p in cell.paragraphs:
                p.paragraph_format.first_line_indent=Pt(0);p.paragraph_format.line_spacing=1.1;p.paragraph_format.space_after=Pt(1)
                p.alignment=WD_ALIGN_PARAGRAPH.CENTER if len(heads)>2 or i==0 else WD_ALIGN_PARAGRAPH.LEFT
                for r in p.runs:font(r,9.5,bold=i==0)
    return t

h=heading('4 仿真实验与性能分析',1);h.paragraph_format.page_break_before=True
heading('4.1 仿真环境与参数设置')
para('采用Python与PyTorch构建源网荷储交易仿真环境，以合成负荷、新能源出力和已核验履约事件驱动训练及测试。基准系统由1个电力运营商、5个异质用户和3个独立储能商组成，交易周期为24 h，时隙长度为1 h。实验运行于Linux环境和AMD EPYC 9V74处理器，采用CPU单线程计算；Python、PyTorch和NumPy版本分别为3.12.14、2.14.1和2.3.5。以下结果对应实际执行的80回合训练，不将代码中可配置的更大训练预算作为已完成实验报告。')
para('用户基准电量依次为17、21、25、29和17 kW·h。第1、3、5个用户采用居民型早晚双峰曲线，第2、4个用户采用商业型日间单峰曲线。居民曲线由常数项0.68、中心位于8 h和19 h的高斯峰组成，两峰幅度分别为0.25和0.56、宽度参数分别为2.8 h和3.8 h；商业曲线由常数项0.63和中心位于13 h的高斯峰组成，峰幅为0.55、宽度参数为5.8 h。居民曲线分别循环平移−1、1和0个时隙，以形成用户差异。各用户再叠加标准差为0.12的零均值高斯乘性扰动，将曲线因子限制在[0.4,1.55]后乘以其基准电量。最低成交用电量为当时基础需求的62%。')
para('光伏采用6—18 h的非负半正弦出力，峰值为85 kW·h/时隙；风电采用均值23 kW·h/时隙、相对振幅30%、相位提前3 h的日周期正弦曲线。两类出力之和叠加标准差0.12的高斯乘性扰动，并将负值截为0。新能源敏感性实验仅对该合成供给乘以指定倍数。全部输入由给定生成规则与随机种子产生，不使用真实园区或标准测试数据集。主要物理与市场参数见表2。')
table('表2 仿真物理参数与市场参数',['参数','取值或设置'],[
('交易周期与时隙','24 h；1 h'),('用户及储能商数量','5个用户；3个储能商'),
('用户基准电量','17、21、25、29、17 kW·h'),('用户偏好参数','a依次为1.65、1.73、1.81、1.65、1.73；b为0.276除以对应基准电量；c依次为0.045、0.055、0.065、0.045、0.055'),
('最低用电量比例','基础用电需求的62%'),('储能额定容量','70、85、100 kW·h'),('充电与放电功率上限','16、19、22 kW'),
('充电与放电效率','均为0.94'),('荷电状态范围','15%—100%；初始50%；终端不低于50%'),('单位吞吐退化成本','0.025、0.033、0.041元/(kW·h)'),
('零售与储能采购电价范围','分别为[0.35,1.20]、[0.20,1.00]元/(kW·h)'),('上级电网购电价','谷时0.30；平时0.62；17—21 h峰时0.95元/(kW·h)'),
('新能源采购价格','0.22元/(kW·h)'),('运营成本系数','用户成交量与储能充电量之和乘以0.006元/(kW·h)'),
('信誉先验与准入门限','先验权重2；基础率0.75；门限0.35'),('证据更新与不确定度折减','每时隙证据保留率0.98；不确定度折减系数0.25'),
('历史履约证据','每个储能商20条独立合成记录'),('责任失败概率','0.02、0.10、0.32'),('失败时实际交付比例','[0.2,0.7]内均匀采样'),
('线路容量与上级网容量','线路150、105、70 kW；上级网180 kW·h/时隙'),('电压范围','0.95—1.05标幺值')],[.32,.68])
para('配电网采用含3个非平衡节点的径向线性灵敏度模型。用户和储能商按其序号对3取模分配至节点，新能源按0.25、0.45和0.30的比例分配。矩阵H的三行分别为(−1,−1,−1)、(0,−1,−1)和(0,0,−1)；矩阵B的三行分别为(1,1,1)、(1,2,2)和(1,2,3)，再统一乘以0.00010标幺值/kW。该网络用于验证所建线性约束，不等同于标准IEEE馈线或完整交流潮流模型。')
para('出清先固定有符号储能动作所对应的充放电模式，再求解归一化申报调整平方和最小的二次投影。用户和储能调整权重均为1；对新能源利用加入权重10⁻⁵的归一化偏差平方项，以明确数值选择规则。采用SLSQP求解并重新检查全部约束，求解失败的交易不记为可行样本。终端能量使用后向可达下界处理：剩余时隙可按最大功率补入的能量从终端目标中扣除，得到当前必须保留的最低能量；必要充电量计入运营商受理容量下界。该处理是对单设备动作映射的补充，不以期末直接改写SOC替代充电。')
para('履约事件在合同确认后发生；备用出清同时检查储能完全未交付时的上级网与线路可行性，实际交付不足由上级电网补购，并按当时购电价格结算。所有参与者按实际成交量获得收益，不另加模型外的违约罚款。合成失败事件均约定为经核验、应由储能商承担责任的事件；未发生放电合同的时隙不新增成功证据。未单独核算备用容量采购费，亦未部署真实区块链或测量链上执行开销。')
para('各智能体配置独立Actor及双Critic，隐藏层宽度均为64，激活函数为ReLU。运营商先输出公告，跟随者再基于自身观测和当前公告生成申报；集中Critic仅在训练阶段读取联合观测与动作。训练超参数见表3。为平衡主体收益量级，运营商、用户和储能商的基础奖励分别除以50、25和10，再扣除系数0.5的归一化出清修正平方项。曲线及表格仍采用未缩放的货币收益；熵正则在归一化申报空间计算，并保留tanh变换的雅可比修正。')
table('表3 学习超参数与评价设置',['项目','取值或方法'],[
('Actor和Critic结构','两层隐藏层，各64个神经元；各主体参数独立'),('优化器与学习率','Adam；3×10⁻⁴'),('折扣因子与目标网络软更新系数','0.98；0.01'),
('固定熵温度','0.03'),('回放池容量与批大小','50 000；64'),('探索与更新频率','前192时隙随机探索；每4时隙执行一次更新周期'),
('上下层更新比例','本文方法及无信誉方法为2∶1；同步更新方法为1∶1'),('每种学习方法训练预算','80回合；种子11、23、37'),
('验证集与测试集','2个固定验证日；6个独立测试日'),('统计区间','1 500次交叉bootstrap重采样的95%百分位区间'),
('新能源供给倍数','0.50、0.75、1.00、1.25、1.50'),('履约失败概率倍数','0、0.5、1.0、1.5、2.0')],[.40,.60])
para('对比包括同步更新方法、无信誉约束方法、分时电价响应和随机策略。同步更新方法保留先报价后响应的执行顺序，但上下层按1∶1更新，运营商更新时固定回放中的下层动作；无信誉约束方法仅取消放电承诺的信誉折减并重新训练。分时电价响应采用上级网电价加0.19元/(kW·h)的零售价、减0.02元/(kW·h)的储能采购价，均截断至允许区间；用户按式（17）响应，储能在高、低电价时段按固定阈值放电或充电。随机策略在有界归一化动作空间均匀申报。全部方法调用相同物理出清模块。学习方法具有相同环境交互预算，但层级方法更新次数更多，不能将两者视为相同计算预算。')
para('训练、验证和测试场景使用分离的随机数种子；同一实验中的不同方法使用相同天气、负荷与责任事件随机数，以便配对比较。每个训练种子的最后一回合模型用于测试，不按测试结果挑选最佳模型。基础实验、新能源扫描和风险扫描分别形成90、450和360条日级结果，共900条记录；其中包含共同场景和非学习基线的重复记录，不将其视为900个独立样本。统计时按训练种子和完整测试日交叉重采样，避免将逐时隙值当作独立试验。规模计时采用实测分位数，其阴影不作置信区间解释。')

heading('4.2 交易收益与供需匹配性能')
para('图3给出固定验证集上的训练过程。三种学习方法的运营商日利润在前期探索结束后明显上升，并在约30回合后趋于平缓。第80回合时，本文方法、同步更新方法和无信誉约束方法的验证利润均约为1 837元/日，差异较小。与利润曲线同时观察，平均归一化出清修正量并未随训练降至0，而是在约0.029附近保持稳定。这说明奖励改善不能等同于申报完全可执行，也不能据利润曲线趋平直接判定下层响应已达到均衡。')
figure('fig01_training.png','图3 不同方法的训练过程与出清修正比较')
para('图4和表4按运营商、用户、储能商及社会福利分别统计收益，避免将不同主体视为同一目标。本文方法的运营商日利润为1 842.03元，而同步更新方法为1 841.34元，平均差异约0.04%；这一量级不足以据均值作出显著性优势判断。分时电价响应的运营商利润为865.79元，但用户总净效用和社会福利更高。该现象与运营商利润最大化的上层目标一致，表明提高运营商收入与提高系统总福利并非同一评价标准。')
figure('fig02_returns.png','图4 不同方法下各交易主体收益与社会福利比较')
methodnames={'RA-HMASAC':'本文方法','Sim-MASAC':'同步更新方法','NoRep-HMASAC':'无信誉约束方法','TOU-Response':'分时电价响应','Random':'随机策略'}
rows=[]
for m in methodnames:
    r=means.loc[m];rows.append([methodnames[m]]+[f'{r[k]:.2f}' for k in ['operator_profit','user_utility','storage_profit','social_welfare']])
table('表4 独立测试场景的日收益均值 单位为元',['方法','运营商利润','用户总净效用','储能总利润','社会福利'],rows,[.23,.185,.205,.185,.195])
para('本文方法的用户总净效用为878.28元/日，储能商总利润为−85.19元/日。当前储能收益仍为负，不能解释为已经实现各主体共同获益。社会福利按个体收益之和核算，用户与储能向运营商支付的内部电费相互抵消，剩余项为用户用电价值扣除调节成本、外部购电费用、储能退化成本和运营成本。当前模型尚未加入储能商的退出选择或最低参与收益约束，因此物理可行并不保证个体理性。')
para('图5选取预先固定的第一个训练种子及第一个独立测试日，展示实际成交电量与配电网运行状态，不额外挑选收益最大的日轨迹。新能源、上级网购电和储能放电之和，与用户实际用电及储能充电之和一致。对全部900条日级结果对应的时隙检查，供需平衡最大绝对残差为2.85×10⁻¹⁴ kW·h以内，最低电压不低于0.9724标幺值、最高电压不高于1.0051标幺值，最大线路负载率为92.23%以内，未出现已成交需求未供给或终端能量不足。上述结论仅针对本实验设定的线性网络与样本范围。')
figure('fig03_dispatch.png','图5 典型日供需平衡与配电网运行约束')
para('图6进一步给出各储能商的荷电状态与充放电量。各设备均未同时充放电，SOC保持在15%—100%内，期末恢复至不低于50%。典型日中可观察到前期放电、后期为终端约束补充能量的行为。由于充放电存在效率损耗和退化成本，且期末充电支出可能高于前期放电收入，这种轨迹与储能负收益相一致。它揭示了当前有限预算下跨时隙储能策略的不足，而不是支持将终端可行性等同于经济最优性。')
figure('fig04_storage.png','图6 独立储能商的荷电状态与充放电计划')
para('图7考察新能源供给从基准的0.5倍增至1.5倍时的变化，各点均使用原训练策略进行测试。本文方法的运营商利润由1 646.41元/日增至1 946.00元/日，原因之一是低价新能源替代了部分上级网购电；与此同时，新能源利用率由100.00%降至82.78%。在负荷需求、储能受理上限与设备容量不随新能源同步增加时，供给扩大可能增加富余电量，故“利润上升”不意味着“利用率同步上升”。在1.5倍供给下，无信誉约束方法的利用率为81.98%，与本文方法相差约0.80个百分点，同步更新方法则为82.74%；几种学习方法的差距仍较小。')
figure('fig05_renewables.png','图7 新能源供给变化对交易利润与消纳率的影响')

heading('4.3 信誉约束与层级求解效果')
para('图8将储能责任失败概率乘以0至2的系数，比较未交付合同电量与放电承诺规模。低风险时，各方法的未交付电量较少，信誉约束的直接作用有限；高风险时，信誉下降会压缩可申报放电量，因而同时改变风险暴露和交易参与规模。相同风险系数下沿用共同随机数，但各策略所形成的合同及后续信誉仍可能不同，不能仅凭单一测试日判断信誉机制的普遍收益。')
figure('fig06_reputation.png','图8 履约风险对未交付电量与交易参与规模的影响')
para(f'当风险系数为2时，本文方法的未交付电量为13.24 kW·h/日，无信誉约束方法为26.79 kW·h/日，前者相对降低{shortfall_reduction:.2f}%。与此同时，放电承诺量由110.68 kW·h/日降至76.13 kW·h/日，减少{commit_reduction:.2f}%。因此，该场景中的风险下降部分来自限制高风险主体的承诺规模，不能表述为在保持相同成交规模的前提下提高了履约能力。基准风险下，两种方法的未交付量接近；基础测试集中本文方法的未交付均值还略高于无信誉方法。信誉约束的效果需要结合风险水平、初始证据和实际交易量解释，不呈现所有条件下一致的单调优势。')
para('为检验学习策略的稳定性，图9采用有限候选策略偏离，而不将训练奖励曲线作为均衡证明。跟随者检验中，每次仅对一个主体的日内归一化动作统一增加或减少0.35，其他主体的策略参数保持不变，状态变化后仍执行其原策略；5个用户与3个储能商共形成16个候选。该检验固定的是其他主体策略，不是整个周期其他主体的开环动作序列，因而是出清诱导动态交互下的有限策略诊断，不能替代式（21）的完整共享约束最佳响应求解。')
para('上层检验对3个公告分量分别施加±0.25的偏移，共6个候选。每个候选及基准公告均从相同的零偏移初始化，重新执行一轮下层逐主体坐标响应搜索；每个跟随者测试±0.35偏移并按自身累计收益选取。该过程固定了近似响应的选择规则，但一轮坐标搜索不等于求得严格最优响应。测试使用独立的固定日场景，报告3个训练种子的结果。')
figure('fig07_deviations.png','图9 有限策略集合内的单边偏离收益比较')
para(f'本文方法的最大被测跟随者改进收益均值为5.76元/日，同步更新方法为5.73元/日；两者接近，且均大于0。重新求解有限下层响应后，上层改进收益均值分别为21.22和23.57元/日，本文方法减少约{leader_reduction:.2f}%。这一结果说明在所测候选集合内，响应感知更新降低了上层策略的可改进程度，但不能证明全局Stackelberg均衡，也不能说明跟随者已经不存在获利偏离。图中误差范围反映有限训练种子差异，不能代替对候选空间覆盖程度的分析。')

heading('4.4 训练开销与规模扩展')
para('将用户数依次设置为5、10、15和20，储能商数量相应设置为3、6、9和12。为保持系统量级可比，新能源供给、线路容量和上级网容量按用户数相对5的比例缩放，电压灵敏度按相反比例缩放。该设置用于合成网络的计算开销评价，不将网络扩容规则视为真实配电网改造方案。规模测试使用对应规模的初始化网络，经3次更新预热后记录12个更新周期；在线执行包括各Actor前向推理和物理出清。这里没有针对各规模完成充分策略训练，因此不由计时结果推断大规模经济性能保持不变。')
figure('fig08_scalability.png','图10 不同用户规模下的训练与执行开销')
rows=[]
for n,g in scale.groupby('users'):
    ps=g.groupby('seed')[['decision_ms','decision_p95_ms']].first()
    rows.append([str(n),str(int(g.storage.iloc[0])),f'{g.update_ms.median():.2f}',f'{ps.decision_ms.mean():.2f}',f'{ps.decision_p95_ms.mean():.2f}'])
table('表5 不同主体规模下的实测计算开销',['用户数','储能商数','更新周期中位耗时/ms','决策中位耗时均值/ms','决策95百分位耗时均值/ms'],rows,[.12,.14,.25,.24,.25])
para('如图10和表5所示，用户数由5增加至20时，训练更新周期的中位耗时由28.27 ms增加至131.47 ms；策略推理与出清的日内中位耗时均值由1.64 ms增加至4.11 ms。对应的日内95百分位耗时均值由2.61 ms增加至8.03 ms。集中Critic的输入维度及独立网络数量同时随主体数增加，因此训练计算增长快于单次在线执行耗时。计时会受求解器迭代数、共享运行资源和机器环境影响，不以某两个相邻规模的短时波动解释理论复杂度。')
para('基准规模下，每个训练种子的完整80回合运行时间均值分别为：本文方法21.03 s、无信誉约束方法18.77 s、同步更新方法15.19 s；这些时间包含训练中的固定验证集推理。本文方法和无信誉方法累计执行1 299次主体层级更新，同步更新方法为866次。该差异说明比较最终收益时应同时报告交互预算和计算预算，不能只将更多下层更新带来的变化归因于网络结构。图10所示的单次更新周期耗时与完整训练墙钟时间是不同指标。')

heading('5 结论',1)
para('本文围绕运营商先报价、用户及独立储能商后响应的源网荷储交易过程，建立了包含信誉承诺约束、储能跨时隙能量演化与配电网可行性的层级博弈模型，并设计响应感知的多智能体软演员—评论家求解方法。通过区分策略申报、出清成交和实际计量结算，统一了个体收益与物理状态更新口径；通过可行动作映射、终端能量恢复和出清校验，实现了当前仿真场景中的可执行交易。')
para(f'基于合成输入的实验显示，测试交易均满足所设置的供需平衡、电压、线路容量和储能能量约束。在高履约风险场景下，相较取消信誉约束，未交付电量下降{shortfall_reduction:.2f}%，但放电承诺量也减少{commit_reduction:.2f}%，体现出信誉筛选在风险暴露与交易规模之间的权衡。用户数从5增加至20时，策略推理与出清的日内中位耗时均值从1.64 ms增加至4.11 ms，为该实现的在线计算开销提供了量化依据。')
para('当前结果同时表明，物理约束满足、收益曲线趋稳和博弈均衡是不同层次的结论。几种学习方法在运营商收益上的差距较小，储能商仍存在负收益，有限候选偏离仍可获得正收益改善，因此不能据此宣称已取得严格均衡或各主体共同获益。后续需要在更充分的训练与独立场景下评价策略稳定性，引入储能参与收益或退出约束，扩大可行偏离搜索空间，并结合更复杂配电网及交流潮流校验研究模型的适用范围。')

# 修复源文档中直接写在数学文本内的花括号，转换为原生定界符。
# 仅改变OMML表示，不改变集合元素或公式内容。
def clone_run(node,text):
    r=deepcopy(node)
    t=r.find(qn('m:t'))
    if t is None:t=OxmlElement('m:t');r.append(t)
    t.text=text
    return r

brace_repairs=0
for parent in list(doc._element.iter())[::-1]:
    if not parent.tag.startswith('{'+M+'}'):continue
    again=True
    while again:
        again=False;children=list(parent);startidx=None
        for i,c in enumerate(children):
            if c.tag!=qn('m:r'):continue
            t=c.find(qn('m:t'));text=t.text if t is not None else ''
            if '{' in (text or ''):startidx=i;break
        if startidx is None:break
        endidx=None
        for j in range(startidx+1,len(children)):
            c=children[j]
            if c.tag==qn('m:r'):
                t=c.find(qn('m:t'))
                if t is not None and '}' in (t.text or ''):endidx=j;break
        if endidx is None:break
        first=children[startidx];last=children[endidx]
        a,b=first.find(qn('m:t')).text.split('{',1)
        c,d=last.find(qn('m:t')).text.split('}',1)
        delim=OxmlElement('m:d');pr=OxmlElement('m:dPr')
        beg=OxmlElement('m:begChr');beg.set(qn('m:val'),'{');pr.append(beg)
        end=OxmlElement('m:endChr');end.set(qn('m:val'),'}');pr.append(end);delim.append(pr)
        content=OxmlElement('m:e')
        if b:content.append(clone_run(first,b))
        for item in children[startidx+1:endidx]:content.append(deepcopy(item))
        if c:content.append(clone_run(last,c))
        delim.append(content)
        for item in children[startidx:endidx+1]:parent.remove(item)
        insert=startidx
        if a:parent.insert(insert,clone_run(first,a));insert+=1
        parent.insert(insert,delim);insert+=1
        if d:parent.insert(insert,clone_run(last,d))
        brace_repairs+=1;again=True

# 标题与图注层级统一，原有图1、图2及公式保留。
p=doc.paragraphs[0];p.style='Title';p.alignment=WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.first_line_indent=Pt(0);p.paragraph_format.space_after=Pt(12)
for r in p.runs:font(r,15,bold=True)
for p in doc.paragraphs:
    if p.text.startswith('Reputation-Aware Hierarchical'):
        p.alignment=WD_ALIGN_PARAGRAPH.CENTER;p.paragraph_format.first_line_indent=Pt(0)
        for r in p.runs:font(r,11,bold=True)
    if p.style.name=='Image Caption':
        p.alignment=WD_ALIGN_PARAGRAPH.CENTER;p.paragraph_format.first_line_indent=Pt(0)
    for b in p._p.xpath('.//w:lastRenderedPageBreak'):b.getparent().remove(b)
assert len(doc._element.xpath('.//m:oMath'))==original_math_count,'原生公式数量变化'
assert len(doc.inline_shapes)==10,'应保留2幅原图并新增8幅实验图'
assert '。。。。。' not in '\n'.join(p.text for p in doc.paragraphs)
assert '仿真结果表明。。' not in '\n'.join(p.text for p in doc.paragraphs)
# 以原子替换保存，避免读到未写完的ZIP容器。
tmp=TARGET.with_suffix('.tmp.docx');doc.save(tmp)
with tmp.open('rb') as f:os.fsync(f.fileno())
os.replace(tmp,TARGET)
report={'source':SOURCE.name,'output':TARGET.name,'native_math_objects':original_math_count,
        'preserved_source_figures':2,'added_experimental_figures':8,'brace_repairs':brace_repairs,
        'experimental_data':'outputs/verification/data','training_episodes':80,'training_seeds':[11,23,37],
        'high_risk_shortfall_reduction_pct':shortfall_reduction,'high_risk_commitment_reduction_pct':commit_reduction,
        'leader_tested_gain_reduction_pct':leader_reduction}
(HERE/'document_build_report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print(json.dumps(report,ensure_ascii=False))
