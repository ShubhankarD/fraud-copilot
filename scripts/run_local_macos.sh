#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
command -v python3 >/dev/null || { echo "python3 missing"; exit 1; }
command -v node >/dev/null || { echo "node missing"; exit 1; }
command -v npm >/dev/null || { echo "npm missing"; exit 1; }

if [[ ! -d .venv ]]; then python3 -m venv .venv; fi
source .venv/bin/activate
python3 -m pip install -U pip
pip install -r server/requirements.txt

if [[ -f web/package-lock.json ]]; then npm ci --prefix web; else npm install --prefix web; fi

export PORT_API="${PORT_API:-8001}"
export PORT_WEB="${PORT_WEB:-3001}"
export OLLAMA_HOST="${OLLAMA_HOST:-http://localhost:11434}"
export NEXT_PUBLIC_API_BASE="http://localhost:${PORT_API}"
export NEXT_PUBLIC_OLLAMA_HOST="${OLLAMA_HOST}"

# write envs if missing
[[ -f server/.env ]] || cat > server/.env <<EOF
OPENAI_API_KEY=
OLLAMA_HOST=${OLLAMA_HOST}
LOG_LEVEL=info
CORS_ORIGINS=http://localhost:${PORT_WEB}
EOF

[[ -f web/.env.local ]] || cat > web/.env.local <<EOF
NEXT_PUBLIC_API_BASE=http://localhost:${PORT_API}
NEXT_PUBLIC_OLLAMA_HOST=${OLLAMA_HOST}
EOF

echo "Starting API on :${PORT_API}"
uvicorn server.main:app --host 127.0.0.1 --port "${PORT_API}" --reload &
API_PID=$!
trap "kill ${API_PID} 2>/dev/null || true" EXIT

echo "Starting Next.js on :${PORT_WEB}"
npm run dev --prefix web -- -p "${PORT_WEB}"
