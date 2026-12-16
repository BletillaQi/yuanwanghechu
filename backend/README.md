# Go API

需要 Go 1.23 或更新版本，以及 PostgreSQL。后端默认监听 `127.0.0.1:8080`，Vite 将 `/api` 转发到该地址。`ADDR` 和 `DATA_FILE` 分别用于覆盖监听地址和业务状态文件。

服务器交付使用根目录的 Compose 配置启动 PostgreSQL、后端和网页。[部署说明](../deploy/README.md)

## 本地启动与首个管理员

账号、可撤销会话、登录限流、审计、个人仿真草稿、上传文件登记及年度核算记录使用 PostgreSQL。政策、场景和任务使用 `DATA_FILE` 指向的业务状态文件。

使用现有 PostgreSQL 时，为平台创建专用数据库和可在其默认 schema 中建表的账号，再填写 `DATABASE_URL`。安装了 Docker 的 Windows 环境可从仓库根目录运行以下 PowerShell 命令，只需创建一次数据库容器。请妥善保存生成的数据库密码，以便重启时复用配置。

```powershell
$env:POSTGRES_USER = 'platform'
$env:POSTGRES_DB = 'platform'
$env:POSTGRES_PASSWORD = [guid]::NewGuid().ToString('N')
docker run -d --name yuanwanghechu-postgres -p 127.0.0.1:5432:5432 --env POSTGRES_USER --env POSTGRES_DB --env POSTGRES_PASSWORD -v yuanwanghechu-pgdata:/var/lib/postgresql/data postgres:17
$env:DATABASE_URL = "postgres://platform:$($env:POSTGRES_PASSWORD)@127.0.0.1:5432/platform?sslmode=disable"
Set-Location backend
go run ./cmd/server
```

后端启动时创建所需数据表。在另一个终端从 `frontend/` 运行 `npm run dev`，然后用本机浏览器打开 `http://127.0.0.1:5173/setup`。空数据库会显示管理员设置页，填写账号、姓名和密码即可创建首个管理员并登录。Docker Compose 使用单独的服务器本机设置端口。

无人值守部署可设置 `BOOTSTRAP_ADMIN_USERNAME` 和 `BOOTSTRAP_ADMIN_PASSWORD` 预置管理员，使用该临时密码首次登录时须改密。对外部署使用 HTTPS，同源代理 `/api` 时保留原始 `Host`，并设置 `COOKIE_SECURE=true`。远程 PostgreSQL 连接应验证数据库服务器证书。

## 单服务器文件持久化

部署时将以下路径设到应用发布目录之外的持久磁盘，运行后端服务的账号须有读写权限。容器部署时将该磁盘目录挂载到容器中。

```sh
DATA_FILE=/srv/yuanwanghechu/workspace/state.json
FILE_STORAGE_DIR=/srv/yuanwanghechu/files
```

- 新上传的 CSV、BPA、CIME 和成功完成年度核算的原始 XLSX、NDJSON 保存到 `FILE_STORAGE_DIR`。数据库登记文件名、归属、字节数和 SHA-256，核算记录同时关联原始输入。省略 `FILE_STORAGE_DIR` 时使用 `DATA_FILE` 同级的 `uploads` 目录。
- 新文件通过 Go API 授权下载。上传者和管理员可下载原始文件，其他账号按角色查看共享的评估结果。核算结果页面仅对有下载权限的用户显示原始输入入口。
- 已有通用上传使用原有编号和访问范围。可将旧 `uploads` 里的文件复制到新目录，也可保留在原 `DATA_FILE` 同级的 `uploads` 目录。迁移部署时同时带上原 `state.json`。管理员可加载原共享草稿，再按账号保存。
- 备份和恢复时将 PostgreSQL、`DATA_FILE` 和所有在用的文件目录作为同一恢复点处理。可暂停应用写入后生成备份，将备份保存到其他机器，并验证恢复后可从核算结果下载原始输入。

## 账号权限

| 角色 | 平台能力 |
| --- | --- |
| 管理员 | 管理账号、创建场景、提交仿真任务、运行政策推演和查看自己的报告 |
| 普通用户 | 创建场景、提交仿真任务、运行政策推演和查看自己的报告 |

用户可在 `/register` 提交注册申请。新申请默认是待审核的普通用户。管理员在「用户管理」中审核并启用，可通过列表中的角色下拉框调整角色。注册时设置的密码在审核通过后即可用于登录。

管理员也可直接建号、编辑、启停、删除账号或重置密码。用户使用管理员设置的临时密码登录时须改密。账号停用、删除、角色变更和重置密码时撤销旧会话。会话使用 12 小时有效的 HttpOnly Cookie，审计表 `auth_audit_log` 保留注册、审核、登录、退出、改密和管理操作。

