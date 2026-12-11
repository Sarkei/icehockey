#!/usr/bin/env bash
#
# Deploy der Eishockey-App: Image bauen, taggen, Compose neu starten, prüfen.
#
# Das Compose-Verzeichnis (mit der echten .env) liegt getrennt vom Git-Checkout,
# deshalb sind beide Pfade überschreibbar:
#   SOURCE_DIR="/home/nasadmin/Google Drive/projekte/icehockey"
#   COMPOSE_DIR=/host/compose_files/icehockey
#
# Wichtig: niemals `docker compose up` im Repo-Ordner ausführen. Gleicher
# Projektname, fremde Container gelten als Waisen und werden gelöscht.
#
# Rollback: alten Tag zurückholen
#   docker image tag icehockey:rollback-<tag> icehockey:latest
#   docker compose -f "$COMPOSE_DIR/docker-compose.yml" up -d --no-deps icehockey

set -euo pipefail

SOURCE_DIR="${SOURCE_DIR:-/home/nasadmin/Google Drive/projekte/icehockey}"
COMPOSE_DIR="${COMPOSE_DIR:-/host/compose_files/icehockey}"
IMAGE="${IMAGE:-icehockey:latest}"
NETZ="${NETZ:-cloudflare-tunnel-net}"

cd "$SOURCE_DIR"
SHA="$(git rev-parse --short HEAD 2>/dev/null || echo nogit)"
VERSION="$(python3 -c 'import json;print(json.load(open("package.json"))["version"])' 2>/dev/null || echo 0.0.0)"
TAG="$(date +%Y%m%d-%H%M)-$SHA"

if [ ! -d "$COMPOSE_DIR" ]; then
  echo "[deploy] Compose-Verzeichnis fehlt: $COMPOSE_DIR" >&2
  exit 1
fi

# Vorherigen Stand als Rollback sichern.
if docker image inspect "$IMAGE" >/dev/null 2>&1; then
  docker image tag "$IMAGE" "icehockey:rollback-$TAG"
  echo "[deploy] alter Stand gesichert als icehockey:rollback-$TAG"
fi

docker build \
  --build-arg "APP_VERSION=$VERSION" \
  --build-arg "GIT_SHA=$SHA" \
  -t "$IMAGE" \
  -t "icehockey:$TAG" \
  .

cd "$COMPOSE_DIR"
docker compose up -d --no-deps icehockey

if [ "$(docker inspect -f '{{.State.Running}}' icehockey 2>/dev/null || echo false)" != "true" ]; then
  echo "[deploy] Container läuft nicht — starte nach"
  docker start icehockey
fi

# 127.0.0.1 im Agent-Container ist nicht der NAS. Der Healthcheck läuft deshalb
# in einem Wegwerf-Container am selben Netz und spricht den Dienst per Name an.
for i in $(seq 1 60); do
  if docker run --rm --network "$NETZ" node:20-alpine \
      node -e "fetch('http://icehockey:3000/api/version').then(r=>r.json()).then(v=>{console.log(JSON.stringify(v));process.exit(v.version==='$VERSION'?0:1)}).catch(()=>process.exit(1))"; then
    echo "[deploy] healthy nach $((i * 2))s — Version $VERSION ($SHA)"
    exit 0
  fi
  sleep 2
done

echo "[deploy] Healthcheck nach 120s rot. Rollback-Kandidat: icehockey:rollback-$TAG" >&2
exit 1
