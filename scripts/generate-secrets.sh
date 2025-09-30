#!/usr/bin/env bash
set -euo pipefail

# Paths
ENV_FILE=".env"

# Generate random values
NEW_SALT=$(openssl rand -base64 32)
NEW_ENCRYPTION_KEY=$(openssl rand -hex 32)
NEW_NEXTAUTH_SECRET=$(openssl rand -base64 32)

# If .env does not exist, create it
if [ ! -f "$ENV_FILE" ]; then
  echo "No .env found, creating a new one..."
  touch "$ENV_FILE"
fi

# Update or append values in .env
update_env_var() {
  local key=$1
  local value=$2
  if grep -q "^${key}=" "$ENV_FILE"; then
    sed -i.bak "s|^${key}=.*|${key}=${value}|" "$ENV_FILE"
  else
    echo "${key}=${value}" >> "$ENV_FILE"
  fi
}

update_env_var "SALT" "$NEW_SALT"
update_env_var "ENCRYPTION_KEY" "$NEW_ENCRYPTION_KEY"
update_env_var "NEXTAUTH_SECRET" "$NEW_NEXTAUTH_SECRET"

echo "✅ Secrets generated and saved into $ENV_FILE"
