# 源网荷储信誉感知层级 MASAC 完整实验代码 中文图表修订版

本代码依据所提供的论文实现源网荷储交易模型与层级多智能体学习，Word 补充以最新的 `20261021(2).docx` 为底稿。输入全部由公开在代码中的数学规则和随机种子生成，不需要下载真实数据集。图形参考两篇论文的白底、细网格、差异化标记与误差区间风格，并按中文论文用途修订：坐标轴、图例、子图题全部采用中文；“（a）”“（b）”等编号及子图题均置于各子图下方。计量单位保留规范单位符号。

**先看结果：** `outputs/verification/figures/` 已包含实际运行产生的 8 幅图，每幅都有 PDF、SVG 和 600 dpi PNG。`outputs/verification/data/` 保存对应 CSV，`models/` 保存实际训练的网络。已运行版本为 **80 回合 × 3 个训练种子**，是完整流程的数值验证，不能直接称为充分收敛或投稿终稿结果。完整预算 `paper` 为 1200 回合 × 5 个训练种子、30 个独立测试日，需自行运行并根据结果判断是否延长训练；程序不预设算法排名。

## 本次修订

本次调整图表语言、字体和排版，并补齐 Word 的中英文摘要、第 4 节实验、第 5 节结论；保留原有可编辑公式及两幅模型示意图。使用上次实际运行的同一批 CSV、模型与统计结果，不重新训练，也不改变曲线数值。随包包含完整训练、仿真、测试代码。请保留 `fonts/` 文件夹，无需另行联网下载中文字体。

## 1 Windows 与 Anaconda 操作

将整个压缩包解压到一个普通目录，例如 `D:\sgls_reputation_masac`。不要只复制单个绘图文件。打开 Anaconda Prompt，依次执行：

```bat
conda create -n sgls_masac python=3.11 -y
conda activate sgls_masac
cd /d D:\sgls_reputation_masac
python -m pip install -r requirements.txt
```

如果解压后有两层同名文件夹，进入含有 `run_all.py` 的那一层。无需 MATLAB、商业求解器或 GPU。默认使用 CPU 单线程，便于复现和核算开销。

**直接重画随包提供的八幅图，无需重新训练：**

```bat
python run_all.py --mode verification --plots-only
```

**独立生成某一幅图：**

```bat
python fig01_training.py --mode verification
python fig02_returns.py --mode verification
python fig03_dispatch.py --mode verification
python fig04_storage.py --mode verification
python fig05_renewables.py --mode verification
python fig06_reputation.py --mode verification
python fig07_deviations.py --mode verification
python fig08_scalability.py --mode verification
```

有缓存时直接读数据；若对应数据不存在，单图程序会先补齐依赖的训练或实验。每一个实验图都对应一个独立的 `.py` 文件，公共模块只负责共享模型、统计与绘图样式。

**从头运行完整预算实验：**

```bat
python run_all.py --mode paper
```

**先快速检查新环境：**

```bat
python run_all.py --mode smoke
python -m unittest discover -s tests -v
```

`smoke` 只检查执行路径，训练回合少于随机探索步数，不能用于学习性能评价。`verification`、`paper`、`smoke` 的输出分别保存，互不混用。

## 2 八幅实验图及论文位置

Word 中图 1 是系统模型、图 2 是算法框架。下面文件的 01—08 是**实验图序号**；接入论文时可依次编号为图 3—图 10。

| 文件 | 内容 | 对应正文 |
|---|---|---|
| `fig01_training.py` | 验证集运营商收益、申报出清修正随训练变化 | 4.1 / 4.3 |
| `fig02_returns.py` | 运营商利润、用户净效用、储能收益、社会福利 | 4.2 |
| `fig03_dispatch.py` | 代表日实际供需平衡、电压与线路负载 | 4.2 |
| `fig04_storage.py` | 各储能 SOC、独立充放电与终端约束 | 4.2 |
| `fig05_renewables.py` | 新能源出力变化下的收益与利用率 | 4.2 |
| `fig06_reputation.py` | 违约风险下未交付电量与承诺交易规模 | 4.3 |
| `fig07_deviations.py` | 有限策略集合内单边偏离收益、上层重新响应检验 | 4.3 |
| `fig08_scalability.py` | 随主体规模变化的实测更新开销与执行时延 | 4.4 |

图 3、4 使用预先固定的第一个训练种子和第一个测试日，未挑选最优轨迹。图 8 是架构开销测试，使用初始化网络及少量预热更新，**不是扩展规模下收敛性能比较**。时间是当前机器实际计时，不外推为其他机器时延。

## 3 文件功能

