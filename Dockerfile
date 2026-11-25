# syntax=docker/dockerfile:1

# Node pinned by digest: Vite 8 needs ^20.19 || >=22.12.
ARG NODE_IMAGE=node:22-bookworm-slim@sha256:4b150b48b4116e2a22f2c39cc27025fbf4f153e2078fd3b14d159fdb5c7279da
ARG CADDY_IMAGE=caddy:2.10-alpine

FROM ${NODE_IMAGE} AS dev

# pnpm is installed at build time, so no package manager is ever fetched at runtime.
ARG PNPM_VERSION=12.16.1
RUN npm install --global "pnpm@${PNPM_VERSION}" && pnpm --version

# Development workspace: no source is copied into the image, so the container always
# runs the code from the mount, with dependencies resolved inside the volume.
WORKDIR /app
EXPOSE 5173
HEALTHCHECK --interval=10s --timeout=5s --retries=30 --start-period=60s   CMD node -e "fetch('http://127.0.0.1:5173/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["sh", "-c", "pnpm install --frozen-lockfile && pnpm dev"]

FROM dev AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Production-like image: the build served by Caddy on the dev port, as a non-root user.
FROM ${CADDY_IMAGE} AS static
ENV XDG_DATA_HOME=/tmp/caddy XDG_CONFIG_HOME=/tmp/caddy
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
USER 65534:65534
EXPOSE 5173
HEALTHCHECK --interval=10s --timeout=5s --retries=30 CMD wget -q --spider http://127.0.0.1:5173/ || exit 1
