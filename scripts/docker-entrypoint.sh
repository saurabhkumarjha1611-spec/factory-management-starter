#!/bin/sh
set -eu

echo "[entrypoint] Applying Prisma migrations..."
./node_modules/.bin/prisma migrate deploy --schema=apps/api/prisma/schema.prisma

echo "[entrypoint] Starting Team Syon ERP server..."
exec node apps/api/dist/server.js
