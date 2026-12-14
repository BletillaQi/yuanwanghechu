# 前端界面创建与验证记录

> 实施日期：2026-10-27  
> 工程目录：frontend/  
> 本文记录早期前端原型。当前账号实现及启动方式见[后端说明](../backend/README.md)。

## 1. 技术选型

| 层次 | 采用技术 | 用途 |
| --- | --- | --- |
| 语言与视图 | TypeScript、React 19 | 页面和状态逻辑 |
| 构建工具 | Vite 7 | 开发服务器和生产构建 |
| UI 组件 | Ant Design 6 | 表单、表格、步骤、按钮和反馈 |
| 图表 | ECharts 6、echarts-for-react | 趋势图、饼图、雷达图和对比图 |
| 路由 | React Router 7 | 五个业务页面切换 |
| 图标 | Lucide React | 导航和操作图标 |

选择上述组合的原因是组件成熟、TypeScript 支持完整，适合数据密集型仿真管理界面，也可直接构建为静态文件交给 Go 或 Nginx 部署。

## 2. 创建过程

1. 首次使用未固定版本的 create-vite 时，本地包缓存缺少 React TypeScript 模板，创建未成功。
2. 改用 create-vite@8.0.2 创建 React + TypeScript 工程，生成基础目录。
3. 安装 Ant Design、ECharts、React Router、Lucide 和浏览器验证依赖。
4. 配置 Vite，把 /api 代理到本机 Go 服务 127.0.0.1:8080。
5. 创建统一侧栏、顶部工具栏及五个业务页面。
6. 增加桌面、平板和移动端响应式样式。
7. 执行 ESLint、TypeScript 和 Vite 构建，并使用 Edge 无头浏览器验证页面和交互。

## 3. 已实现页面

| 路径 | 功能 |
| --- | --- |
| / | 六类场景切换、关键指标、典型日功率平衡、资源结构、近期任务 |
| /new | 四步仿真配置：场景、主体、政策参数、运行确认 |
| /running | 任务暂停/继续、阶段进度、收益收敛、主体状态、事件日志 |
| /evaluation | 方案筛选、八维雷达、指标改善、TOPSIS 综合排序 |
| /reports | 报告状态、前端模拟生成、预览和文本样例下载 |
| /login | 账号密码登录界面与独立的前端演示入口；尚未接入认证服务 |
| /users | 管理员创建用户、编辑、停用、删除与角色选择的前端演示 |

目前数据均为前端原型数据：通用场景和表单数据位于 src/data.ts，总览页六类场景的指标、趋势、构成和近期任务集中在 src/dashboardData.ts，少量页面状态仍保留在对应页面内。这样可先确定界面和信息结构，接入后端时再把数据读取替换成 API 调用。原型数值不代表任务书原始数据或真实仿真结果。

## 4. 关键工程文件

    frontend/
      public/favicon.svg
      src/
        components/AppShell.tsx
        components/MetricTile.tsx
        pages/DashboardPage.tsx
        pages/NewSimulationPage.tsx
        pages/SimulationPage.tsx
        pages/EvaluationPage.tsx
        pages/ReportsPage.tsx
        pages/LoginPage.tsx
        pages/UserManagementPage.tsx
        styles/layout.css
        styles/forms.css
        styles/results.css
        styles/access.css
        App.tsx
        dashboardData.ts
        data.ts
        index.css
        main.tsx
      vite.config.ts

## 5. 验证结果

- npm run lint：通过，无 ESLint 错误。
- npm run build：通过，TypeScript 校验和 Vite 生产构建成功。
- Vite 开发服务：http://127.0.0.1:4173 返回 HTTP 200。
- 浏览器验证：五个路由在 1440 px 宽桌面视口下均无页面级横向溢出。
- 移动端验证：五个路由在 390 x 844 视口下均无页面级横向溢出。
- 控制台验证：清理组件弃用提示和 favicon 404 后，无页面错误或警告。
- 交互验证：配置向导可从第一步进入第四步；“创建并运行”可跳转到运行监控；报告模拟生成会显示成功反馈。
- 场景切换验证：依次选择六个场景后，四项指标、趋势图、构成图和近期任务均更新为该场景的专属内容。
- 场景移动端验证：六个场景在 390 x 844 视口下均无页面级横向溢出。
- 数据标识验证：总览页显示“原型数据”，避免把演示数值误认为需求资料或计算结论。
- 账号界面验证：登录页可进入演示；用户管理可新增演示用户；退出演示返回登录页。390 px 移动视口下两个新页面无页面级横向溢出。

