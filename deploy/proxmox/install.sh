#!/usr/bin/env bash
# Installs Restaurandom inside a fresh Debian 12 or Ubuntu 24.04 LXC container
# or VM on Proxmox. Run as root inside the container:
#
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/kennethcarbonell/restaurandom/main/deploy/proxmox/install.sh)"
#
# Safe to run again: it updates the app and keeps your data and .env.
set -euo pipefail

APP_DIR=/opt/restaurandom
REPO=https://github.com/kennethcarbonell/restaurandom.git

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this as root inside the container." >&2
  exit 1
fi

echo "==> Installing Docker (if needed)"
if ! command -v docker >/dev/null 2>&1; then
  apt-get update
  apt-get install -y ca-certificates curl git
  curl -fsSL https://get.docker.com | sh
fi
command -v git >/dev/null 2>&1 || { apt-get update && apt-get install -y git; }
systemctl enable --now docker

echo "==> Getting Restaurandom into $APP_DIR"
if [ -d "$APP_DIR/.git" ]; then
  # Updating: back up the data first (keeps only the newest few backups).
  [ -x "$APP_DIR/deploy/backup.sh" ] && "$APP_DIR/deploy/backup.sh"
  git -C "$APP_DIR" pull --ff-only
else
  git clone "$REPO" "$APP_DIR"
fi
cd "$APP_DIR"

if [ ! -f .env ]; then
  cp .env.example .env
  echo
  read -r -p "Geoapify API key (Enter to skip, add later in $APP_DIR/.env): " key || true
  [ -n "${key:-}" ] && sed -i "s/^GEOAPIFY_API_KEY=.*/GEOAPIFY_API_KEY=$key/" .env
  read -r -s -p "App password (Enter for none): " pw || true
  echo
  [ -n "${pw:-}" ] && sed -i "s/^APP_PASSWORD=.*/APP_PASSWORD=$pw/" .env
fi

echo "==> Starting"
# Use the prebuilt image when it's available, otherwise build here.
if docker compose pull 2>/dev/null; then
  docker compose up -d
  docker image prune -f >/dev/null
else
  docker compose up -d --build
fi

ip=$(hostname -I | awk '{print $1}')
port=$(grep -E '^HOST_PORT=' .env | cut -d= -f2)
echo
echo "Restaurandom is running at http://${ip}:${port:-8080}"
