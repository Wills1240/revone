# Mise en production de REVONE 1.1

Guide pas à pas destiné au CTO et à l'équipe d'exploitation. Il couvre les actions INF-02, INF-03, INF-05 et INF-07 du plan opérationnel : image Docker, préproduction et production derrière un reverse-proxy HTTPS, envoi d'e-mails, sauvegardes, supervision et ouverture au public.

Fichiers de référence :

- `Dockerfile`, `docker-compose.yml`, `deploy/Caddyfile` : déploiement ;
- `.env.example` : toutes les variables, commentées ;
- `.github/SECURITY.md` : architecture de sécurité ;
- `docs/CHANGELOG.md` : contenu de la version.

## Sommaire

1. [Architecture de déploiement](#1-architecture-de-déploiement)
2. [Prérequis](#2-prérequis)
3. [Récupération du code et construction de l'image](#3-récupération-du-code-et-construction-de-limage)
4. [Génération des secrets](#4-génération-des-secrets)
5. [Fichier .env de production](#5-fichier-env-de-production)
6. [DNS, HTTPS et démarrage](#6-dns-https-et-démarrage)
7. [Premier administrateur](#7-premier-administrateur)
8. [E-mails : SMTP, SPF, DKIM et DMARC](#8-e-mails--smtp-spf-dkim-et-dmarc)
9. [Sauvegardes](#9-sauvegardes)
10. [Restauration](#10-restauration)
11. [Ancrage externe du journal](#11-ancrage-externe-du-journal)
12. [Supervision](#12-supervision)
13. [Mise à jour de version](#13-mise-à-jour-de-version)
14. [Migration depuis la version 1.0](#14-migration-depuis-la-version-10)
15. [Préproduction et version candidate](#15-préproduction-et-version-candidate)
16. [Installation sans Docker](#16-installation-sans-docker)
17. [Liste de vérification avant ouverture au public](#17-liste-de-vérification-avant-ouverture-au-public)

## 1. Architecture de déploiement

```text
Internet (443 TCP/UDP, 80 TCP)
   |
   v
caddy (image caddy:2)          certificats TLS automatiques, compression, limite de 4 Gio par requête
   |  réseau interne Docker
   v
app (image REVONE, port 3001)  API Node.js et front compilé, utilisateur non root
   |
   +-- volume data     /data      base SQLite revone.db et fichiers chiffrés uploads/
   +-- volume backups  /backups   archives chiffrées .rvbk
   +-- volume anchors  /anchors   fichier d'ancrage du journal (à placer sur un autre support)
```

Principes :

- un seul processus applicatif par instance (SQLite en mode WAL) : pas de réplication horizontale de `app` ;
- le port 3001 n'est jamais publié sur l'hôte ; seul Caddy y accède ;
- les secrets (`APP_SECRET`, `BACKUP_KEY`, `ADMIN_ACCESS_CODE`) vivent dans `.env` et dans un coffre, jamais en clair dans les volumes (les archives de sauvegarde embarquent `APP_SECRET`, chiffré par `BACKUP_KEY`) ;
- l'image fixe `NODE_ENV=production`, `DATA_DIR=/data`, `BACKUP_DIR=/backups`, `ANCHOR_FILE=/anchors/journal.log`, `TRUST_PROXY=true` et `PORT=3001`.

## 2. Prérequis

Serveur :

- Linux x86_64 ou arm64 (Debian 12 ou Ubuntu 22.04 et suivants recommandés) ;
- 2 vCPU et 4 Go de mémoire au minimum ;
- disque des données dimensionné sur la volumétrie attendue : un fichier chiffré occupe sa taille d'origine plus environ 0,025 % ;
- espace de sauvegarde : chaque archive est complète, prévoyez `BACKUP_RETENTION` fois le volume des données (14 par défaut), idéalement sur un autre disque ;
- horloge synchronisée par NTP (`timedatectl status` doit indiquer `System clock synchronized: yes`) : les codes de double authentification et l'horodatage du journal en dépendent.

Logiciels :

- Docker Engine 24 ou plus récent et le greffon Docker Compose v2 (`docker compose version`) ;
- Git ;
- facultatif : rclone pour la copie des sauvegardes hors serveur.

Réseau et services :

- un nom de domaine dont vous gérez la zone DNS (exemple dans ce guide : `revone.example.com`) ;
- ports 80/TCP, 443/TCP et 443/UDP ouverts en entrée ; accès SSH restreint (clé uniquement, liste d'adresses autorisées) ;
- un compte chez un fournisseur d'e-mails transactionnels (Brevo, Mailjet, Postmark, Amazon SES, OVHcloud ou équivalent) ; de nombreux hébergeurs bloquent le port 25 sortant, utilisez 587 ou 465 ;
- un second support pour les sauvegardes et l'ancrage : autre disque, partage réseau ou stockage objet.

## 3. Récupération du code et construction de l'image

```bash
sudo mkdir -p /opt/revone && sudo chown "$USER" /opt/revone
git clone <url-du-depot> /opt/revone
cd /opt/revone
git checkout v1.1.0          # ou la branche validée pour la mise en production
cp .env.example .env
chmod 600 .env
```

Renseignez au minimum `REVONE_DOMAIN` dans `.env` (Compose refuse de démarrer sans lui), puis construisez l'image :

```bash
docker compose build
```

L'image est construite en trois étapes : compilation du front (`npm ci`, `npm run build`), dépendances de production seules (`npm ci --omit=dev`), puis image finale `node:22-bookworm-slim` sans outils de compilation. better-sqlite3 utilise son binaire précompilé glibc : une image Alpine ne convient pas.

La même construction est vérifiée à chaque push par l'intégration continue (`.github/workflows/ci.yml`, job « Construction de l'image Docker »).

## 4. Génération des secrets

```bash
docker compose run --rm --no-deps app npm run secret
```

La commande affiche trois lignes à reporter dans `.env` :

```text
APP_SECRET=...
BACKUP_KEY=...
ADMIN_ACCESS_CODE=...
```

Sur un poste disposant de Node.js 22, `npm run secret` à la racine du dépôt produit le même résultat.

Règles impératives :

- **`APP_SECRET` ne doit jamais changer** une fois des données créées. Il protège la clé de chaque fichier chiffré, les secrets de double authentification, le mot de passe SMTP enregistré, les empreintes des codes et la signature des sessions. Un autre secret rend tout cela illisible ;
- conservez `APP_SECRET`, `BACKUP_KEY` et `ADMIN_ACCESS_CODE` dans un coffre de mots de passe ou un gestionnaire de secrets **hors du serveur**, accessible à deux personnes au moins ;
- `BACKUP_KEY` déchiffre les sauvegardes, qui contiennent elles-mêmes `APP_SECRET` : protégez-le avec le même niveau d'exigence ;
- n'utilisez jamais les mêmes secrets en préproduction et en production ;
- ne versionnez jamais `.env` (il est exclu par `.gitignore` et `.dockerignore`).

## 5. Fichier .env de production

Exemple minimal (valeurs fictives) :

```dotenv
REVONE_DOMAIN=revone.example.com
APP_URL=https://revone.example.com

APP_SECRET=<valeur générée>
BACKUP_KEY=<valeur générée>
ADMIN_ACCESS_CODE=<valeur générée>
ADMIN_EMAILS=cto@example.com,exploitation@example.com

SMTP_HOST=smtp-relay.fournisseur.example
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<identifiant SMTP>
SMTP_PASS=<mot de passe SMTP>
SMTP_FROM=REVONE <no-reply@revone.example.com>

BACKUP_HOUR_UTC=2
ANCHOR_EMAIL=ancrage-revone@example.com
ANCHOR_WEBHOOK_URL=
```

Points de contrôle :

- `APP_URL` est l'URL publique exacte, en **https**, sans barre finale. Elle sert aux liens des e-mails et au contrôle d'origine des requêtes (protection CSRF) ;
- `ADMIN_EMAILS` est **obligatoire** : seules ces adresses peuvent devenir administrateurs et ouvrir l'administration ;
- `ADMIN_ACCESS_CODE` doit être **robuste** : 10 à 64 caractères sans espace, au moins trois types de caractères. Le code `Revone123` de développement est refusé. Ce code n'est lu qu'au premier démarrage ; il se change ensuite dans Admin, Sécurité ;
- la **double authentification des administrateurs est obligatoire en production** (`ADMIN_REQUIRE_MFA` vaut `true` par défaut) : ne la désactivez pas ;
- `BACKUP_HOUR_UTC` vaut 2 (2 h UTC) par défaut ; « off » désactive la sauvegarde automatique, avec un avertissement au démarrage ;
- n'ajoutez pas `NODE_ENV`, `DATA_DIR`, `BACKUP_DIR`, `ANCHOR_FILE`, `TRUST_PROXY`, `PORT` ni `HOST` : l'image les fixe, et une ligne vide dans `.env` remplacerait sa valeur ;
- pas de commentaire en fin de ligne ; entourez d'apostrophes une valeur contenant `$`.

Contrôles effectués au démarrage en production :

| Situation | Effet |
|---|---|
| `APP_SECRET` absent ou de moins de 32 caractères | démarrage refusé |
| `APP_URL` qui ne commence pas par `https://` | démarrage refusé |
| `ADMIN_EMAILS` vide | démarrage refusé |
| `ADMIN_ACCESS_CODE` absent ou faible (base neuve ou code par défaut) | démarrage refusé |
| SMTP non configuré | avertissement `startup.warning` |
| `TRUST_PROXY=false` | avertissement |
| `BACKUP_KEY` absent | avertissement, sauvegardes désactivées |
| aucune cible d'ancrage externe | avertissement |

Un démarrage refusé fait redémarrer le conteneur en boucle (`restart: unless-stopped`) : la cause figure dans `docker compose logs app` (événements `startup.error` et `startup.failed`, ou message « Démarrage impossible »).

## 6. DNS, HTTPS et démarrage

### Enregistrements DNS

```dns
revone.example.com.   3600  IN  A     203.0.113.10
revone.example.com.   3600  IN  AAAA  2001:db8::10
```

Facultatif, pour restreindre les autorités de certification :

```dns
revone.example.com.   3600  IN  CAA   0 issue "letsencrypt.org"
```

Vérifiez la propagation avant de démarrer : `dig +short revone.example.com`.

### Démarrage

```bash
docker compose up -d
docker compose ps                    # app doit passer à l'état « healthy »
docker compose logs -f caddy         # obtention du certificat TLS
docker compose logs -f app           # journaux JSON de l'application
curl -fsS https://revone.example.com/api/health
```

Caddy obtient et renouvelle automatiquement le certificat dès que le DNS pointe vers le serveur et que le port 80 est joignable (validation ACME). Le trafic HTTP est redirigé vers HTTPS. L'application ajoute l'en-tête HSTS (un an) en production.

Réglages du `deploy/Caddyfile` :

- `flush_interval -1` : réponses transmises sans mise en mémoire tampon, indispensable au flux temps réel SSE de `/api/stream` ;
- `request_body max_size 4GiB` : aligné sur `MAX_FILE_SIZE_MB=4096` ; si vous augmentez cette variable, augmentez aussi cette limite ;
- compression zstd et gzip des seules réponses textuelles, jamais de `text/event-stream` ;
- `X-Forwarded-For`, `X-Forwarded-Proto` et `X-Forwarded-Host` transmis automatiquement ; les valeurs envoyées par le client sont ignorées ;
- suppression des en-têtes de pays de CDN (`CF-IPCountry` et équivalents) qu'un client pourrait forger.

Si un CDN est placé devant Caddy, déclarez ses plages d'adresses (`trusted_proxies`) et retirez la suppression des en-têtes de pays, comme indiqué dans le Caddyfile.

## 7. Premier administrateur

1. Ouvrez `https://revone.example.com/register` et créez le compte avec une adresse figurant dans `ADMIN_EMAILS`. Le code de vérification arrive par e-mail (SMTP requis).
2. Dans Configuration, Sécurité (`/settings`), activez la double authentification (application TOTP) et conservez les codes de secours dans le coffre.
3. Ouvrez `/admin` et saisissez `ADMIN_ACCESS_CODE`. L'accès est accordé pour une heure.
4. Dans Admin, E-mail (SMTP), envoyez un e-mail de test.
5. Dans Admin, Plateforme, section Sauvegardes chiffrées, lancez une première sauvegarde manuelle.

Sans double authentification active, l'administration refuse l'accès et demande de l'activer d'abord. Un administrateur ne peut pas désactiver sa double authentification en production.

En cas de perte du code d'administration :

```bash
docker compose exec app npm run reset-admin-code -- '<NouveauCodeRobuste>'
```

## 8. E-mails : SMTP, SPF, DKIM et DMARC

REVONE envoie les codes de vérification, invitations, codes d'autorisation, alertes, résumés hebdomadaires et ancrages. Sans SMTP, personne ne peut valider son inscription.

### Configuration

Deux possibilités, la seconde ayant priorité :

- variables `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` dans `.env` ;
- Admin, E-mail (SMTP) : le mot de passe y est chiffré au repos avec une clé dérivée d'`APP_SECRET`.

Port 587 avec `SMTP_SECURE=false` (STARTTLS) ou port 465 avec `SMTP_SECURE=true` (TLS implicite).

### Domaine d'envoi

Utilisez une adresse d'expéditeur sur votre domaine (`no-reply@revone.example.com` ou `no-reply@example.com`) et faites-la authentifier par le fournisseur. Les enregistrements ci-dessous sont des **exemples à adapter** : le fournisseur donne les valeurs exactes (mécanisme `include`, sélecteur et clé DKIM).

SPF : un seul enregistrement SPF par nom, qui liste tous les services autorisés à envoyer.

```dns
example.com.                        IN  TXT    "v=spf1 include:spf.fournisseur.example ~all"
```

DKIM : clé publique fournie par le fournisseur, sous forme de TXT ou de CNAME.

```dns
; soit un enregistrement TXT :
revone._domainkey.example.com.      IN  TXT    "v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA<clé publique>"
; soit un CNAME (jamais les deux à la fois) :
revone._domainkey.example.com.      IN  CNAME  revone.dkim.fournisseur.example.
```

DMARC : commencez en observation, puis durcissez après deux à quatre semaines de rapports sans anomalie.

```dns
; phase d'observation :
_dmarc.example.com.                 IN  TXT    "v=DMARC1; p=none; rua=mailto:dmarc@example.com; adkim=r; aspf=r"
; après analyse des rapports, en remplacement de la ligne précédente :
_dmarc.example.com.                 IN  TXT    "v=DMARC1; p=quarantine; pct=100; rua=mailto:dmarc@example.com; adkim=r; aspf=r"
```

Un seul enregistrement DMARC doit exister à la fois ; l'étape suivante est `p=reject`.

Recommandations :

- l'alignement DMARC exige que le domaine de `SMTP_FROM` corresponde au domaine signé par DKIM (même domaine principal en mode relâché `adkim=r`, domaine identique en mode strict `adkim=s`) ;
- si le fournisseur le propose, configurez un domaine de retour (Return-Path) personnalisé pour aligner aussi SPF ;
- passez SPF de `~all` à `-all` une fois tous les services d'envoi recensés ;
- contrôlez un message reçu : ses en-têtes doivent indiquer `spf=pass`, `dkim=pass` et `dmarc=pass`, et il ne doit pas arriver en indésirables (Gmail, Outlook, une messagerie professionnelle).

## 9. Sauvegardes

### Contenu et chiffrement

Une archive `revone-backup-AAAAMMJJ-HHMMSS-xxxxxx.rvbk` contient une copie cohérente de la base prise à chaud, tous les fichiers importés (déjà chiffrés) et `APP_SECRET`. Elle est chiffrée par `BACKUP_KEY` (dérivation scrypt, puis AES-256-GCM par blocs authentifiés). Une archive peut donc être stockée chez un tiers ; `BACKUP_KEY` ne doit jamais l'accompagner.

### Réglages

| Variable | Rôle | Valeur conseillée |
|---|---|---|
| `BACKUP_KEY` | phrase de chiffrement, 32 caractères minimum | générée par `npm run secret` |
| `BACKUP_HOUR_UTC` | heure UTC de la sauvegarde quotidienne ; « off » = aucune | `2` |
| `BACKUP_RETENTION` | nombre d'archives conservées dans `/backups` | `14` |
| `BACKUP_COPY_DIR` | second emplacement recevant une copie de chaque archive | voir ci-dessous |

Sauvegarde immédiate :

```bash
docker compose exec app npm run backup
```

ou Admin, Plateforme, section Sauvegardes chiffrées. Chaque sauvegarde produit dans les journaux `backup.created` (ou `backup.failed`).

### Copie hors serveur

Une sauvegarde restée sur le serveur ne protège ni d'une panne de disque, ni d'une compromission, ni d'un sinistre. Mettez en place au moins une des deux méthodes.

**Méthode 1 : `BACKUP_COPY_DIR`.** Montez un autre disque ou un partage réseau (NFS, SMB) dans le conteneur, en décommentant la ligne prévue dans `docker-compose.yml` :

```yaml
      - /mnt/sauvegardes-externes/revone:/backups-externes
```

puis ajoutez `BACKUP_COPY_DIR=/backups-externes` dans `.env`. Le dossier de l'hôte doit appartenir à l'uid 1000 (`sudo chown 1000:1000 /mnt/sauvegardes-externes/revone`). Cette copie n'est pas purgée par REVONE : prévoyez sa rotation, par exemple :

```bash
find /mnt/sauvegardes-externes/revone -name 'revone-backup-*.rvbk' -mtime +30 -delete
```

**Méthode 2 : rclone en cron sur l'hôte**, vers un stockage objet (S3, Backblaze B2, OVHcloud Object Storage, Scaleway) idéalement avec versionnement ou verrouillage d'objets (protection contre les rançongiciels). Le chemin du volume se lit avec `docker volume inspect revone_backups --format '{{ .Mountpoint }}'`, en général `/var/lib/docker/volumes/revone_backups/_data`.

Crontab de root (horloge de l'hôte en UTC), une heure et demie après `BACKUP_HOUR_UTC=2` :

```cron
30 3 * * * rclone copy /var/lib/docker/volumes/revone_backups/_data distant:revone-sauvegardes --include 'revone-backup-*.rvbk' --immutable --log-file /var/log/rclone-revone.log && curl -fsS -m 10 https://sonde-battement.example/<identifiant>
```

- `rclone copy` (et non `sync`) : une suppression locale ne se propage pas ; la rotation distante se règle par une règle de cycle de vie du stockage (90 jours par exemple) ;
- l'appel final à une sonde de battement (service de type « heartbeat ») alerte si la copie n'a pas eu lieu.

### Surveillance des sauvegardes

- Admin, Plateforme, section Sauvegardes chiffrées : liste des archives et dernière sauvegarde ;
- alerte sur `backup.failed` et `backup.copy_failed` dans les journaux ;
- contrôle quotidien de fraîcheur, par exemple : `find /var/lib/docker/volumes/revone_backups/_data -name 'revone-backup-*.rvbk' -mmin -1560 | grep -q .` (une archive de moins de 26 heures doit exister).

Conservez aussi, hors serveur : le fichier `.env` (dans le coffre), et la version du code déployée (tag Git).

## 10. Restauration

`npm run restore -- <archive> <dossier>` restaure une archive dans un dossier **vide**, puis lance automatiquement la vérification complète : intégrité SQLite, authentification de chaque bloc de chaque fichier, empreintes SHA-256, chaînes du journal et ancrages. Le résultat attendu se termine par « Vérification réussie : données complètes et authentiques. »

`BACKUP_KEY` doit être présent dans l'environnement du processus. Dans le conteneur, il vient de `.env`. Hors Docker, exportez-le avant la commande (`export BACKUP_KEY=...`) : le script ne lit pas le fichier `.env` pour cette variable.

### Test de restauration mensuel

Non destructif, à faire chaque mois et à consigner dans le registre d'exploitation (date, archive, durée, résultat, opérateur) :

```bash
docker compose exec app ls -l /backups
time docker compose run --rm --no-deps app \
  npm run restore -- /backups/revone-backup-20261201-020000-a1b2c3.rvbk /tmp/test-restauration
```

La restauration a lieu dans le conteneur éphémère, supprimé à la fin. Prévoyez l'espace disque correspondant au volume des données.

Une fois par trimestre, testez aussi une archive **issue de la copie hors serveur**, idéalement sur une machine vierge (action REC-07 du plan, restauration chronométrée) :

```bash
docker compose run --rm --no-deps -v /chemin/des/archives:/import:ro app \
  npm run restore -- /import/revone-backup-20261201-020000-a1b2c3.rvbk /tmp/test-restauration
```

### Restauration en production

1. Arrêtez l'application : `docker compose stop app`.
2. Restaurez dans un sous-dossier du volume des données :

   ```bash
   docker compose run --rm --no-deps app \
     npm run restore -- /backups/revone-backup-20261201-020000-a1b2c3.rvbk /data/restauration
   ```

3. Vérifiez que la commande se termine par « Vérification réussie ».
4. Remplacez les données courantes, conservées dans `/data/avant-restauration` (la commande s'arrête si ce dossier existe déjà : supprimez ou renommez d'abord l'ancien) :

   ```bash
   docker compose run --rm --no-deps app sh -c '
     set -e
     cd /data
     mkdir avant-restauration
     for f in revone.db revone.db-wal revone.db-shm outbox.log uploads; do
       if [ -e "$f" ]; then mv "$f" avant-restauration/; fi
     done
     mv restauration/revone.db restauration/uploads .
     rm -rf restauration'
   ```

5. Redémarrez et contrôlez : `docker compose up -d app`, `docker compose logs -f app`, puis `docker compose exec app npm run verify` et une connexion réelle.
6. Après quelques jours de fonctionnement normal, supprimez `/data/avant-restauration`.

Cas d'un serveur neuf sans `APP_SECRET` d'origine (coffre perdu) : l'archive le contient. Placez un secret provisoire de 32 caractères dans `.env` pour pouvoir lancer la commande, et affichez le secret d'origine sans l'écrire sur un volume :

```bash
docker compose run --rm --no-deps app sh -c \
  'npm run restore -- /backups/<archive>.rvbk /data/restauration --secret-out /tmp/app-secret && echo && cat /tmp/app-secret'
```

Reportez la valeur affichée dans `APP_SECRET` (et dans le coffre) avant de redémarrer.

Les données postérieures à l'archive sont perdues, et les ancrages externes publiés après sa date ne correspondent plus à la base. Consignez chaque restauration (date, archive, motif) : ce registre explique l'écart lors d'un contrôle de la valeur probante du journal.

## 11. Ancrage externe du journal

Toutes les `ANCHOR_INTERVAL_MINUTES` (60 par défaut), si de nouveaux événements ont été journalisés, REVONE calcule une empreinte globale de toutes les chaînes du journal, chaînée avec l'ancrage précédent, l'enregistre en base et la publie hors de la base. Une modification ultérieure du journal, même par un administrateur ayant un accès complet au serveur, devient détectable par comparaison avec la copie externe.

Configurez au moins deux cibles :

- **`ANCHOR_FILE`** : fixé à `/anchors/journal.log` par l'image, une ligne JSON par ancrage. Par défaut, le volume `anchors` est sur le même disque que les données : remplacez-le dans `docker-compose.yml` par un montage vers un autre disque ou un partage réseau (dossier appartenant à l'uid 1000), ou copiez-le régulièrement hors serveur (rclone, comme les sauvegardes, vers un stockage versionné) ;
- **`ANCHOR_WEBHOOK_URL`** : reçoit chaque ancrage en `POST` JSON (`service`, `type`, `id`, `created_at`, `digest`, `prev_digest`, `links`, `events`, `app_url`), délai de 10 secondes. Le service appelé doit accepter un JSON arbitraire et le conserver sans possibilité de modification : fonction serverless écrivant dans un stockage à verrouillage d'objets, outil d'automatisation, journal centralisé, service d'horodatage ;
- **`ANCHOR_EMAIL`** : chaque ancrage est envoyé par e-mail (SMTP requis) à une boîte distincte de celles des administrateurs de la plateforme, par exemple celle d'un associé ou du conseil juridique.

Contrôles :

- Admin, Plateforme, section Ancrage externe du journal : liste des ancrages, résultat de publication par cible, création forcée et vérification ;
- `docker compose exec app npm run verify` : cohérence des chaînes et des ancrages enregistrés ;
- périodiquement, comparez l'empreinte (`digest`) du dernier ancrage affiché dans l'administration avec la dernière ligne du fichier externe ou le dernier e-mail reçu.

## 12. Supervision

### Routes de santé

| Route | Usage | Réponse |
|---|---|---|
| `/api/health/live` | le processus répond ; utilisée par le `HEALTHCHECK` Docker | `200 {"ok":true}` |
| `/api/health` | supervision externe | `200` si la base répond et que l'espace disque libre dépasse `DISK_RESERVE_MB`, sinon `503` |

Exemple de réponse de `/api/health` :

```json
{"ok":true,"version":"1.1.0","time":"2026-12-01T08:00:00.000Z","checks":{"database":"ok","disk":"ok"},"mailer":"smtp"}
```

### Sonde externe

Configurez une sonde **hors du serveur** (UptimeRobot, Better Stack, Uptime Kuma hébergé ailleurs, ou équivalent) :

- `GET https://revone.example.com/api/health` **toutes les minutes** ;
- alerte par e-mail et SMS après deux échecs consécutifs (code différent de 200 ou délai dépassé) ;
- surveillance de l'expiration du certificat TLS (Caddy le renouvelle, la sonde le confirme).

Le dépôt GitHub embarque une première sonde : le workflow `Surveillance` (`.github/workflows/surveillance.yml`) interroge `/api/health` toutes les 15 minutes depuis les serveurs de GitHub, avec trois tentatives. En cas d'échec, GitHub envoie un e-mail aux personnes qui suivent le dépôt. L'adresse surveillée se change par la variable de dépôt `REVONE_URL`. Elle ne remplace pas une sonde à la minute avec SMS.

### Journaux

En production, chaque ligne est un objet JSON (`ts`, `level`, `msg` et champs associés) ; mots de passe, jetons, cookies et codes sont masqués.

```bash
docker compose logs -f app
docker compose logs --since 24h app | grep '"level":"error"'
```

La rotation est configurée dans `docker-compose.yml` (5 fichiers de 20 Mo). Pour centraliser, utilisez un pilote de journalisation Docker ou un agent (Vector, Fluent Bit, Grafana Alloy).

Événements à surveiller en priorité : tout niveau `error`, `startup.failed`, `startup.warning`, `backup.failed`, `backup.copy_failed`, `anchor.file_failed`, `anchor.webhook_failed`, `anchor.email_failed`, `ops.alert`, `http.unhandled`, `auth.account_locked`, `admin.unlock_failed`.

### Alertes internes

Les administrateurs reçoivent un e-mail (SMTP requis, une alerte au plus toutes les six heures par sujet) quand l'espace disque passe sous le double de `DISK_RESERVE_MB`, et quand un import est refusé faute d'espace. Admin, Plateforme donne la version, le schéma de base, l'espace disque, la mémoire, les connexions temps réel et l'état des sauvegardes et ancrages.

## 13. Mise à jour de version

1. Lisez `docs/CHANGELOG.md`, en particulier les modifications incompatibles.
2. Sauvegardez et copiez hors serveur :

   ```bash
   docker compose exec app npm run backup
   ```

3. Conservez l'image en service pour un retour arrière (Compose la nomme `revone-app`) :

   ```bash
   docker image tag revone-app:latest revone-app:precedente
   ```

4. Récupérez la nouvelle version, reconstruisez et redémarrez :

   ```bash
   git fetch --tags && git checkout v1.1.1
   docker compose build --pull app
   docker compose up -d
   ```

5. Contrôlez : `docker compose ps` (état « healthy »), `docker compose logs app` (migrations), la version renvoyée par `/api/health`, puis `docker compose exec app npm run verify`.

Retour arrière : les migrations de base sont à sens unique, et un serveur plus ancien refuse de démarrer sur une base plus récente. Revenir en arrière consiste donc à restaurer la sauvegarde prise à l'étape 2 (section 10), puis à relancer l'image précédente :

```bash
docker image tag revone-app:precedente revone-app:latest
docker compose up -d --no-build app
```

## 14. Migration depuis la version 1.0

Au premier démarrage de la 1.1 sur des données 1.0, sans action manuelle :

- le schéma de la base est migré (version 2 : colonnes de chiffrement, quotas, limites de débit persistantes, sessions de lecture, ancrages) ;
- **chaque fichier existant est chiffré sur place** (AES-256-GCM, une clé par fichier), avec les événements `storage.migration_start` puis `storage.migration_done` dans les journaux ; le serveur n'accepte les connexions qu'une fois la migration terminée ;
- les mots de passe sont re-hachés avec les nouveaux paramètres à la connexion suivante ;
- les événements du journal antérieurs restent vérifiables avec leur formule d'origine ;
- en production, le code d'administration par défaut est remplacé par `ADMIN_ACCESS_CODE`.

Cette migration est **irréversible** : la 1.0 ne sait pas lire des fichiers chiffrés. **Faites une sauvegarde complète avant**.

Procédure vers Docker :

1. Arrêtez la 1.0 et copiez l'intégralité du dossier `data/` (base `revone.db` avec ses fichiers `-wal` et `-shm`, `uploads/`, `secret.key`) vers un emplacement sûr.
2. Reportez **le contenu de `data/secret.key` dans `APP_SECRET`**. Un nouveau secret rendrait inutilisables les doubles authentifications, le mot de passe SMTP enregistré, les codes d'accès des liens existants et le code d'administration.
3. Vérifiez l'espace libre : chaque fichier est réécrit, il faut au moins la taille du plus gros fichier en marge, plus la réserve `DISK_RESERVE_MB`.
4. Copiez le dossier `data/` de la 1.0 dans `/opt/revone/data` sur le serveur, construisez l'image (section 3), puis importez les données dans le volume, sans `secret.key` qui ne doit pas rester à côté des données :

   ```bash
   docker compose run --rm --no-deps --user root -v "$PWD/data:/import:ro" app sh -c '
     set -e
     cp -a /import/. /data/
     rm -f /data/secret.key
     chown -R node:node /data'
   ```

5. Démarrez : `docker compose up -d`, puis suivez `docker compose logs -f app` jusqu'à `storage.migration_done`. La durée est proportionnelle au volume des fichiers.
6. Contrôlez : `docker compose exec app npm run verify`, connexion d'un compte, ouverture d'un document protégé existant.
7. Sauvegardez immédiatement : `docker compose exec app npm run backup`.
8. Supprimez `/opt/revone/data` de l'hôte : ce dossier contient les fichiers en clair et `secret.key`. La copie de l'étape 1 suffit en cas de retour arrière ; conservez-la chiffrée, hors du serveur, le temps de valider la migration.

Conséquences pour les utilisateurs : la session web passe d'un jeton stocké dans le navigateur à un cookie HttpOnly, tout le monde doit se reconnecter ; les lecteurs de liens protégés doivent s'identifier à nouveau (sessions de lecture courtes et liées à l'appareil). Les liens existants restent valides.

## 15. Préproduction et version candidate

L'action INF-03 prévoit deux environnements HTTPS. Installez la préproduction sur une machine distincte (deux instances Caddy ne peuvent pas partager les ports 80 et 443 d'un même hôte), avec la même procédure et :

- son propre domaine (`preprod.revone.example.com`), son propre `.env` et **ses propres secrets** ;
- un `ADMIN_EMAILS` limité à l'équipe ;
- aucune donnée de production, sauf jeu anonymisé ;
- un accès restreint si possible, par exemple en ajoutant en tête du bloc de site du Caddyfile de préproduction :

  ```caddyfile
  @exterieur not remote_ip 203.0.113.0/24
  respond @exterieur "Accès réservé" 403
  ```

Déploiement de la version candidate (INF-07) :

1. Gel du code : la branche principale passe l'intégration continue (lint, types, tests, compilation, audit, image Docker).
2. Étiquetage : `git tag -a v1.1.0-rc1 -m "REVONE 1.1.0, version candidate 1"` puis `git push --tags`.
3. Sur la préproduction : `git fetch --tags && git checkout v1.1.0-rc1`, puis `docker compose build --pull app && docker compose up -d`.
4. Contrôles : section 17, test de restauration, parcours de recette.
5. Après le comité Go/No-Go : étiquette `v1.1.0` sur le même commit, puis déploiement en production.

## 16. Installation sans Docker

Possible sur un serveur disposant de Node.js 22.13 ou plus récent :

```bash
npm ci
npm run build
npm prune --omit=dev
NODE_ENV=production node src/index.js
```

- Les variables d'environnement peuvent venir d'un fichier `.env` à la racine (lu par le serveur) ou du gestionnaire de services. Définissez `NODE_ENV=production`, `TRUST_PROXY=true`, et des chemins absolus pour `DATA_DIR`, `BACKUP_DIR` et `ANCHOR_FILE`.
- N'utilisez pas `npm run start:prod` après `npm prune --omit=dev` : il dépend de `cross-env`, une dépendance de développement.
- Exemple d'unité systemd :

  ```ini
  [Unit]
  Description=REVONE
  Wants=network-online.target
  After=network-online.target

  [Service]
  User=revone
  WorkingDirectory=/opt/revone
  EnvironmentFile=/etc/revone/revone.env
  Environment=NODE_ENV=production
  ExecStart=/usr/bin/node src/index.js
  Restart=on-failure
  KillSignal=SIGTERM
  TimeoutStopSec=30

  [Install]
  WantedBy=multi-user.target
  ```

- Placez Caddy devant avec le même `deploy/Caddyfile`, en remplaçant `app:3001` par `127.0.0.1:3001` et `{$REVONE_DOMAIN}` par le domaine (ou en définissant cette variable pour le service Caddy), et réglez `HOST=127.0.0.1` pour que l'application ne soit pas joignable directement.

## 17. Liste de vérification avant ouverture au public

Configuration et secrets :

- [ ] `APP_SECRET`, `BACKUP_KEY` et `ADMIN_ACCESS_CODE` générés, consignés dans le coffre hors serveur, accessibles à deux personnes ;
- [ ] `.env` en `chmod 600`, absent du dépôt ;
- [ ] `APP_URL` en https, identique au domaine servi par Caddy ;
- [ ] `ADMIN_EMAILS` limité aux administrateurs réels ;
- [ ] secrets de préproduction et de production distincts.

Réseau et HTTPS :

- [ ] DNS A et AAAA corrects, certificat valide, redirection HTTP vers HTTPS effective ;
- [ ] port 3001 non joignable depuis l'extérieur ; SSH restreint ;
- [ ] notification temps réel reçue sans délai (flux `/api/stream` à travers Caddy) ;
- [ ] import d'un fichier volumineux (plus de 1 Go) réussi à travers Caddy.

Administration et comptes :

- [ ] premier administrateur créé, double authentification active, codes de secours au coffre ;
- [ ] code d'administration testé ; aucun compte n'utilise le code de développement ;
- [ ] comptes de test supprimés : `docker compose exec app npm run delete-user -- <email> --confirm` (le dernier administrateur ne peut pas être supprimé) ;
- [ ] liste des utilisateurs relue dans Admin, Utilisateurs.

E-mails :

- [ ] e-mail de test reçu hors indésirables chez au moins deux messageries ;
- [ ] SPF, DKIM et DMARC à `pass` dans les en-têtes ; rapports DMARC reçus.

Sauvegardes, ancrage, supervision :

- [ ] sauvegarde automatique active (`BACKUP_HOUR_UTC`, 2 h UTC par défaut) ; première sauvegarde constatée le lendemain ;
- [ ] copie hors serveur opérationnelle (`BACKUP_COPY_DIR` ou rclone) et surveillée ;
- [ ] test de restauration réussi et consigné ;
- [ ] au moins deux cibles d'ancrage configurées ; publication `ok` visible dans Admin, Plateforme ;
- [ ] sonde externe sur `/api/health` toutes les minutes, alerte testée (arrêt volontaire de `app`) ;
- [ ] aucun `startup.warning` au démarrage (`docker compose logs app | grep startup`) ;
- [ ] `docker compose exec app npm run verify` réussi.

Qualité et conformité :

- [ ] intégration continue au vert sur le commit déployé (étiquette Git posée) ;
- [ ] politique de confidentialité et CGU publiées et relues ;
- [ ] registre d'exploitation ouvert : déploiements, sauvegardes testées, restaurations, incidents ;
- [ ] adresse de signalement des vulnérabilités renseignée dans `.github/SECURITY.md`.
