#!/bin/bash
# Sets up the ASKI app on the first run, then starts it.
# Run it from Terminal:   bash start.sh
# Stop everything with Ctrl+C. Run the same command again to start it next time.

cd "$(dirname "$0")" || exit 1

say() { printf '\n==> %s\n' "$1"; }

# 1. Node.js 20 or newer
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js isn't installed. Install the LTS version from https://nodejs.org, then run this again."
  exit 1
fi
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Your Node.js is $(node -v). Install the LTS version (v20 or newer) from https://nodejs.org, then run this again."
  exit 1
fi

# 2. Database link (asked once, saved in backend/.env)
if grep -q '^DATABASE_URL=PASTE_' backend/.env; then
  say "Paste your MongoDB connection string and press Enter"
  echo "(From Atlas: Connect > Drivers, with your database user's password filled in.)"
  read -r DBURL
  case "$DBURL" in
    mongodb://*|mongodb+srv://*) ;;
    *) echo "That doesn't look like a MongoDB connection string. It should start with mongodb+srv://. Run this again to retry."; exit 1 ;;
  esac
  case "$DBURL" in
    *"<"*">"*) echo "The link still has a placeholder such as <db_password>. Put your real database password in its place, then run this again."; exit 1 ;;
  esac
  DBURL="$DBURL" node -e '
    const fs = require("fs");
    const file = "backend/.env";
    const text = fs.readFileSync(file, "utf8");
    fs.writeFileSync(file, text.replace(/^DATABASE_URL=.*$/m, () => "DATABASE_URL=\"" + process.env.DBURL + "\""));
  ' || exit 1
  echo "Saved to backend/.env."
fi

# 3. Install packages (first run only)
for app in backend frontend admin; do
  if [ ! -d "$app/node_modules" ]; then
    say "Installing $app packages (this can take a few minutes)"
    (cd "$app" && npm install --no-audit --no-fund) || {
      echo "Installing $app packages failed. Check your internet connection, then run this again."
      exit 1
    }
  fi
done

# 4. Demo accounts (first run only)
if [ ! -f backend/.seeded ]; then
  say "Creating demo accounts in the database"
  SEED_OUT=$(cd backend && npm run seed 2>&1)
  if echo "$SEED_OUT" | grep -q "Seed complete"; then
    touch backend/.seeded
    echo "Demo accounts ready."
  elif echo "$SEED_OUT" | grep -qiE "ENOTFOUND|ECONNREFUSED|ETIMEDOUT|querySrv|Server selection|timed out|bad auth|authentication failed|whitelist"; then
    echo "$SEED_OUT" | tail -n 20
    echo
    echo "Couldn't reach the database. In Atlas, check that Network Access lists your current IP address"
    echo "and that the password in the link is right. To change the link, edit DATABASE_URL in backend/.env,"
    echo "then run this again."
    exit 1
  else
    echo "$SEED_OUT" | tail -n 20
    echo
    echo "The database connection works, but adding some demo data failed (error above)."
    echo "Starting the app anyway. It will try the demo data again next time."
  fi
fi

# 5. Start the backend, website and admin portal together
say "Starting the backend (port 8000), website (port 3000) and admin portal (port 3001). Press Ctrl+C to stop."
trap 'trap - INT TERM; echo; echo "Stopping..."; kill 0' INT TERM
prefix() { while IFS= read -r line || [ -n "$line" ]; do printf '[%s] %s\n' "$1" "$line"; done; }
(cd backend && npm run dev 2>&1 | prefix backend) &
(cd frontend && npm run dev 2>&1 | prefix website) &
(cd admin && npm run dev 2>&1 | prefix admin) &

# Open the website once it responds
(
  until curl -s -o /dev/null http://localhost:3000; do sleep 2; done
  echo
  echo "Ready: website http://localhost:3000   admin portal http://localhost:3001"
  echo "Demo logins (password Password123!): student1@example.com, tutor_approved@example.com, admin@aski.com"
  if command -v open >/dev/null 2>&1; then open http://localhost:3000; fi
) &
wait
