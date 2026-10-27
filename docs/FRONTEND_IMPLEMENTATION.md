# 前端界面创建与验证记录

> 实施日期：2026-10-27  
> 工程目录：frontend/  
> 当前阶段：可交互前端原型，尚未接入 Go 后端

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

目前所有数据均集中在 src/data.ts 或页面内的模拟数据中。这样可先确定界面和信息结构，接入后端时再把数据读取替换成 API 调用。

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
        styles/layout.css
        styles/forms.css
        styles/results.css
        App.tsx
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

构建存在一个非阻断提示：Ant Design 和 ECharts 使 JavaScript 产物大于 Vite 默认 500 kB 警告线。当前原型不影响使用，后续可通过路由懒加载和 ECharts 按需引入优化首屏体积。

## 6. 证据文件

- docs/screenshots/frontend-dashboard-desktop.png
- docs/screenshots/frontend-dashboard-mobile.png
- docs/screenshots/frontend-running-desktop.png

## 7. 下一步

1. 创建 Go + Gin 后端最小工程和健康检查接口。
2. 定义任务创建、状态查询、结果查询和报告生成 API。
3. 把前端模拟数据替换为 API 客户端，并补充加载、失败和重试状态。
4. 创建 C++ 最小仿真程序，由 Go 启动并读取结构化结果。
5. 接入真实 Excel 数据和任务 4 指标口径。
