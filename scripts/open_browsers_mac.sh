#!/usr/bin/env bash
set -euo pipefail

APP_URL="http://127.0.0.1:3001"
LANGFUSE_URL="http://127.0.0.1:3030"

echo "Waiting for app at ${APP_URL}..."
while ! curl -sf ${APP_URL} >/dev/null 2>&1; do sleep 1; done
echo "App is up. Waiting for Langfuse at ${LANGFUSE_URL}..."
while ! curl -sf ${LANGFUSE_URL} >/dev/null 2>&1; do sleep 1; done
echo "Both services are reachable. Opening browser..."

# Prefer Chromium, then Google Chrome, then fall back to `open`
if [ -d "/Applications/Chromium.app" ] || command -v chromium >/dev/null 2>&1; then
  /usr/bin/osascript <<EOF
tell application "Chromium"
  activate
  set newWindow to make new window
  tell newWindow
    set URL of active tab to "${APP_URL}"
    make new tab at end of tabs with properties {URL:"${LANGFUSE_URL}"}
  end tell
end tell
EOF
  exit 0
fi

if [ -d "/Applications/Google Chrome.app" ] || command -v google-chrome >/dev/null 2>&1; then
  /usr/bin/osascript <<EOF
tell application "Google Chrome"
  activate
  set newWindow to make new window
  tell newWindow
    set URL of active tab to "${APP_URL}"
    make new tab at end of tabs with properties {URL:"${LANGFUSE_URL}"}
  end tell
end tell
EOF
  exit 0
fi

# Final fallback: open URLs using `open` (may reuse an existing browser window)
open -a "Chromium" "${APP_URL}" "${LANGFUSE_URL}" || open -a "Google Chrome" "${APP_URL}" "${LANGFUSE_URL}" || (open "${APP_URL}" && open "${LANGFUSE_URL}")