| 文件或目录 | 功能 |
|---|---|
| `run_all.py` | 训练、测试、数值校验、生成全部 8 幅图 |
| `sgls/config.py` | 全部实验参数、随机种子和三种预算 |
| `sgls/environment.py` | 仿真输入、信誉、SOC、约束出清、计量和个体结算 |
| `sgls/learner.py` | 独立 Actor、独立双 Critic、目标网络、回放池和两层更新 |
| `sgls/experiments.py` | 对比方法、训练、测试、参数扫描、偏离搜索、计时 |
| `sgls/plotting.py` | 参考论文风格、置信区间、PDF/SVG/PNG 导出 |
| `tests/` | 物理约束、收益核算、复现性和学习更新隔离测试 |
| `MODEL_NOTES.md` | 公式对应、额外实现约定与局限，写实验部分前必读 |
| `EXPERIMENT_PARAMETERS.md` | 可直接据此完善论文 4.1 的仿真假设与统计口径 |
| `manuscript/` | 完整 Word、原稿、依据 CSV 构建补充稿的脚本和构建报告 |
| `outputs/verification/validation.json` | 完整验证结果 |
| `outputs/verification/manifest.json` | 环境版本、数据来源、CSV 的 SHA-256 |

## 4 五种比较方法

- **RA-HMASAC**：信誉感知、下层多次更新、候选报价下重新生成条件响应。
- **Sim-MASAC**：仍按先报价后响应执行，但上下层按 1:1 更新，运营商更新固定回放中的下层动作；用于隔离层级响应建模的贡献，不冒称其他论文的原版算法。
- **NoRep-HMASAC**：其余结构保持一致，仅取消信誉对放电承诺量的限制，并重新训练。
- **TOU-Response**：公开的分时电价加价规则、式（17）的用户响应、阈值充放电规则。
- **Random**：有界随机申报，与其他方法使用同一物理出清模块。

全部方法采用同一用户效用、真实成交收益口径和物理约束。取消信誉不是取消电池或配网约束。学习基线使用相同环境交互回合，但层级方法有更多下层更新，训练成本需同时报告。

## 5 更改参数与重新运行

参数在 `sgls/config.py`；负荷、光伏、风电生成式在 `sgls/environment.py` 的 `reset()`。默认不需要外部 CSV。不要把参考论文的算法名称、性能数值或数据集搬进本稿。

修改数值参数、环境或学习算法后，应先将旧的对应输出目录改名备份，再重新运行。例如把 `outputs/paper` 改名为 `outputs/paper_backup`。`--plots-only` 明确只重画已有数据，不重新训练。改变配网容量、负荷范围或储能规模后可能无可行解，程序会报错，不能把不可行样本删掉后当作实验成功。

默认配网是公开列明参数的三节点径向近似模型，**不是标准 IEEE 33 节点或实际园区数据**。区块链在本代码中仅作本地计量与结算记录，不包含真实链部署或链上性能测试；这与正文将训练和物理校验置于链下的口径一致，但不能据此宣称实现了区块链系统。

## 6 如何用于论文

随包 Word 已依据实际执行的验证预算填写摘要与第 4 节，并明确记录储能负收益、方法差异较小及正偏离收益。正式投稿前应运行完整预算，检查 `validation.json`、训练曲线、不同随机种子以及偏离收益，再据新结果同步修改正文。不要直接填写“显著优于”“达到均衡”等尚未由结果支持的结论。图中误差区间来自实际运行数据，不手工制造或调整方法排序。若某些收益为负，应解释定价、能量损耗与终端要求，不能将其截成零。原稿没有参考文献表，本次未虚构文献；投稿前还需补齐真实引用并按目标期刊模板核对。

如需重新构建本版 Word，先执行 `python -m pip install -r requirements-docs.txt`，再执行 `python manuscript/build_manuscript.py`。脚本读取 `outputs/verification/`，部分文字说明仍对应当前实验设计；更改模型、训练预算或实验设置后，应同步修订脚本中的说明，不能只替换图表。Word 显示采用随包的 `fonts/NotoSerifSC-Regular.ttf`，建议在本机安装该字体。

插入 Word 推荐矢量 SVG；LaTeX 推荐 PDF；PNG 适用于预览。每幅图大小、字号、线宽和颜色在 `sgls/plotting.py` 集中控制。图内说明已全部中文化，子图题在下方。中文采用随包附带的宋体风格字体，英文单位与数字采用衬线字体；PDF 嵌入字体，SVG 将文字转为矢量轮廓，避免换电脑后缺字。论文总图题见 `中文图表使用说明.md`，在 Word/LaTeX 中置于整幅图下方。
