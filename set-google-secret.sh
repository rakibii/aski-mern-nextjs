#!/usr/bin/env bash
# Saves the Google OAuth client secret into backend/.env.
# Copy the secret in Google Cloud first (copy icon), then run:  bash set-google-secret.sh
cd "$(dirname "$0")" || exit 1
ENV_FILE="backend/.env"

# 1) Try the clipboard first.
S="$(pbpaste 2>/dev/null | tr -d '[:space:]')"

# 2) If the clipboard doesn't hold a secret, ask for it (typing is hidden).
if [[ "$S" != GOCSPX-* ]]; then
  echo "No Google client secret found on the clipboard."
  read -rsp "Paste it here (starts with GOCSPX-), then press Enter: " S; echo
  S="$(printf '%s' "$S" | tr -d '[:space:]')"
fi

if [[ "$S" != GOCSPX-* ]]; then
  echo "That doesn't look like a Google client secret (it should start with GOCSPX-). Nothing was saved."
  exit 1
fi

if grep -q '^GOOGLE_CLIENT_SECRET=' "$ENV_FILE"; then
  awk -v s="$S" '/^GOOGLE_CLIENT_SECRET=/{print "GOOGLE_CLIENT_SECRET=" s; next}1' "$ENV_FILE" > "$ENV_FILE.tmp" \
    && cat "$ENV_FILE.tmp" > "$ENV_FILE" && rm -f "$ENV_FILE.tmp"
else
  printf '\nGOOGLE_CLIENT_SECRET=%s\n' "$S" >> "$ENV_FILE"
fi

if grep -q "^GOOGLE_CLIENT_SECRET=GOCSPX-" "$ENV_FILE"; then
  pbcopy < /dev/null 2>/dev/null   # clear the clipboard
  touch backend/app.js             # makes the running backend restart and load the secret
  echo "Saved. The backend is restarting with the new secret."
else
  echo "Something went wrong. Nothing was saved."
  exit 1
fi
