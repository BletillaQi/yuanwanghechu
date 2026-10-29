# 源网荷储协同仿真平台前端

基于 React、TypeScript、Vite、Ant Design 和 ECharts 的前端工程。当前阶段使用本地模拟数据，后续通过同源的 /api 路径接入 Go 后端。

## 本地运行

    cd C:\Study\yuanwanghechu\yuanwanghechu-platform\frontend
    npm install
    npm run dev

默认开发地址为 http://127.0.0.1:5173；端口被占用时 Vite 会选择下一个可用端口。

## 质量检查

    npm run lint
    npm run build

开发服务器把 /api 代理到 http://127.0.0.1:8080。生产环境不应在页面代码中写死后端主机地址，应由 Web 服务器统一转发。

## 页面

- /：默认进入海上风电场景的运行数据总览。
- /scenes/:sceneId/:section：六类场景工作区，默认运行数据总览；另含效能评估、政策与博弈、效能与对比、过程追溯。
- /new：试点、数据文件、主体、六类政策工具与运行情景配置。
- /running：任务阶段、博弈、批量实验与日志的待接入视图。
- /evaluation：八维口径、方案比选、敏感性与调控路径视图。
- /reports：六份试点报告及路径报告的待生成槽位。
- /login、/users、/models：访客入口、用户管理界面与模型总控。

## 当前边界

- 总览指标与近期任务是静态样例；场景状态默认由对应样例任务推导，手动覆盖保存在本浏览器，可恢复自动。真实任务、模型评分、报告及性能指标尚不可用。
- BPA/CIME/CSV 入口目前只记录文件名；配置草稿保存在本浏览器，加载后需要重新选择文件。
- 访客入口不执行账号认证；真实权限、任务调度、缓存和 PDF 导出依赖后端与仿真模型。
- 逐项核对及未完成项见 `../docs/FRONTEND_REQUIREMENTS_AUDIT.md`。