健康检查、首次设置、注册、登录和退出支持匿名请求。业务接口要求有效会话。命令行调用先向 `POST /api/auth/login` 提交 `{"username":"…","password":"…"}`，保存响应 Cookie 并随业务请求发送。持临时密码的账号须在调用业务接口前完成改密。

- `GET /api/auth/setup` 查询首次设置状态。`POST /api/auth/setup` 通过本机设置入口创建首个管理员并签发会话。
- `POST /api/auth/register` 接收 `username`、`displayName`、`password`，提交成功返回 201，审核后再登录。
- `POST /api/auth/login`、`POST /api/auth/logout`、`GET /api/auth/session`、`POST /api/auth/password`
- `GET|POST /api/users`、`PATCH|DELETE /api/users/{id}`，仅限管理员

从 `backend/` 运行 `go test ./...`。要同时验证 PostgreSQL 端到端流程，将 `ACCOUNT_TEST_DATABASE_URL` 指向允许创建临时 schema 的测试库。设置 `EFFICACY_TEST_WORKBOOK` 为项目核算工作簿的绝对路径，并通过 `TOPIC1_DIR` 指定仿真目录，可同时验证真实工作簿上传和归档。

Package layout:

- `cmd/server`: process entry point and configuration.
- `internal/router`: HTTP routes, request validation and response handling.
- `internal/model`: request, result and persisted data structures.
- `internal/store`: JSON workspace state, PostgreSQL file and draft records, and durable file storage.
- `internal/auth`: PostgreSQL account storage, passwords, sessions and auditing.
- `internal/game`: pure-strategy solver and best-response trajectory.
- `internal/middleware`: request logging and panic recovery.

Tests live next to the code they cover (`*_test.go`), following Go conventions.

Endpoints:

- `GET /api/health`
- `GET|PUT /api/scenes/{id}/policy`
- `POST /api/scenes/{id}/game`
- `GET /api/scenes/{id}/trace`
- `GET|POST /api/scenes` for custom CSV-backed scenes
- `GET|PUT /api/scenes/{id}/status` for manual status overrides
- `GET|PUT /api/scenes/{id}/documents/{kind}` for optimization, stakeholder,
  incentive, load-response, game-input, policy-tool and runtime-data documents
- `GET|PUT /api/setup-draft`
- `GET|POST /api/tasks` (new tasks remain queued)
- `POST /api/uploads` (`multipart/form-data`, field `file`, up to 5 MB,
  `.csv`, `.bpa` or `.cime`); `GET /api/uploads/{id}` retrieves the file
- `GET /api/models` 查询模型状态。`GET /api/reports` 返回当前账号的政策推演报告，历史上未记录归属的推演继续由管理员在对应场景的推演记录中查看。
- `GET|POST /api/scenes/{sceneId}/policy-runs` lists or evaluates policies for the six built-in scenes, with paired baseline and candidate results. `GET /api/scenes/{sceneId}/policy-runs/{runId}` returns frozen inputs and model-specific settlements. Inputs and history are isolated by scene. The workspace now submits model=asset-policy with the five policy categories in values and asset-policy-v1 raw scene data. The Python adapter generates operational outcomes and payoffs before solving the constrained game. Explicit payoff-table and paper VPP requests without this model selector remain compatible. Their `market-context` input is required; unavailable data returns 422. Legacy records without sceneId remain VPP records.
- `POST /api/algorithms/topic2-game` evaluates one scene and one policy using
  the paper's RA-HMASAC actors and constrained market clearing. The backend
  starts a local Python worker on demand and reuses it across requests. See the
  [model guide](../simulation/README.md) for setup, inputs, outputs and validation.
- Annual efficacy file upload, NDJSON ingest and result lookup are documented in
  [the Topic 1 guide](../simulation/TOPIC1.md).
- Other registered `POST /api/algorithms/{kind}` routes return `501 not_implemented` until the
  corresponding optimization, simulation, evaluation or report engine is wired

The separate manual-payoff game request contains `actors` plus `before` and `after` arrays of
`{outside, inside, synergy}`. It returns pure-strategy equilibria and the
post-policy sequential best-response trajectory. Policy parameters are stored
as provided; policy-to-payoff mapping uses the separate market model. Annual efficacy scoring uses submitted annual data. Custom scenes, manual status, drafts and queued task records are persisted. Task advancement awaits the simulation scheduler. The frontend uses static examples for preset metrics and report templates.
