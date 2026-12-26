#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p .private
export PORT=3000
test "${CODESPACES:-}" = true || { echo "Outside Codespaces, use npm start."; exit 1; }
test -n "${CODESPACE_NAME:-}" || { echo "Codespace name missing"; exit 1; }
domain="${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
address="https://${CODESPACE_NAME}-3000.${domain}/"
if curl --noproxy '*' --silent --max-time 2 -I http://127.0.0.1:3000/ | grep -iq '^X-Booonana-Login: required'; then
  echo "Booonana Office • $address"
  exit 0
fi
node scripts/build.mjs
# Keep provider tokens out of the web and media processes.
unset GITHUB_TOKEN GH_TOKEN
nohup node src/server.mjs >.private/office.log 2>&1 </dev/null &
pid=$!
for i in {1..45}; do
  if ! kill -0 "$pid" 2>/dev/null; then break; fi
  if curl --noproxy '*' --silent --max-time 2 -I http://127.0.0.1:3000/ | grep -iq '^X-Booonana-Login: required'; then
    echo "Booonana Office • $address"
    echo "Ports → 3000 → Private → Open in Browser"
    exit 0
  fi
  sleep 1
done
echo "Check .private/office.log for startup errors."
exit 1
