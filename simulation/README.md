# 课题二 · 场景政策与主体博弈

课题一的年度效能核算、流式输入和工作簿上传见 [课题一接口](TOPIC1.md)。

## 当前页面的五类政策输入

六类场景页面使用资产政策模型：`evaluate_scene(scene_id, scene, {"model":"asset-policy","name":"方案","source":"手动配置","tools":[],"values":{...五类参数...}})`。HTTP 仍为 `POST /api/scenes/{sceneId}/policy-runs`，读取该场景的 market-context 文档。政策数值与枚举名称直接对应原页面，完整工作区参数保存到 workspacePolicy 以供追溯。

scene 使用 `asset_template.json`，只提供资产、负荷、出力与成本数据，不提供每个策略组合的收益。模板中的 null 必须填写。原始数据验证后，`asset_policy.py` 自动构建策略组合及运行 LP，计算收益，再调用有限策略求解器。输出继续使用 strategic 结果结构，增加 selected.operation、excluded、appliedPolicy、evaluationYears 和 inputMapping。旧收益表与 VPP 调用仍兼容，旧历史记录可查看。

需要直接运行时，使用 `asset_examples.json` 中对应 sceneId 的 `scene` 和 `policy`。六份样例均为明确标注的合成数据，每份含完整 24 小时资产、负荷和价格，配套政策已通过基准与方案的可行性检查。页面“下载可运行样例”导出该 `scene` 为可直接导入的 JSON；“下载空白模板”继续导出待填表。导入后在原政策页点击“填入配套样例政策”再运行。下载和导入均不自动覆盖用户政策，样例及其结果仅用于演示当前模型流程。

功率 MW、电量 MWh、基础价格元/MWh、成本元，前端元/kWh 价格由计算层乘 1000。约束无可行组合时返回 422。代表时段必须折算为 8760 小时，基准和候选共用候选规划年限。五类参数的逐项计算方法及物理范围见[当前工作流](../docs/PLATFORM_POLICY_WORKFLOW.md)。N-1 仅供需容量筛查，未做 AC 潮流。以下说明中的 VPP 权重与收益表属于兼容接口。

## 兼容模型

课题四六类内置场景及课题三推荐方案均使用按 sceneId 分派的业务接口。虚拟电厂沿用论文日内市场模型；其他五类使用外部收益表与政策结算驱动的有限策略博弈，求解全部纯策略均衡。缺少收益输入时要求先配置数据。以下日内说明针对虚拟电厂。每次提交一个场景和一项政策，返回 24 个小时的行动、交付与结算。多方案比较时重复使用相同场景。模型版本 ra-hmasac-seed11-v1 使用论文验证配置中的 5 个用户、3 台储能及一个运营商。

## 运行

先按[后端启动说明](../backend/README.md)配置 PostgreSQL 和管理员，再从平台根目录在 Windows PowerShell 中执行以下命令。Go 后端首次推演时启动本地 Python 工作进程并载入权重，后续调用复用进程，每个方案独立初始化市场。

```powershell
python -m venv simulation/.venv
.\simulation\.venv\Scripts\python.exe -m pip install -r simulation/requirements.txt
cd backend
go run ./cmd/server
```

在 frontend 目录运行 `npm run dev`。进入“厦门虚拟电厂 → 政策与博弈”，选择工具、填写方案并运行主体推演。“效能评估与对比”和“过程追溯”均读取保存的运行记录。场景数据通过政策页“配置场景数据”右侧抽屉导入。其他五类先下载输入模板，补全带来源与周期的策略收益和结算规则。以下命令演示直接调用论文市场模型。

```powershell
'{"scene":{"id":"vpp","seed":910000},"policy":{"id":"A","minStorageReputation":0.35}}' | .\.venv\Scripts\python.exe -m topic2_game
```

在其他 Python 项目中可用 `python -m pip install 路径/到/simulation` 安装包含权重的模块。

```python
from topic2_game import evaluate_policy

scene = {"id": "vpp", "seed": 910000}
baseline = evaluate_policy(scene, {"id": "A", "minStorageReputation": 0.35})
candidate = evaluate_policy(scene, {"id": "C", "minStorageReputation": 0.90})
print(baseline["summary"]["deliveredKwh"], candidate["summary"]["deliveredKwh"])
```

Go 默认使用相对于 backend 工作目录的 ../simulation 及其 .venv 环境。部署位置不同时，可通过 TOPIC2_DIR 指定模块父目录，通过 TOPIC2_PYTHON 指定解释器绝对路径。Linux 解释器路径为 .venv/bin/python。模块运行依赖 NumPy 和 SciPy。

## 场景业务接口

`POST /api/scenes/{sceneId}/policy-runs` 接收当前方案，服务端读取当前场景的 market-context 文档。sceneId 为 offshore、island、distribution、weather、vpp、carbon。GET 列表和详情按场景隔离。独立 Python 调用为 `from topic2_game import evaluate_scene`、`evaluate_scene(scene_id, scene, scheme)`。VPP 原接口 `evaluate_scheme(scene, scheme)` 保持兼容。VPP 示例方案如下。

```json
{"name":"晚峰响应","source":"手动配置","tools":["需求响应补偿","收益分配机制"],"values":{"compensation":1,"resourceSharePercent":50,"responseStartHour":17,"responseEndHour":21}}
```

返回 201 表示基准、政策推演及快照均已保存。GET 同一路径读取历史摘要，GET 同路径加 `/{id}` 读取输入、两组逐时输出和计量规则版本。两端均属同一运行内的配对样本。响应窗口左闭右开，单位为小时，单价为元/kWh，用户分成为百分数。网付补偿等于逐户合格减量乘以单价，剩余分成归聚合商。工具未启用时对应参数不生效。输入映射和研究来源见[平台工作流](../docs/PLATFORM_POLICY_WORKFLOW.md)。

