#!/bin/sh
# À lancer depuis le poste (Git Bash), à la racine du dépôt : sh api/deploy/serveur/publier.sh
# Compile le front (web), envoie l'API et le front compilé sur le serveur et relance le conteneur.
set -eu
SERVEUR=${SERVEUR:-root@187.77.180.133}
cd "$(dirname "$0")/../../.."

(cd web && npm run build)
tar czf - web/dist api/src api/scripts api/package.json api/deploy/serveur \
  | ssh "$SERVEUR" 'set -e; rm -rf /var/www/revone/app.nouveau; mkdir -p /var/www/revone/app.nouveau; tar xzf - -C /var/www/revone/app.nouveau; rm -rf /var/www/revone/app; mv /var/www/revone/app.nouveau /var/www/revone/app; sed -i "s/\r$//" /var/www/revone/app/api/deploy/serveur/*.sh; sh /var/www/revone/app/api/deploy/serveur/installer.sh'
