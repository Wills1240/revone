#!/bin/sh
# À exécuter une fois sur le serveur : certificat HTTPS et routage du domaine. nginx est vérifié avant chaque
# rechargement ; en cas d'erreur, la configuration précédente est remise en place pour les autres sites.
set -eu
SRC=/var/www/revone/app/api/deploy/serveur
DOMAINE=revone.soluweb-digital.com
CARTE=/etc/nginx/stream.d/mapaa.conf
HTTP=/etc/nginx/sites-enabled/revone-http.conf
TLS=/etc/nginx/sites-enabled/revone-tls.conf

nginx -t -q || { echo "La configuration nginx actuelle est déjà en erreur : rien n'a été modifié."; exit 1; }

cp "$SRC/revone-http.conf" "$HTTP"
nginx -t -q || { rm -f "$HTTP"; exit 1; }
systemctl reload nginx

if [ ! -f "/etc/letsencrypt/live/$DOMAINE/fullchain.pem" ]; then
  certbot certonly --webroot -w /var/www/certbot -d "$DOMAINE" --non-interactive --agree-tos --deploy-hook "systemctl reload nginx"
fi

SAUVEGARDE="$CARTE.bak-revone-$(date +%Y%m%d-%H%M%S)"
cp "$CARTE" "$SAUVEGARDE"
cp "$SRC/revone-tls.conf" "$TLS"
grep -q "$DOMAINE" "$CARTE" || sed -i "s/^\([[:space:]]*\)default\([[:space:]]\)/    $DOMAINE 127.0.0.1:9472;\n\1default\2/" "$CARTE"
if ! nginx -t -q; then
  echo "Configuration refusée : retour à la précédente."
  cp "$SAUVEGARDE" "$CARTE"; rm -f "$TLS"
  exit 1
fi
systemctl reload nginx
echo "==> $DOMAINE est branché (sauvegarde du routage : $SAUVEGARDE)"
