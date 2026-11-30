#!/usr/bin/env bash
# Engångs-setup: genererar Synapse-config och nycklar, skriver in säkerhetsinställningar.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "Skapa .env först: cp .env.example .env (och fyll i)"; exit 1
fi
set -a; source .env; set +a

mkdir -p data/synapse data/postgres data/caddy

if [ ! -f data/synapse/homeserver.yaml ]; then
  docker run --rm -v "$PWD/data/synapse:/data" \
    -e SYNAPSE_SERVER_NAME="$MATRIX_DOMAIN" \
    -e SYNAPSE_REPORT_STATS=no \
    matrixdotorg/synapse:latest generate
fi

docker run --rm -v "$PWD/data/synapse:/data" -v "$PWD/scripts:/scripts:ro" \
  -e MATRIX_DOMAIN -e POSTGRES_PASSWORD \
  --entrypoint python matrixdotorg/synapse:latest /scripts/patch_config.py

echo "Klart. Starta med: docker compose up -d"
