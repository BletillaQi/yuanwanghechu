# 源网荷储协同仿真平台前端

基于 React、TypeScript、Vite、Ant Design 和 ECharts 的前端工程。账号认证及用户管理通过同源 `/api` 接入 Go 后端。

## 本地运行

先配置并启动 [Go 后端和 PostgreSQL](../backend/README.md)，再启动前端开发服务器。

    cd C:\Study\yuanwanghechu\yuanwanghechu-platform\frontend
    npm install
    npm run dev

默认开发地址为 http://127.0.0.1:5173；端口被占用时 Vite 会选择下一个可用端口。

### 本地开发快捷进入

需要频繁进入业务页面时，可以启用「本地开发进入」。它使用业务权限与普通用户相同的独立 `local-dev` 账号。管理员功能使用管理员账号验证。

在有本机数据库连接配置的终端中，将随机生成的专用密码放入 `LOCAL_DEV_LOGIN_PASSWORD`，从 `backend/` 运行 `go run ./cmd/server -provision-local-dev` 创建账号。将同一密码保存在项目 `runtime/local-dev/.env.local-dev-password`，仅授予当前系统用户读取权限。完成后清除终端里的密码环境变量。快捷入口随文件启用，只供通过本机回环地址访问的 Vite 开发服务器使用。

## 质量检查

    npm run lint
    npm run build

开发服务器把 /api 代理到 http://127.0.0.1:8080。生产环境不应在页面代码中写死后端主机地址，应由 Web 服务器统一转发。

## 页面

- /：默认进入海上风电场景的运行数据总览。
- /scenes/:sceneId/:section：六类场景工作区，默认运行数据总览；“政策与博弈”含规划、价格、市场、监管、安全五类参数配置，另含效能评估、效能与对比、过程追溯。
- /new：试点、数据文件、主体、六类政策工具与运行情景配置。
- /running：任务阶段、博弈、批量实验与日志的待接入视图。
- /evaluation：八维口径、方案比选、敏感性与调控路径视图。
- /reports：当前账号完成的政策推演报告，可查看政策前后的指标对比。
- /setup：首次部署且数据库为空时，通过服务器本机的设置入口创建首个管理员。
- /login、/register：账号登录和提交注册申请。
- /account：查看个人账号信息和修改密码。
- /change-password：使用临时密码登录后的必改密码页面。
- /users：管理员用户管理，可在此审核并启用新注册账号，也可直接在列表中修改角色。
- /models：模型总控。

## 当前边界

- 总览仍包含样例指标和任务；已接入的政策推演会保存真实结果，报告中心按账号展示这些结果。
- 五类政策参数及三组示例模板按场景保存在本浏览器；具体参数字典、有效范围及与六类激励工具的映射仍需模型确认，尚未传给仿真服务。
- BPA/CIME/CSV 入口目前只记录文件名；配置草稿保存在本浏览器，加载后需要重新选择文件。
- 平台通过登录会话和两种角色控制访问。任务调度、缓存和 PDF 导出仍依赖后续业务接入。
- 逐项核对及未完成项见 `../docs/FRONTEND_REQUIREMENTS_AUDIT.md`。
