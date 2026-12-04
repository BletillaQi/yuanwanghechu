# 课题二 · 虚拟电厂需求响应事件模型

本模块用于比较同一事件、同一批可调资源在不同补偿政策下的交付量和收益。研究依据是《0402-源网荷储协同评估与激励相容治理政策设计技术研究》课题2技术研究报告中的 C5 需求响应补偿分配冲突、第 4.2.3 节市场机制耦合场景和第 6.2.6 节的 3、4.5 元/kW·次政策推演示例。逐时段成本函数、分成合同、缺额罚金和回补分配是本实现的工程假设。内置样例为合成数据，报告中的响应弹性、尖峰削减和储能收益变化仍需用同口径现场数据独立验证。

## 在平台运行

从平台仓库根目录构建 C++17 程序。有 CMake 的环境可运行以下命令。

```sh
cmake -S simulation -B simulation/build
cmake --build simulation/build --config Release
```

使用 MinGW 时，也可在已有的 simulation/build 目录下直接生成 Windows 程序。

```powershell
g++ -std=c++17 -O2 -static simulation/response/main.cpp simulation/response/event.cpp simulation/response/solver.cpp -o simulation/build/topic2-response.exe
.\simulation\build\topic2-response.exe frontend/public/examples/vpp-response.csv kw-event 3 4.5
```

在 backend 目录启动 `go run ./cmd/server`，在 frontend 目录启动 `npm run dev`。使用多配置生成器（如 Visual Studio）时，将后端环境变量 `TOPIC2_SOLVER` 设置为生成的可执行文件绝对路径，例如 simulation/build/Release/topic2-response.exe。默认路径是相对于后端工作目录的 ../simulation/build/topic2-response，Windows 自动加 .exe。

在“厦门虚拟电厂 → 政策与博弈 → 主体响应 → 课题二 · 虚拟电厂需求响应事件”点击“运行事件博弈”。留空文件框会运行内置示例，也可下载模板后更换事件数据。按电量结算时，基准单价来自当前政策的需求响应补偿字段。按事件平均功率结算时，两档单价在事件面板填写。

## 从政策到交付量

1. 电网或市场给出补偿单价，已签约的聚合商从合同允许的比例中选择统一分成。负荷用户和储能业主分别决定自己的时段响应量。资源的可选响应包含零。
2. 设事件持续 H 小时。按电量结算时，外部等效电价 R 等于政策单价。按事件平均功率结算时，R 等于政策单价除以 H。给定资源分成 s，负荷和储能每交付 1 kWh 都获得 sR 元。
3. 对每类资源，时段功率 q 对应的净增量成本为 Δt × (a q + b q²/2)。不受总能量约束时，最优响应是 (sR − a)/b 截断到零与时段功率上限之间。受限时，用二分法求一个非负的影子价格，从所有时段的内部电价中扣除，使总响应电量满足跨时段约束。这会优先保留边际成本较低的响应。
4. 负荷可回补的总量决定可转移电量。储能可交付的电量同时受事件末基线电量与保底电量之差、放电效率、恢复段剩余充电能力约束。模型按各恢复时段剩余能力的比例安排回补和充电，计入双向效率，恢复至同一时刻的基线电量。
5. 聚合商净收益 = 总补偿 − 付给资源的补偿 − 缺额罚金。缺额 = max(目标平均功率 − 实际平均功率, 0)。求解器逐一评价候选分成，选净收益最高项，数值相同时取较小分成。只有一个候选时即为固定合同。在此解上，如果改选另一个候选会提高至少一类资源净收益，同时降低聚合商净收益，标记“分成利益冲突”。该标记只评价已给定的候选合同。
6. 单一并网表计的基线含原有储能计划。事件期净负荷等于基线减负荷削减和额外放电，恢复期加回补负荷和额外充电。事件内所有增量交付均参与结算，目标仅用于计算缺额。若当地规则限制超额响应、反送电或设达标门槛，需要相应修改结算函数。电网侧输出为补偿净支出，经济效益评估还需调峰替代价值等数据。

## 数据文件

[可运行的 CSV](../frontend/public/examples/vpp-response.csv) 采用 UTF-8，首行格式版本为 `vpp-response-v1`，其后按下表顺序填写。功率单位 kW，电量单位 kWh，收益单位元。每行时长相同，按发生顺序排列。

| 行 | 字段顺序及含义 |
| --- | --- |
| contract | 时段分钟数、负荷回补比例（0 到 1）、签约目标平均功率、缺额罚率（元/kW·次） |
| battery | 电池容量、期初电量、保底电量、充电功率上限、放电功率上限、充电效率、放电效率 |
| shares | 1 到 32 个合同可选分成，0 到 1，不能重复 |
| 时段表头及数据 | phase、baselineNetKw（基线表计净负荷）、baselineBatteryKw（正放负充）、loadLimitKw（额外可削负荷）、reboundLimitKw（回补上限）、loadA、loadB、storageA、storageB |

`phase` 顺序为 before、event、recovery，至少有一个 event 时段。事件期基线储能可闲置或放电，恢复期可闲置或充电。模型支持一个聚合负荷和一个等效电池，容量可填零。负荷与储能须为可单独计量的资源以避免重复计算。成本 a 单位元/kWh，b 单位元/(kW·kWh)，a ≥ 0 且 b > 0。a、b 应由响应报价、生产扰动、回补用电、效率损失与退化的净增量成本标定。恢复时段按预设规则分配，跨时段充电价差套利需另建模型。

内置事件持续两小时，合同分成为 50%、60%、70%、80%，目标 40 kW，缺额罚率为零。3 元/kW·次时选 70%，用户削减 22 kW、储能增放 12 kW，交付 68 kWh，总补偿 102 元。4.5 元/kW·次时选 60%，两者分别为 34 和 18 kW，交付 104 kWh，总补偿 234 元。各数值可由样例直接复算。目标为软约束，首档的平均缺额为 6 kW。

## 课题四接口与验证

先用 `POST /api/uploads` 上传 CSV（multipart 字段 file），再向 `POST /api/algorithms/load-response` 提交以下 JSON，将 uploadId 替换为实际返回值。可同时比较 1 至 4 个单价。

```json
{"uploadId":"upload-…","unit":"kw-event","rates":[3,4.5]}
```

unit 支持 kw-event 和 kwh。返回 modelVersion、unit、stepMinutes、eventHours、targetMeanKw，以及与输入顺序相同的 policies。每项包含分成、交付电量、平均响应、缺额和各方成本、支付、净收益。candidates 给出所有候选合同的收益和响应，intervals 给出基线与实际净负荷、削减与回补功率、增量充放电及期末电量。文件校验失败时接口返回 HTTP 422 和出错行号。

编译求解器后在 backend 目录运行 `go test -count=1 -v ./...`。TestEventSolverEndToEnd 会上传 CSV 并调用实际的 C++ 程序，覆盖结算单位换算、跨时段成本分配、恢复能力、保底电量、罚金与无效基线。
