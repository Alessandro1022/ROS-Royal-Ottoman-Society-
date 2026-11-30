#!/usr/bin/env bash
# Skapar ett admin-konto och skriver ut en access token för admin-panelen.
# Användning: ./scripts/create-admin.sh admin
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env; set +a

USERNAME="${1:-admin}"
read -rsp "Lösenord för $USERNAME: " PASSWORD; echo

docker compose exec -T synapse register_new_matrix_user \
  -c /data/homeserver.yaml -u "$USERNAME" -p "$PASSWORD" -a http://localhost:8008

echo "Hämtar access token..."
U="$USERNAME" P="$PASSWORD" python3 - <<'PY'
import json, os, urllib.request
body = json.dumps({
    "type": "m.login.password",
    "identifier": {"type": "m.id.user", "user": os.environ["U"]},
    "password": os.environ["P"],
    "initial_device_display_name": "ROS admin-panel",
}).encode()
req = urllib.request.Request(
    f"https://{os.environ['MATRIX_DOMAIN']}/_matrix/client/v3/login",
    data=body, headers={"Content-Type": "application/json"}, method="POST")
print("\nSYNAPSE_ADMIN_TOKEN=" + json.load(urllib.request.urlopen(req))["access_token"])
PY

echo "Lägg token i Vercel som miljövariabel. Dela den aldrig."
