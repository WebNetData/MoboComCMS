#!/bin/sh
# Start of the local development container (docker-compose.local.yml).
#
# The project folder is mounted read-only at /src. Docker Desktop serves a Windows or macOS folder to
# the container far more slowly than the container's own disk, and `next dev` looks at thousands of
# files on every request, so the code is copied to /app once at start and the site runs from there.
# An ordinary restart copies the mounted checkout. The reviewed local container can retain its
# synchronized /app tree across restarts by explicitly selecting the reviewed-source mode.
# Uploads stay on a separate mount.
set -e
cd /app
# Use Webpack for this branch-changing checkout; avoid carrying the large persistent Turbopack cache.
# The modular Admin compiles many route trees in one review; keep the dev worker from
# restarting at Node's small default heap. An explicit operator setting still wins.
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=6144}"

source_mode=/app/.mobocom-local-source-mode
if [ -e "$source_mode" ] || [ -L "$source_mode" ]; then
  if [ ! -f "$source_mode" ] || [ -L "$source_mode" ] ||
    ! printf '%s\n' retain-reviewed-source-v1 | cmp -s - "$source_mode"; then
    echo "Invalid local source mode; existing /app files were left intact." >&2
    exit 1
  fi
  if [ "${MOBOCOM_LOCAL_SKIP_SEED:-false}" != true ] ||
    [ ! -d src ] || [ ! -d public ] || [ ! -d scripts ] ||
    [ ! -f prisma/schema.postgresql.prisma ] || [ ! -f package.json ] ||
    [ ! -f package-lock.json ] || [ ! -f tsconfig.json ] || [ ! -f next.config.js ] ||
    [ ! -f node_modules/.prisma/client/schema.prisma ] || [ ! -x node_modules/.bin/next ]; then
    echo "Reviewed local source, dependencies or skip-seed setting are unavailable; existing /app files were left intact." >&2
    exit 1
  fi
  echo "Keeping the synchronized local source and database."
  exec ./node_modules/.bin/next dev --webpack -p 3000 -H 0.0.0.0
fi

echo "Copying the project into the container..."
rm -rf /app/src /app/public /app/prisma
# tar asks the mounted folder fewer questions per file than cp -a does.
tar -C /src -cf - src public prisma | tar -C /app -xf -
mkdir -p /app/scripts
find /app/scripts -maxdepth 1 -type f -delete
# Only the files directly in scripts/ are needed, not what may lie in folders below it.
for file in /src/scripts/*; do
  if [ -f "$file" ]; then cp "$file" /app/scripts/; fi
done
for file in package.json package-lock.json next.config.js tsconfig.json next-env.d.ts .env; do
  if [ -f "/src/$file" ]; then cp "/src/$file" "/app/$file"; fi
done
[ -d node_modules/next ] || npm ci --ignore-scripts --no-audit --no-fund
node scripts/generate-extensions.mjs
node scripts/generate-db-client.cjs
npx prisma migrate deploy --schema prisma/schema.postgresql.prisma
if [ "${MOBOCOM_LOCAL_SKIP_SEED:-false}" = "true" ]; then
  echo "Keeping existing local data; seed skipped."
else
  node prisma/seed.cjs
fi
exec npx next dev --webpack -p 3000 -H 0.0.0.0
