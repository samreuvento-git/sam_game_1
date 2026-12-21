#!/usr/bin/env bash
# Get new temporary relay (TURN) passwords from Turnix and write them to turn.json,
# which the game loads when it goes online. They expire after 7 days.
#
# On GitHub this runs by itself (.github/workflows/pages.yml) every 2 days and on
# every push, so the published game always has fresh ones; turn.json is not kept in
# git. Run it by hand only to test the relay on your own computer.
#
# The Turnix API token is a secret: it is asked for here (hidden) or read from
# $TURNIX_API_TOKEN, and never written to any file.
set -euo pipefail
cd "$(dirname "$0")/.."

TTL=${TTL:-604800}   # seconds; 604800 = 7 days (Turnix may cap it)
if [ -z "${TURNIX_API_TOKEN:-}" ]; then
  [ -t 0 ] || { echo "TURNIX_API_TOKEN is not set (on GitHub: add it as a repository secret)." >&2; exit 1; }
  read -r -s -p "Turnix API token: " TURNIX_API_TOKEN; echo
fi

tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
curl -sS --fail-with-body -X POST https://turnix.io/api/v1/credentials/ice \
  -H "Authorization: Bearer $TURNIX_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"ttl\": $TTL}" > "$tmp"

python3 - "$tmp" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
turn = [s for s in d.get("iceServers", []) if any(str(u).startswith("turn") for u in
        (s["urls"] if isinstance(s.get("urls"), list) else [s.get("urls")]))]
if not turn or not d.get("expiresAt"):
    sys.exit("Unexpected answer from Turnix (no TURN servers or expiresAt): " + json.dumps(d)[:300])
json.dump({"iceServers": d["iceServers"], "expiresAt": d["expiresAt"]}, open("turn.json", "w"), indent=2)
print("turn.json updated; relay passwords valid until", d["expiresAt"])
PY
