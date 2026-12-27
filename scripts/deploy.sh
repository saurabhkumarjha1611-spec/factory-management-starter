#!/usr/bin/env bash
# One-click deploy: commit (optional) -> push to GitHub -> backup DB -> rebuild & restart on the Oracle VM.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SSH_KEY="${DEPLOY_SSH_KEY:-$HOME/Downloads/ssh-key-2026-12-18.key}"
SSH_HOST="${DEPLOY_HOST:-ubuntu@129.154.44.97}"
APP_URL="${DEPLOY_URL:-https://a2os.duckdns.org}"
REMOTE_DIR="/opt/factory-erp"
LOCK_DIR="/tmp/a2os-deploy.lock"

notify() { osascript -e "display notification \"$1\" with title \"A2OS Deploy\" sound name \"${2:-Glass}\"" >/dev/null 2>&1 || true; }
fail() { echo; echo "❌ $1"; notify "Deploy failed: $1" "Basso"; exit 1; }
step() { echo; echo "▶ $1"; }

mkdir "$LOCK_DIR" 2>/dev/null || fail "Another deploy is already running."
trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT

START=$(date +%s)
cd "$REPO_DIR"
echo "A2OS deploy — $(date '+%d %b %Y %H:%M')"
echo "Repo: $REPO_DIR"

# 1. Commit local changes (asks for a message), then push
if [[ -n "$(git status --porcelain)" ]]; then
  step "Uncommitted changes found:"
  git status --short | head -20
  MSG=$(osascript -e 'text returned of (display dialog "You have unsaved (uncommitted) changes. Commit message for this deploy:" default answer "Update '"$(date '+%d %b %Y %H:%M')"'" buttons {"Cancel", "Commit & Deploy"} default button "Commit & Deploy" with title "A2OS Deploy")' 2>/dev/null) || fail "Cancelled."
  [[ -n "$MSG" ]] || fail "Empty commit message."
  git add -A
  git commit -q -m "$MSG"
  echo "Committed: $MSG"
fi

step "Pushing to GitHub…"
git push -q origin main || fail "git push failed (check your internet / GitHub login)."
LOCAL_SHA=$(git rev-parse --short HEAD)
echo "Pushed $LOCAL_SHA"

# 2. Backup, pull, rebuild and restart on the VM
step "Deploying on the server (backup → pull → build → restart). This takes ~8–15 min…"
ssh -i "$SSH_KEY" -o BatchMode=yes -o ConnectTimeout=20 -o ServerAliveInterval=30 "$SSH_HOST" "set -e
  cd $REMOTE_DIR
  echo '  • Backing up database…'; sudo ./scripts/backup-db.sh | sed 's/^/    /'
  echo '  • Pulling latest code…'; git pull -q --ff-only; echo \"    now at \$(git log --oneline -1)\"
  echo '  • Building app image…'
  if ! sudo docker compose build --progress=plain app > /tmp/a2os-build.log 2>&1; then
    echo '    BUILD FAILED — last lines:'; tail -30 /tmp/a2os-build.log | sed 's/^/    /'; exit 1
  fi
  echo '    build OK'
  echo '  • Restarting app…'; sudo docker compose up -d app 2>&1 | tail -1 | sed 's/^/    /'
  sudo docker image prune -f >/dev/null 2>&1 || true
" || fail "Server step failed — see the log above."

# 3. Health check
step "Waiting for $APP_URL to come back…"
for i in $(seq 1 36); do
  if curl -fsS -m 5 "$APP_URL/api/health" 2>/dev/null | grep -q '"status":"ok"'; then
    MINS=$(( ($(date +%s) - START) / 60 ))
    echo; echo "✅ Live: $APP_URL  (commit $LOCAL_SHA, took ${MINS} min)"
    notify "Deployed $LOCAL_SHA in ${MINS} min ✅"
    exit 0
  fi
  sleep 5
done
ssh -i "$SSH_KEY" -o BatchMode=yes "$SSH_HOST" "cd $REMOTE_DIR && sudo docker compose logs --tail 30 app" || true
fail "App did not become healthy within 3 minutes — see logs above."
