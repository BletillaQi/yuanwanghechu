# 源网荷储协同仿真平台前端

基于 React、TypeScript、Vite、Ant Design 和 ECharts 的前端工程。当前阶段使用本地模拟数据，后续通过同源的 /api 路径接入 Go 后端。

## 本地运行

    cd C:\Study\yuanwanghechu\yuanwanghechu-platform\frontend
    npm install
    npm run dev

默认开发地址为 http://127.0.0.1:5173。本次验证服务固定使用 http://127.0.0.1:4173。

## 质量检查

    npm run lint
    npm run build

开发服务器把 /api 代理到 http://127.0.0.1:8080。生产环境不应在页面代码中写死后端主机地址，应由 Web 服务器统一转发。

## 页面

- /：六类场景总览、运行指标、功率趋势和任务队列。
- /new：场景、参与主体、政策参数和运行确认四步配置。
- /running：任务进度、博弈收益收敛、主体策略和事件日志。
- /evaluation：多方案雷达评价、TOPSIS 排序和指标改善对比。
- /reports：报告列表、生成状态、文档预览和文本样例下载。

## 当前边界

- 页面数据为前端模拟数据，还未接入 Go API 或 C++ 计算程序。
- 报告下载当前输出文本样例，正式 PDF/Word 文件由后端生成。
- PostgreSQL 尚未安装，也没有数据持久化功能。
