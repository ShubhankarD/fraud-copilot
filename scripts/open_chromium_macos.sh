#!/usr/bin/env bash
set -e
APP_URL="${1:-http://localhost:3001}"
if open -Ra "Chromium"; then
  open -a "Chromium" "$APP_URL"
elif open -Ra "Google Chrome"; then
  open -a "Google Chrome" "$APP_URL"
else
  echo "Chromium/Chrome not found. Opening with default browser."
  open "$APP_URL"
fi
