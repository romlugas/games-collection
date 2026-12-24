# syntax=docker/dockerfile:1.7
#
# Games Collection — single image (Fastify API + React SPA), linux/amd64 + linux/arm64.
#
#   docker build -t games-collection .
#   docker buildx build --platform linux/amd64,linux/arm64 -t <registry>/games-collection:latest --push .
#
# Platform-independent work (Vite build, TypeScript compile) runs on the build
# host's native platform ($BUILDPLATFORM) so multi-arch builds stay fast.
# Only the production node_modules — which contain the better-sqlite3 native
# addon — are installed on the *target* platform.

ARG NODE_IMAGE=node:22-bookworm-slim

# ---------- 1. Frontend: build static SPA -> /src/frontend/dist ----------
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS frontend-build
WORKDIR /src/frontend
COPY frontend/package*.json ./
COPY frontend/vendor/ ./vendor/
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ARG VITE_DEVELOP_SHA=""
RUN npm run build

# ---------- 2. Backend: compile TypeScript -> /src/backend/dist ----------
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS backend-build
WORKDIR /src/backend
COPY backend/package*.json ./
# Native addons are not needed to compile TS; the runtime deps are installed
# for the target platform in the next stage.
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY backend/ ./
RUN npm run build

# ---------- 3. Backend production deps for the TARGET platform ----------
FROM ${NODE_IMAGE} AS backend-deps
# Toolchain is required: better-sqlite3 publishes no prebuilt binaries, so
# `npm ci` always compiles it from source with node-gyp (python3, make, g++).
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund \
 && npm cache clean --force

# ---------- 4. Runtime ----------
FROM ${NODE_IMAGE} AS runtime
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /data \
 && chown node:node /data

ARG VITE_DEVELOP_SHA=""
ENV ATLAS_DEVELOP_SHA=$VITE_DEVELOP_SHA \
    NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data \
    STATIC_DIR=/app/public \
    TZ=UTC

WORKDIR /app/backend
COPY --from=backend-deps  /app/backend/node_modules ./node_modules
# Keep this COPY: the backend reads its version from /app/backend/package.json
# (GET /api/version, ADR-14). release.yml checks tag = backend + frontend versions.
COPY --from=backend-build /src/backend/package.json ./package.json
COPY --from=backend-build /src/backend/dist ./dist
COPY --from=frontend-build /src/frontend/dist /app/public

# Default non-root user (uid 1000). docker-compose.yml overrides this with
# PUID:PGID so files in the bind-mounted /data belong to your NAS user.
USER node
# Exercise both native modules on each target architecture before shipping.
RUN node --input-type=module -e "import Database from 'better-sqlite3'; import { hashPassword, verifyPassword } from './dist/password.js'; const db = new Database(':memory:'); db.close(); const p='build-fixture'; if (!await verifyPassword(await hashPassword(p),p)) process.exit(1)"
VOLUME ["/data"]
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(async r=>process.exit(r.ok&&(await r.json()).ready!==false?0:1)).catch(()=>process.exit(1))"

# tini = PID 1: forwards SIGTERM so `docker stop` shuts down cleanly (SQLite).
ENTRYPOINT ["/usr/bin/tini", "--"]
# Runs the "main" entry of backend/package.json (e.g. dist/index.js).
CMD ["node", "."]
