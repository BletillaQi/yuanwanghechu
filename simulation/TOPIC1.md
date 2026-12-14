# 课题一年度效能核算接口

平台运行模块为 `simulation/topic1_efficacy`。安装 `simulation/requirements.txt` 后从 `backend` 启动服务。部署时可用 `TOPIC1_DIR` 和 `TOPIC1_PYTHON` 指定 simulation 目录和 Python 解释器，默认沿用平台仿真环境。演示样本用于人工对照。

路径中的 `{id}` 为场景 ID，支持 `offshore`、`island`、`distribution`、`weather`、`vpp`、`carbon`。

调用者须携带平台会话 Cookie。流式提交和工作簿上传使用已完成首次改密的管理员或研究人员账号，评估结果也可由只读账号查看。[账号及命令行登录说明](../backend/README.md)

| 方法与路径 | 输入与输出 |
| --- | --- |
| `POST /api/scenes/{id}/efficacy/file` | multipart/form-data，唯一使用的文件字段为 `file`，接受最大 10 MiB 的 .xlsx |
| `POST /api/scenes/{id}/efficacy/stream` | application/x-ndjson，请求体可分块发送，最大 24 MiB，每行最多 1 MiB |
| `GET /api/scenes/{id}/efficacy` | 返回该场景最近一次成功结果，暂无结果时返回 JSON `null` |

两个 POST 正常完成时返回 201，并发布该场景最新结果。响应包含 `source`、`inputType`、`inputHash`、`scoringVersion`、按场景分层的 `catalog` 和含基准、待评、差值的 `result`。其中输入哈希标识提交内容，评分版本是评分区间和权重的哈希。输入无效返回 422 和 `error`，超过大小限制返回 413，请求类型错误返回 415。

核算成功后，原始 XLSX 或 NDJSON 随结果归档。上传者和管理员的结果响应包含 `inputFileId`，可通过 `GET /api/uploads/{inputFileId}` 下载原始输入。文件位置和备份方式见[单服务器文件持久化](../backend/README.md#单服务器文件持久化)。

## 流式输入

一次请求提交一个场景的一套年度对比。第一行是 `metadata`，随后是一个或多个 `hours` 行。连接正常结束后启动年度核算。

- `metadata` 字段为 `type: "metadata"`、`schemaVersion: 1`、`runId`（运行或数据批次编号）、`loadBasis`（`基础用电负荷` 或 `响应后用电负荷`）、`scoring`，可选 `dataset`。
- `metadata` 中的 `shared`、`baseline`、`candidate` 对象可提供 `data`，即按三级指标名称组织的具名台账字段。基准、待评可分别提供 `policy` 作为参数快照。运行结果须由仿真服务随时序与台账提供。
- `scoring.bounds` 按适用的三级指标提供 `[零分原值, 满分原值]`，多分项指标用 `{"分项":"分项名","区间":[0,100]}` 指定实际参与评分的分项。`scoring.weights` 按 `综合`、一级名称、`一级/二级` 提供子指标权重映射。场景指标目录和字段定义见 [indicators.py](topic1_efficacy/indicators.py) 中的 `CATALOG` 和 `RULES`。
- `hours` 形如 `{"type":"hours","scope":"baseline","offset":0,"columns":{"用电负荷_MW":[12.5,13.1]}}`。每个 `scope`（`shared`、`baseline`、`candidate`）的 `offset` 独立从 0 开始，后续批次紧接已接收的小时数。每个范围的各批次使用相同列集合，同一批次各列长度相同。
- 两方案采用同一平年 8760 个连续整点。`时刻` 采用本地无时区 ISO 时间字符串，例如 `2025-01-01T00:00`，可以放在 `shared` 内共用。共用时序可提供 `基础用电负荷_MW`。响应后口径的实际负荷使用各方案的 `用电负荷_MW`。功率列为 MW，充放电分列，金额元、电量 MWh、排放 tCO2。百分数以 0–100 为尺度，标为比例的台账字段用 0–1。缺项按其实际状态处理，显式零值有效。

在评估页面点「刷新结果」，可读取仿真服务已经提交的结果。平台的代表时段推演要提供符合上述口径的完整逐时时序和台账，才能通过此接口发布评分。

## 文件输入

工作簿按以下表名和表头提供数据，表格数据列从 B 列起，A 列可用于序号。

| 工作表 | 必要字段 |
| --- | --- |
| 使用说明 | B、C 列为键和值，填写 `负荷口径` |
| 场景数据集 | `场景`、`数据集` |
| 政策方案 | `数据集`、`参数`、`共用值`、`基准值`、`待评值` |
| 年度时序 | `数据集`、`时刻`、`时段小时数`，以及小时平均功率列。方案列使用 `基准_` 或 `待评_` 前缀。原模板中的 `响应后负荷_MW` 也可作为方案列 |
| 补充输入 | `数据字段`、`共用值`、`基准值`、`待评值`，多数据集时须有 `数据集` 列。非标量采用 JSON 数组或对象 |
| 评分设置 | `权重路径`、`局部权重`、`零分原值`、`满分原值`、`评分分项` |

补充输入的字段别名见 [workbook.py](topic1_efficacy/workbook.py) 中的 `LEDGER_NAMES`。场景映射使用目录中的中文全名，`vpp` 对应「虚拟电厂」。同一字段可填写共用值，或分别填写基准值和待评值。页面的「上传并核算」和服务的流式提交使用相同评分与结果格式。

