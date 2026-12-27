# syntax=docker/dockerfile:1

FROM node:20-bookworm-slim AS builder
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

RUN npm ci

COPY apps/api apps/api
COPY apps/web apps/web

# Generate Prisma Client for the target CPU architecture (arm64 or amd64)
RUN npm run db:generate

# Build API (dist/) and Web (dist/) with empty VITE_API_URL for same-origin /api requests
ENV VITE_API_URL=""
# Allow the TypeScript/Vite build to use swap on small (1 GB) VMs
ENV NODE_OPTIONS="--max-old-space-size=2048"
RUN npm run build

FROM node:20-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

# Install API workspace dependencies (keeps Prisma CLI pinned to lockfile for migrate deploy, without Vite/React dev bloat)
RUN npm ci --workspace @factory/api --include=dev

# Copy Prisma schema/migrations, generated client, and compiled API + Web artifacts
COPY --from=builder /app/apps/api/prisma apps/api/prisma
COPY --from=builder /app/node_modules/.prisma node_modules/.prisma
COPY --from=builder /app/apps/api/dist apps/api/dist
COPY --from=builder /app/apps/web/dist apps/web/dist
COPY scripts/docker-entrypoint.sh scripts/docker-entrypoint.sh

RUN chmod +x scripts/docker-entrypoint.sh \
  && chown -R node:node /app

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["./scripts/docker-entrypoint.sh"]
