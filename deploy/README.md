# 单服务器 Docker Compose 部署

根目录的 `docker-compose.yml` 定义了 `postgres`、`backend` 和 `web` 服务。Compose 从 PostgreSQL 官方镜像创建数据库服务，后端通过内部地址 `postgres:5432` 连接。

## 启动平台

在安装并启动 Docker Engine 和 Docker Compose 插件的服务器上，从项目根目录准备配置：

```sh
test -f .env || cp .env.example .env
```

在 `.env` 为 `POSTGRES_PASSWORD` 设置随机的数据库密码，然后启动平台。

```sh
docker compose up -d --build
```

容器依次启动 PostgreSQL、后端和网页。PostgreSQL 首次启动时建立 `platform` 数据库，后端连接后自动建表。

空数据库首次部署时，在服务器本机打开 `http://127.0.0.1:8081/setup`。填写管理员账号、姓名和至少 15 个字符的密码，然后点击「创建并登录」。设置端口可通过 `ADMIN_SETUP_PORT` 修改，默认只发布到服务器的 `127.0.0.1`。

服务器没有浏览器时，可以从自己的电脑建立 SSH 转发。保持终端连接，再打开本机的 `http://127.0.0.1:8081/setup`。

```sh
ssh -L 8081:127.0.0.1:8081 部署账号@服务器地址
```

创建成功后，普通访问入口 `http://127.0.0.1:8080/login` 即可用于登录。对外 HTTPS 反向代理应转发到普通访问端口 `WEB_PORT`。

无人值守部署可以在 `.env` 设置 `BOOTSTRAP_ADMIN_USERNAME` 和 `BOOTSTRAP_ADMIN_PASSWORD`。后端启动时预置管理员，使用该临时密码首次登录时需要更换密码。

## 单独启动 PostgreSQL

```sh
docker compose up -d postgres
docker compose exec postgres psql -U platform -d platform
```

PostgreSQL 默认供同一个 Compose 网络中的服务访问。数据库保存在 `pg-data` 卷中，平台状态、上传附件和核算原始文件保存在 `workspace-data` 卷中。用相同的配置重新启动可复用这些数据卷。已有数据库卷使用初始化时设置的数据库密码。备份时，将数据库和业务文件作为同一恢复点处理。

## 对外访问

默认只在宿主机回环地址发布网页。供用户访问时，可通过服务器的 HTTPS 反向代理转发到该端口，保留浏览器请求的 `Host`，并在 `.env` 设置 `COOKIE_SECURE=true` 后重新启动。反向代理应允许项目所需的上传大小，年度核算流式提交上限为 24 MiB。

要更换本机访问端口，可修改 `.env` 中的 `WEB_PORT`。
