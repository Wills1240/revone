#!/bin/sh
# Exécuté sur le serveur, après l'envoi du code dans /var/www/revone/app. Rejouable sans risque :
# les données, les sauvegardes et le fichier .env ne sont jamais écrasés.
set -eu
BASE=/var/www/revone
NOM=revone-app
PORT_LOCAL=4620

mkdir -p "$BASE/data" "$BASE/backups" "$BASE/anchors"
chown -R 1000:1000 "$BASE/data" "$BASE/backups" "$BASE/anchors"
chmod 700 "$BASE/data" "$BASE/backups" "$BASE/anchors"

# Premier déploiement : secrets générés ici, réglages d'envoi et Google repris de apport.env (puis effacé)
if [ ! -f "$BASE/.env" ]; then
  [ -f "$BASE/apport.env" ] || { echo "apport.env manquant (réglages e-mail, Google, administrateur)"; exit 1; }
  alea() { openssl rand -base64 64 | tr -dc 'A-Za-z0-9' | cut -c1-"$1"; }
  umask 077
  {
    echo "APP_URL=https://revone.soluweb-digital.com"
    echo "APP_SECRET=$(alea 64)"
    echo "BACKUP_KEY=$(alea 64)"
    echo "ADMIN_ACCESS_CODE=Rv-$(openssl rand -hex 9)-A7"
    echo "BACKUP_HOUR_UTC=2"
    echo "MAX_FILE_SIZE_MB=1024"
    echo "STORAGE_QUOTA_MB=5120"
    echo "DISK_RESERVE_MB=5120"
    echo "LOG_LEVEL=info"
    cat "$BASE/apport.env"
  } > "$BASE/.env"
  echo "==> .env de production créé"
fi
rm -f "$BASE/apport.env"
chmod 600 "$BASE/.env"

echo "==> Construction de l'image"
cp "$BASE/app/deploy/serveur/Dockerfile" "$BASE/app/Dockerfile"
docker build -q -t revone:nouveau "$BASE/app"

echo "==> Remplacement du conteneur"
docker image inspect revone:latest >/dev/null 2>&1 && docker tag revone:latest revone:precedent
docker tag revone:nouveau revone:latest
docker rm -f "$NOM" >/dev/null 2>&1 || true
docker run -d --name "$NOM" --init --restart unless-stopped \
  --env-file "$BASE/.env" --memory 768m --stop-timeout 30 \
  --log-opt max-size=20m --log-opt max-file=5 \
  -p "127.0.0.1:$PORT_LOCAL:3001" \
  -v "$BASE/data:/data" -v "$BASE/backups:/backups" -v "$BASE/anchors:/anchors" \
  revone:latest >/dev/null

i=0
until curl -fsS "http://127.0.0.1:$PORT_LOCAL/api/health/live" >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -ge 60 ]; then echo "ERREUR : l'application ne répond pas"; docker logs --tail 40 "$NOM"; exit 1; fi
  sleep 1
done
echo "==> Application démarrée sur 127.0.0.1:$PORT_LOCAL"
