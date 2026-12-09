#!/bin/sh
# À lancer depuis le poste (Git Bash), à la racine du projet : sh deploy/serveur/publier.sh
# Compile le front, envoie le code sur le serveur et relance le conteneur.
set -eu
SERVEUR=${SERVEUR:-root@187.77.180.133}
cd "$(dirname "$0")/../.."

npm run build
tar czf - dist server scripts package.json deploy/serveur \
  | ssh "$SERVEUR" 'set -e; rm -rf /var/www/revone/app.nouveau; mkdir -p /var/www/revone/app.nouveau; tar xzf - -C /var/www/revone/app.nouveau; rm -rf /var/www/revone/app; mv /var/www/revone/app.nouveau /var/www/revone/app; sed -i "s/\r$//" /var/www/revone/app/deploy/serveur/*.sh; sh /var/www/revone/app/deploy/serveur/installer.sh'
