# Fraud Analyst Copilot — macOS Demo (Local-First)

This build removes Dev Container complexity so you can run locally on Apple Silicon with your existing **Node/npm** and **Python**.

## Quick Start (macOS)
1. Install prerequisites (Homebrew examples):
   ```bash
   brew install python node
   ```
2. From the repo root:
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r server/requirements.txt

   # If lockfile exists:
   npm ci --prefix web
   # otherwise:
   npm install --prefix web
   ```
3. Set envs (optional):
   - `server/.env`: `OPENAI_API_KEY=...` (optional), `OLLAMA_HOST=http://localhost:11434`, `CORS_ORIGINS=http://localhost:3001`
   - `web/.env.local`: `NEXT_PUBLIC_API_BASE=http://localhost:8001`

4. Run:
   ```bash
   # Terminal 1: Start API backend
   uvicorn server.main:app --host 127.0.0.1 --port 8001 --reload

   # Terminal 2: Start Ollama (if not already running)
   ollama serve
   ollama run llama3:8b

   # Terminal 3: Start frontend
   npm run dev --prefix web -- -p 3001
   open http://localhost:3001
   ```

   - By default, the app uses **Ollama** as the provider and enables streaming for chat.
   - To use OpenAI, set `OPENAI_API_KEY` and switch provider in the UI.
   - Login defaults: email `Subhankara.Dash@pwc.com`, password `StrongPass123!` (see login page for any updates).

> Or use the helper:
> ```bash
> ./scripts/run_local_macos.sh
> ```

## Features
- **Chat UI** with bubbles, typing dots, status pill.
- **Heuristic mode** works with **no API keys**. Optional **Ollama** and **OpenAI** providers share prompts.
- **Streaming SSE** (`GET /stream`) and **non-stream** (`POST /generate`).
 - **Alert Snapshot** panel + **Quick Actions**: Summarize, Next Best Action, Explain Score, Draft SAR, Compliance.
- **CSV upload** to replace the dataset on the fly.

## API Endpoints (FastAPI)
- `GET /health`
 - `GET /cases` — supports `product`, `channel`, `limit` (data rows are alerts)
 - `POST /upload-cases` — multipart CSV
 - `POST /generate` — `{ provider, model, task, case_id, user_message }`
 - `GET /stream` — SSE with `provider`, `model`, `task`, `case_id`, `user_message`

## Provider Notes
- **Ollama (default)**: No API key required. Make sure `ollama serve` is running and the model (e.g., `llama3:8b`) is available. Default provider and streaming are enabled on login.
- **Heuristic**: server-only pure functions producing summaries, actions, SAR drafts, compliance mapping. (No LLM required.)
- **OpenAI**: set `OPENAI_API_KEY`; default model `gpt-4o-mini` (editable in UI).

## Mock Data
 - `server/data/mock_cases.csv` — 100 synthetic rows with columns:
    `case_id, txn_id, timestamp, product, channel, amount_usd, txn_country, merchant, fraud_score, reason_code, rule_hit, customer_segment, tenure_days, prior_disputes, linked_case, sla_target_hours, priority`.

   For quick testing with explicit alert IDs and priorities, see `server/data/mock_cases_alerts_sample.csv` which contains a short sample with both `alert_id` and `priority` columns pre-populated.


## Troubleshooting
- If Next.js install fails, run: `rm -rf web/node_modules web/.next && npm install --prefix web`.
- If SSE or streaming doesn't work, ensure Ollama and the API are running, and that `CORS_ORIGINS` matches the web origin.
- If you see login issues, check the default credentials above or reset your password.
- For Playwright/Chromium demos, install via `npx playwright install chromium` (optional).

---
© Demo use only.