## 五类策略场景的数据契约

`scene_catalog.json` 是前后端共用的主体与政策参数定义，随 Python 包分发。`strategic.py` 校验场景、枚举策略收益、检查纯策略均衡并计算最优响应轨迹。使用 `evaluate_scene("island", scene, scheme)` 可直接调用；HTTP 算法入口可提交 `{"sceneId":"island","scene":{...},"scheme":{...}}`。只校验数据时使用 `{"sceneId":"island","scene":{...},"validate":true}`。

scene 需提供 id、period、provenance、actors、outcomes。actors 依当前场景的主体顺序，每项含 name 和 2–4 个 strategies。outcomes 覆盖所有策略组合，每项含 choices（从零开始的各主体策略索引）、payoffsYuan（该周期未施加新增政策时的净收益）、effects（政策结算）。effect 含 parameter、quantity、payer、recipient，账户索引从零开始，外部账户为 null。金额等于参数值乘基数，百分比除以 100，基数口径见 catalog。没有结算时 effects 为 []，有结算但数据缺失时不能填零代替。基准收益需已包含该策略的成本、运行收益或预期灾害损失，避免重复计算政策转移。

返回 before、after、ruleVersion。两侧含 summary、scene、sceneHash、modelVersion、selected、equilibria、candidates、trajectory、selectionRule。summary.kind 为 strategic，含 actorPayoffs、strategies、totalPayoffYuan、externalTransferYuan、welfareYuan、maxRegretYuan、equilibriumCount。selected 和 candidates 保留基准收益、政策收支、最终收益和单边改进收益；无纯策略均衡明确返回零个均衡和最小遗憾候选。轨迹为逐主体最优响应步骤，不是物理时间序列。

该适配是参数化策略博弈工程实现，物理结果和收益依据来自输入数据，尚需现场标定及专用场景仿真支撑。详细口径及边界见[平台工作流](../docs/PLATFORM_POLICY_WORKFLOW.md)。

## 论文市场接口

`POST /api/algorithms/topic2-game`，请求体由 scene、policy 两个对象组成。页面上的单个场景文件仅包含 scene 对象的内容。模型只接受下表中的输入字段，未知政策会返回 422，防止进入比较结果却未参与计算。

| 对象 | 字段 | 口径 |
| --- | --- | --- |
| scene | id、seed | 可选场景标识和非负 32 位有符号整数种子，默认 vpp、910000。相同种子复用相同日负荷扰动、故障抽样和履约历史。 |
| scene | demandKwh、minimumDemandKwh | 可选，24 行 × 5 个用户，每时段的需求和最低需求，单位 kWh。默认最低需求为基准需求的 62%。 |
| scene | renewableKwh、gridPriceYuanPerKwh、renewablePriceYuanPerKwh | 可选，均为长度 24 的数组，分别为可用新能源电量、上级电网购电价和新能源采购价。 |
| scene | initialStorageKwh、storageHistory | 可选，3 台电池的初始电量，以及每台一对历史成功、失败证据值。容量固定 70、85、100 kWh，最低 SOC 15%，日末目标至少 50%。 |
| policy | id | 必填，标识用户基准方案、对比方案或课题三候选方案。 |
| policy | minStorageReputation | 可选，范围 0 至 1，默认 0.35。信誉低于门槛会令该台储能本时段可承诺放电量为零，充电和日末恢复仍由物理约束决定。 |
| policy | retailPriceYuanPerKwh、storagePurchasePriceYuanPerKwh | 可选，固定全天零售价（0.35 至 1.20）和储能放电收购价（0.20 至 1.00）。省略时由训练策略报价。固定报价会传给跟随者重新申报，并按同一报价结算。 |

省略的场景字段使用论文合成场景的对应值。固定价格属于对原训练策略的条件推演。平台业务接口在论文市场上增加逐户需求响应补偿和分成合同。科研推演与真实业务均衡、现场数据标定的关系见平台工作流说明。

返回 scene、sceneHash、实际应用的 policy、modelVersion、summary 和 intervals。summary 含日累计承诺与实交电量、缺口、运营商利润、各用户效用、各储能利润、社会福利、购电峰值及物理检查量。intervals 含逐时价格、申报和成交用电、储能履约信誉与荷电状态、出清量、实际放电、收益、线路负载率及电压范围。单位在字段名中标明，信誉、荷电状态、负载率均为比例。sceneHash 基于补全 id 与 seed 后的场景请求生成，用于核对两次比较的输入。超大请求返回 413，格式或约束错误返回 400/422，模型环境不可用返回 503。

## 与论文实现的关系及回归

市场出清、履约、计量结算取自论文包的 sgls/environment.py。运行权重取自 RA-HMASAC_seed11.pt 中 actor 的三层 weights、biases，按 float32 导出到 actor_seed11.npz。actor.py 计算确定性均值动作；保留两次前向计算，先生成运营商公告，再生成跟随者申报。部署只需本模块和权重。科研训练和重新导出时使用原论文包。

在 simulation 目录运行 `.\.venv\Scripts\python.exe -m unittest discover -s tests -v`。测试以随包 trace_RA-HMASAC.csv 的 24 行为参照，包括出清、结算、电价和电池状态。测试日基准门槛 0.35 时储能承诺约 84.73 kWh、实交 83.90 kWh；提高至 0.90 后承诺约 28.28 kWh、实交 27.97 kWh。金额和电量为模型结果。backend 目录下的 `go test ./...` 另行验证路由、工作进程和政策间状态隔离。
