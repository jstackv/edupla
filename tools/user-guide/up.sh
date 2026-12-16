#!/usr/bin/env bash
# Starts MongoDB + the EDUPLA backend + the built frontend for the user-guide tooling.
# Usage:  source tools/user-guide/up.sh   (stop with: down)
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MONGOD="${MONGOD_BIN:-/tmp/mongo/root/envs/mg/bin/mongod}"
DBPATH="${MONGO_DBPATH:-/tmp/mongo/data}"
mkdir -p "$DBPATH"
pgrep -f "mongod --dbpath $DBPATH" >/dev/null || ("$MONGOD" --dbpath "$DBPATH" --bind_ip 127.0.0.1 --port 27017 --nounixsocket --quiet >/tmp/mongod.log 2>&1 &)
export MONGODB_URI=mongodb://127.0.0.1:27017 DB_NAME=${DB_NAME:-edupla_demo} JWT_SECRET=demo_secret_key_1234567890 PORT=5000 NODE_ENV=development APP_URL=http://localhost:3000 ALLOWED_ORIGINS=http://localhost:3000
for i in $(seq 1 40); do (echo > /dev/tcp/127.0.0.1/27017) 2>/dev/null && break; sleep 0.5; done
[ "$SEED" = "1" ] && (cd "$ROOT" && node tools/user-guide/seed.js 2>&1 | tail -1)
if [ "$1" != "--no-backend" ]; then
  (cd "$ROOT/backend" && node server.js >/tmp/backend.log 2>&1 &)
  for i in $(seq 1 60); do curl -s -m 2 localhost:5000/api/health >/dev/null && break; sleep 0.5; done
fi
if [ "$1" != "--no-frontend" ] && [ "$1" != "--no-backend" ] && [ -d "$ROOT/frontend/dist" ]; then
  (cd "$ROOT/frontend" && npx vite preview --port 3000 --strictPort >/tmp/frontend.log 2>&1 &)
  for i in $(seq 1 40); do curl -s -m 2 localhost:3000 >/dev/null && break; sleep 0.5; done
fi
down() { pkill -f "vite preview" 2>/dev/null; pkill -f "node server.js" 2>/dev/null; pkill mongod 2>/dev/null; sleep 3; }
echo "services up"
