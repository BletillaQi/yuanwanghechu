# 课题二 · 日内交易与储能履约博弈

课题四的厦门虚拟电厂页面和课题三的推荐方案可使用同一接口。每次提交一个场景和一项政策，返回 24 个小时的行动、交付与结算。多方案比较时重复使用相同场景。模型版本 ra-hmasac-seed11-v1 使用论文验证配置中的 5 个用户、3 台储能及一个运营商。

## 运行

从平台根目录在 Windows PowerShell 中执行以下命令。Go 后端首次推演时启动本地 Python 工作进程并载入权重，后续调用复用进程，每个方案独立初始化市场。

```powershell
python -m venv simulation/.venv
.\simulation\.venv\Scripts\python.exe -m pip install -r simulation/requirements.txt
cd backend
go run ./cmd/server
```

在 frontend 目录运行 `npm run dev`，进入“厦门虚拟电厂 → 政策与博弈 → 主体响应 → 课题二 · 日内交易与储能履约博弈”。可直接比较 A/B，添加 C 或选择场景 JSON。命令行直接调用时，在 simulation 目录执行：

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

## 统一接口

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

省略的场景字段使用论文合成场景的对应值。固定价格属于对原训练策略的条件推演。当前支持上述信誉与交易价格机制；需求响应补偿和收益分成需要另行定义合格交付基线、参与方结算与决策机制。所得策略反映训练权重下的响应，严格均衡与现场适用性需要单独验证。

返回 scene、sceneHash、实际应用的 policy、modelVersion、summary 和 intervals。summary 含日累计承诺与实交电量、缺口、运营商利润、各用户效用、各储能利润、社会福利、购电峰值及物理检查量。intervals 含逐时价格、申报和成交用电、储能履约信誉与荷电状态、出清量、实际放电、收益、线路负载率及电压范围。单位在字段名中标明，信誉、荷电状态、负载率均为比例。sceneHash 基于补全 id 与 seed 后的场景请求生成，用于核对两次比较的输入。超大请求返回 413，格式或约束错误返回 400/422，模型环境不可用返回 503。

## 与论文实现的关系及回归

市场出清、履约、计量结算取自论文包的 sgls/environment.py。运行权重取自 RA-HMASAC_seed11.pt 中 actor 的三层 weights、biases，按 float32 导出到 actor_seed11.npz。actor.py 计算确定性均值动作；保留两次前向计算，先生成运营商公告，再生成跟随者申报。部署只需本模块和权重。科研训练和重新导出时使用原论文包。

在 simulation 目录运行 `.\.venv\Scripts\python.exe -m unittest discover -s tests -v`。测试以随包 trace_RA-HMASAC.csv 的 24 行为参照，包括出清、结算、电价和电池状态。测试日基准门槛 0.35 时储能承诺约 84.73 kWh、实交 83.90 kWh；提高至 0.90 后承诺约 28.28 kWh、实交 27.97 kWh。金额和电量为模型结果。backend 目录下的 `go test ./...` 另行验证路由、工作进程和政策间状态隔离。