0626 版清单提出用户登录、角色权限与用户管理；0706 版未列出该项。当前按照用户确认保留其前端范围，但没有真实认证、用户数据存储或后端授权。0626 版没有明确要求公开自助注册，原型采用管理员新增用户；角色权限展示为待确认草案。

构建存在一个非阻断提示：Ant Design 和 ECharts 使 JavaScript 产物大于 Vite 默认 500 kB 警告线。当前原型不影响使用，后续可通过路由懒加载和 ECharts 按需引入优化首屏体积。

## 6. 证据文件

- docs/screenshots/frontend-dashboard-desktop.png
- docs/screenshots/frontend-dashboard-mobile.png
- docs/screenshots/frontend-running-desktop.png
- docs/screenshots/frontend-login-desktop.png
- docs/screenshots/frontend-login-mobile.png
- docs/screenshots/frontend-users-desktop.png
- docs/screenshots/frontend-users-mobile.png

## 7. 下一步

1. 创建 Go + Gin 后端最小工程和健康检查接口。
2. 定义任务创建、状态查询、结果查询和报告生成 API。
3. 把前端模拟数据替换为 API 客户端，并补充加载、失败和重试状态。
4. 创建 C++ 最小仿真程序，由 Go 启动并读取结构化结果。
5. 接入真实 Excel 数据和任务 4 指标口径。
6. 确认账号创建、角色权限和会话规则，并由 Go 后端实现认证与授权，替换前端演示入口。

## 8. 0626 版清单对照补充（2026-10-28）

逐项需求、入口和缺口见 [REQUIREMENTS_0626.md](REQUIREMENTS_0626.md)。新增路由：`/policy` 五类政策表单、三组演示模板、优化目标与模型分析占位；`/models` 模型接入状态和完整链/单模型模式选择。总览新增自定义 CSV 结构预检、会话内保留数据行并预览前 20 行、状态选择和来源信息；配置向导可选自定义场景，但缺少模型映射时禁止启动。评价页增加 0626 四维空雷达、诊断和对照占位，保留原八维演示视图。运行页可回放并导出演示曲线 CSV/PNG；评价页可导出演示 CSV/PNG；报告页支持浏览器打印/保存演示 PDF。

边界：CSV 没有业务字段语义校验或服务端存储；政策模板是原型数据；Go/C++、持久化、真实优化、博弈、四维评分、账户权限和正式报告都尚未实现。向导不再把未保存的方案说成“已保存”；“查看演示运行”也不代表真实任务被创建。现有数值、状态、收益和报告文本仍为静态演示。

验证：`npm run lint`、TypeScript 校验、Vite 生产构建与 `git diff --check` 通过（Vite 包体积有非阻断警告）；浏览器实测自定义 CSV 结构预检/场景选择、政策模板、四维切换、评价 CSV，以及运行曲线 CSV/PNG 下载。主要路由在 390px 移动视口无页面级横向溢出。截图：`docs/screenshots/frontend-policy-desktop.png`、`frontend-policy-mobile.png`、`frontend-evaluation-four-desktop.png`、`frontend-evaluation-four-mobile.png`、`frontend-models-desktop.png`（相对项目根目录）。

## 9. 界面提示与任务状态调整（2026-10-28）

按用户反馈，界面不再出现“原型数据”“演示数据”“后端未接入”等环境说明，相关横幅、标签、Tooltip 和通知已清理。此前可手动编辑的场景状态及场景卡片状态点删除；标题区域只读显示该场景最近一条仿真任务的状态，状态仍来自 `dashboardData.ts` 的任务样例。任务状态应属于任务，不推断整个场景完成。

“基础配置”抽屉删除环境说明；预置场景的电源、网架、负荷、储能参数留空，自定义场景继续展示 CSV 字段与前 20 行。报告页取消伪造“生成成功”，只预览、下载和打印空值模板。不可执行的完整方案保存、模型调用和账号登录仍禁用；访客入口只用于页面访问。

