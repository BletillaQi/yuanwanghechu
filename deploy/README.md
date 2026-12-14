# 单服务器 Docker Compose 部署

根目录的 `docker-compose.yml` 定义了 `postgres`、`backend` 和 `web` 服务。Compose 从 PostgreSQL 官方镜像创建数据库服务，后端通过内部地址 `postgres:5432` 连接。

## 启动平台

在安装并启动 Docker Engine 和 Docker Compose 插件的服务器上，从项目根目录准备配置：

```sh
test -f .env || cp .env.example .env
```

编辑 `.env`，为 `POSTGRES_PASSWORD` 和 `BOOTSTRAP_ADMIN_PASSWORD` 设置不同的随机密码。首次登录用的管理员密码至少 15 个字符。然后运行：

```sh
docker compose up -d --build
```

容器依次启动 PostgreSQL、后端和网页。PostgreSQL 首次启动时建立 `platform` 数据库，后端连接后自动建表。默认从服务器的 `http://127.0.0.1:8080/login` 访问，首次登录使用 `admin` 和设置的临时密码。

## 单独启动 PostgreSQL

```sh
docker compose up -d postgres
docker compose exec postgres psql -U platform -d platform
```

PostgreSQL 默认供同一个 Compose 网络中的服务访问。数据库保存在 `pg-data` 卷中，平台状态、上传附件和核算原始文件保存在 `workspace-data` 卷中。用相同的配置重新启动可复用这些数据卷。已有数据库卷使用初始化时设置的数据库密码。备份时，将数据库和业务文件作为同一恢复点处理。

## 对外访问

默认只在宿主机回环地址发布网页。供用户访问时，可通过服务器的 HTTPS 反向代理转发到该端口，保留浏览器请求的 `Host`，并在 `.env` 设置 `COOKIE_SECURE=true` 后重新启动。反向代理应允许项目所需的上传大小，年度核算流式提交上限为 24 MiB。

要更换本机访问端口，可修改 `.env` 中的 `WEB_PORT`。
