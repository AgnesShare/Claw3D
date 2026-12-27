#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
test "$CODESPACES" = true
mkdir -p .private
node scripts/build.mjs
node --test test/board.test.mjs
for pid in $(pgrep -u "$(id -u)" -f '^([^ ]*/)?node src/server[.]mjs$' || true); do
  if [[ "$(readlink "/proc/$pid/cwd")" = "$PWD" ]]; then
    kill -TERM "$pid"
    for i in {1..30}; do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
    if kill -0 "$pid" 2>/dev/null; then echo '请等待旧服务退出'; exit 1; fi
  fi
done
  bash .devcontainer/start.sh