本次是呈现层调整，不是后端或模型交付。六类场景指标、任务列表、运行监控和八维评价仍是静态样例数据；真实任务状态、计算结果、身份认证和报告生成须由后续服务实现。不要因为 UI 没有提示就把现有值写成实测/仿真结论。

验证：桌面浏览器总览状态取自任务表第一行，场景状态选择和角标均不存在；基础配置抽屉不再有说明横幅。逐页扫描总览、配置、运行、评估、报告、政策、模型和用户管理界面无“原型数据/演示数据/后端未接入”等提示文案。报告模板下载得到 `RPT-001-template.txt`，无伪生成操作。桌面和 390px 移动端无页面级横向溢出，ECharts canvas 有非透明像素。截图：`docs/screenshots/frontend-clean-dashboard-desktop.png` 和 `docs/screenshots/frontend-clean-dashboard-mobile.png`。

## 10. 任务状态来源修正（2026-10-28）

第 9 节的“最近任务”实现仍错误使用静态任务第一行表示实际运行状态，本节覆盖该决定：总览标题区不再展示任务状态；任务表保留列结构但显示“暂无仿真任务”，不渲染 `dashboardData.ts` 中的静态任务行。任务列表和状态应由后续 Go API 根据场景 ID 与任务 ID 查询，不能由前端样例推断。第 9 节截图与验证属于修正前的历史证据，不代表当前界面。

验证：ESLint、TypeScript、Vite 生产构建、`git diff --check` 通过；桌面与 390px 浏览器测试确认标题无任务状态徽标、表格无预置任务行、空状态正确且无页面级横向溢出。

## 11. 近期任务样例恢复（2026-10-28）

第 10 节清空任务表属于过度调整。按用户澄清，标题区仍不显示“最近任务”徽标，但“近期仿真任务”表恢复所选场景对应的静态模拟任务行，保留任务名称、阶段、进度和状态。自定义 CSV 场景没有预置任务。第 10 节为空表的历史记录，不能作为当前界面状态。任务数据仍在 `frontend/src/dashboardData.ts`；后续 API 接入时需要整体替换，不应当成实际任务。

验证：ESLint、TypeScript、Vite 生产构建与 `git diff --check` 通过；浏览器切换海上风电与海岛能源，首行任务名称变化且均显示三条任务，标题无任务状态徽标，390px 移动视口无页面级横向溢出。截图：`docs/screenshots/frontend-dashboard-tasks-restored.png`。

## 12. 场景优先页面与统一色板（2026-10-28）

主入口改为 `/scenes/:sceneId/:section`，左侧先选择预置或自定义场景，再在该场景内切换效能评估、政策与博弈、效能与对比、过程追溯。原有总览位于 `/overview`，自定义场景仍从该入口上传 CSV；报告页按进入时的场景展示对应条目。场景策略与关注点整理在 `frontend/src/sceneProfiles.ts`，依据 0706 功能清单；界面不因此获得计算结果。

设计变量定义在 `frontend/src/index.css`：`#6366f1` 为主交互、`#818cf8` 为辅助强调、`#e0e7ff` 为选中背景、`#f8fafc` 为底色、`#1e293b` 为正文。登录页、Ant Design 主色、场景页及辅助页面的主要强调色已同步；成功、警告、错误等状态仍有独立语义色。静态场景指标/任务不代表仿真结果，评价得分与方案对比仍为空值。

验证：ESLint、TypeScript、Vite 构建、`git diff --check` 通过；浏览器中海岛场景显示专属主体与政策项，任务与报告匹配；390px 下无页面级横向溢出。截图：`docs/screenshots/frontend-scene-palette-desktop.png`、`frontend-scene-palette-mobile.png`、`frontend-login-palette.png`。

## 13. 场景内运行数据总览（2026-10-29）

当前以“运行数据总览”作为每个场景的首个及默认选项卡，进入场景、创建自定义场景和返回场景都落在 `/scenes/:sceneId/data`。独立的“场景数据总览”入口和 `/overview` 路由已移除；原静态指标、趋势、构成和源网荷储配置摘要仅在当前场景内展示。近期任务仍在“过程追溯”选项卡中。第 12 节关于 `/overview` 的描述是当时的历史状态，不再代表当前界面。
