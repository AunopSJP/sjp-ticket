# syntax=docker/dockerfile:1
#
# Build context ต้องเป็น root ของ monorepo (npm workspaces) ไม่ใช่ ./frontend
# เพราะ lockfile มีอยู่ตัวเดียวที่ root และ frontend depend on @it-ticket/shared (workspace)
# ดู docker-compose.prod.yml: build.context ต้องเป็น "." และ dockerfile ต้องเป็น "frontend/Dockerfile"

# ---- Stage 1: build ----
# Angular CLI 22 เช็ค Node version ตรงๆ ก่อน build - node:20 จะ build fail ต้องเป็น 22 ขึ้นไป
FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
COPY shared/package.json ./shared/package.json
COPY frontend/package.json ./frontend/package.json
RUN npm ci --workspace=frontend --workspace=shared --include-workspace-root

COPY shared ./shared
COPY frontend ./frontend
RUN npm run build --workspace=shared
RUN npm run build --workspace=frontend -- --configuration production

# ---- Stage 2: runtime (nginx) ----
FROM nginx:1.27-alpine AS runtime

RUN rm -f /etc/nginx/conf.d/default.conf
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

# Angular 22 ("application" builder) ใส่ output ไว้ที่ dist/<project-name>/browser
COPY --from=build /app/frontend/dist/it-ticket/browser /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:80/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
