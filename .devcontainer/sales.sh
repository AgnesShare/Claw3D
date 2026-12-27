#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
test "$CODESPACES" = true
mkdir -p .private
node scripts/build.mjs
node --test test/prospect.test.mjs
answer=''
if [[ -n "${OPENAI_API_KEY:-}" && "${ENABLE_OPENAI:-1}" != 0 ]]; then
  echo '授权今天起 7 个日历日，每天 09:00 MYT 后运行时最多一次 OpenAI 付费联网搜索，最多 5 家，每次最多输出 700 token。只发送地区、行业，不联系商家。'
  read -r -p '输入 YES 启用，每日共享 3 次额度。回车保持原设置。 ' answer </dev/tty
else
  echo '未启用 OpenAI。请在 Codespaces Secrets 设置 OPENAI_API_KEY 后重启，进入商务启用自动获客。'
fi
for pid in $(pgrep -u "$(id -u)" -f '^([^ ]*/)?node src/server[.]mjs$' || true); do
  if [[ "$(readlink "/proc/$pid/cwd")" = "$PWD" ]]; then
    kill -TERM "$pid"
    for i in {1..30}; do kill -0 "$pid" 2>/dev/null || break; sleep 0.2; done
    if kill -0 "$pid" 2>/dev/null; then echo '请等待旧服务退出'; exit 1; fi
  fi
done
if [[ "$answer" = YES ]]; then
  node --input-type=module <<'JS'
import {DatabaseSync,backup} from 'node:sqlite'
import {apply,initial} from './src/agents.mjs'
const db=new DatabaseSync('.private/office.sqlite')
await backup(db,'.private/before-sales-'+Date.now()+'.sqlite')
db.exec('BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS office (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)')
const row=db.prepare('SELECT data FROM office WHERE id=1').get()
const s=row?JSON.parse(row.data):initial()
apply(s,{type:'prospecting',enable:true,confirm:true},new Date().toISOString(),true)
delete s.jobs
db.prepare('INSERT OR REPLACE INTO office VALUES(1,?)').run(JSON.stringify(s))
db.exec('COMMIT')
db.close()
console.log('自动获客已开启至',s.prospectUntil,'MYT')
JS
fi
bash .devcontainer/start.sh
