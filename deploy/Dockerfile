FROM golang:1.26-bookworm AS go-build
WORKDIR /src/backend
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/cmd ./cmd
COPY backend/internal ./internal
RUN mkdir -p /out && CGO_ENABLED=0 go build -trimpath -o /out/platform-api ./cmd/server

FROM python:3.12-slim-bookworm AS backend
WORKDIR /opt/platform
COPY simulation/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt \
    && groupadd --system --gid 10001 platform \
    && useradd --system --uid 10001 --gid platform platform \
    && install -d -m 0700 -o platform -g platform /data /data/uploads
COPY simulation/topic1_efficacy ./simulation/topic1_efficacy
COPY simulation/topic2_game ./simulation/topic2_game
COPY --from=go-build /out/platform-api /usr/local/bin/platform-api
ENV TOPIC1_DIR=/opt/platform/simulation TOPIC2_DIR=/opt/platform/simulation \
    TOPIC1_PYTHON=/usr/local/bin/python TOPIC2_PYTHON=/usr/local/bin/python
USER platform
ENTRYPOINT ["/usr/local/bin/platform-api"]

FROM node:24-bookworm-slim AS web-build
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/index.html frontend/tsconfig*.json frontend/vite.config.ts frontend/dev-login.ts ./
COPY frontend/public ./public
COPY frontend/src ./src
RUN npm run build

FROM nginx:stable-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=web-build /src/frontend/dist /usr/share/nginx/html
