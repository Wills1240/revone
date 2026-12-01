# Journal des modifications

Les évolutions notables de REVONE sont consignées ici. Le format s'inspire de [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et les numéros de version suivent le [versionnage sémantique](https://semver.org/lang/fr/). Les références entre crochets renvoient aux actions du plan opérationnel de lancement (epics INF, PRO, SEC, DAT, RGP, QUA, UX, COM ; import Jira : `docs/JIRA-IMPORT.csv`).

## [1.1.0] - 2026-12-01

Version candidate issue du Sprint 1 du plan opérationnel : socle de production sécurisé, protection des documents au repos, journal probant, exploitation outillée et refonte de l'expérience. Tests de bout en bout : 234 vérifications.

### À lire avant la mise à jour

- **Sauvegardez le dossier `data/` avant le premier démarrage** : la migration chiffre les fichiers existants et ne peut pas être annulée (la 1.0 ne lit pas les fichiers chiffrés).
- **Production : reprenez le contenu de `data/secret.key` dans `APP_SECRET`**, puis ne le changez plus jamais.
- Nouvelles exigences en production : `APP_SECRET`, `APP_URL` en https, `ADMIN_EMAILS`, `ADMIN_ACCESS_CODE` robuste et double authentification des administrateurs.
- Procédure complète : `docs/DEPLOIEMENT.md`, section 14 ; poste local : `LISEZMOI-MISE-A-JOUR.txt`.

### Modifications incompatibles

- Le serveur refuse de démarrer en production sans `APP_SECRET` (32 caractères minimum, jamais lu dans `data/`), avec une `APP_URL` non https, sans `ADMIN_EMAILS` ou sans `ADMIN_ACCESS_CODE` robuste lorsque le code enregistré est absent ou vaut le code de développement.
- Fichiers importés chiffrés au repos : retour à la 1.0 uniquement par restauration de la sauvegarde préalable.
- Session web en cookie HttpOnly : tous les utilisateurs doivent se reconnecter. Une requête qui modifie un état avec ce cookie doit porter `X-Revone-Client: web` et venir de l'origine de l'application ; les clients `Authorization: Bearer` ne sont pas concernés.
- Sessions de lecture des documents partagés raccourcies (30 minutes renouvelables, 8 heures au plus) et liées à l'appareil et à l'adresse IP.
- Base SQLite ouverte par better-sqlite3 (module natif) au lieu de `node:sqlite` ; Node.js 22.13 au minimum.
- Administration en production : adresse dans `ADMIN_EMAILS`, double authentification active et code robuste ; le code `Revone123` est refusé.

### Infrastructure et mise en production (INF)

- [INF-02] Intégration continue GitHub Actions (`.github/workflows/ci.yml`) à chaque push et pull request : lint, vérification des types, tests de bout en bout, compilation du front, `npm audit --omit=dev --audit-level=moderate`, et construction de l'image Docker sans publication.
- [INF-02] `Dockerfile` multi-étapes sur `node:22-bookworm-slim` : compilation du front, dépendances de production seules, image finale exécutée par un utilisateur non root, volumes `/data`, `/backups` et `/anchors`, sonde de santé sans curl. `.dockerignore` excluant données, sauvegardes, secrets et tests.
- [INF-03] `docker-compose.yml` (application et Caddy) et `deploy/Caddyfile` : HTTPS automatique, redirection HTTP, flux temps réel sans mise en mémoire tampon (`flush_interval -1`), requêtes jusqu'à 4 Gio, compression zstd et gzip hors flux SSE, en-têtes `X-Forwarded-*` fiables, suppression des en-têtes de pays forgeables.
- [INF-03] Contrôles de démarrage en production : erreurs bloquantes (secret, URL, administrateurs, code d'accès) et avertissements (SMTP, `TRUST_PROXY`, sauvegardes, ancrage).
- [INF-03] `.env.example` réécrit : chaque variable documentée (rôle, valeur par défaut, caractère obligatoire en production), règles d'écriture compatibles avec Docker.
- [INF-03] Guide de mise en production `docs/DEPLOIEMENT.md` : secrets, `.env`, Docker Compose et Caddy, DNS, sauvegardes et restauration, ancrage, supervision, mise à jour, migration depuis la 1.0, préproduction, liste de vérification avant ouverture.
- [INF-04] Administration durcie : `ADMIN_EMAILS` obligatoire en production et contrôlé à l'ouverture comme à la promotion d'un compte ; double authentification exigée (`ADMIN_REQUIRE_MFA`) et non désactivable par un administrateur ; code d'accès robuste (10 caractères, 3 types) haché, limité à 5 essais par 15 minutes ; accès d'une heure par cookie `SameSite=Strict` ; `npm run reset-admin-code -- <code>` et `npm run delete-user -- <email> --confirm` pour retirer les comptes de test.
- [INF-05] Envoi d'e-mails : guide SMTP avec exemples d'enregistrements SPF, DKIM et DMARC, alignement du domaine d'expédition ; test d'envoi depuis l'administration.
- [INF-06] `Permissions-Policy` corrigée (géolocalisation autorisée pour l'application seule, caméra, micro, paiement et USB désactivés) ; CSP stricte des pages (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`) et de l'API (`default-src 'none'`) ; HSTS en production ; COOP et CORP.
- [INF-07] Version 1.1.0 candidate : numéro de version, notes de version, procédure d'étiquetage et de déploiement en préproduction.

### Protection des documents (PRO)

- [PRO-01] Chiffrement des fichiers au repos en AES-256-GCM par blocs de 64 Kio, une clé par fichier enveloppée par une clé maîtresse dérivée d'`APP_SECRET` ; blocs liés au fichier et à leur position ; lectures partielles (Range) authentifiées ; chiffrement à la volée pendant l'import ; empreinte SHA-256 du contenu. Migration automatique des fichiers existants au démarrage.
- [PRO-02] Secret applicatif obligatoire en production, lu uniquement dans l'environnement ; `data/secret.key` réservé au développement. `npm run secret` génère `APP_SECRET`, `BACKUP_KEY` et `ADMIN_ACCESS_CODE`.
- [PRO-03] Sauvegardes chiffrées (`.rvbk`, scrypt puis AES-256-GCM) de la base (copie cohérente à chaud), des fichiers et du secret : quotidiennes (`BACKUP_HOUR_UTC`), manuelles (`npm run backup`, administration), rotation (`BACKUP_RETENTION`), copie vers un second emplacement (`BACKUP_COPY_DIR`).
- [PRO-04] Restauration dans un dossier vide suivie d'une vérification complète (`npm run restore`) ; vérification d'un dossier de données en service (`npm run verify`) : intégrité SQLite, authentification de chaque fichier, chaînes et ancrages.
- [PRO-05] Sessions de lecture enregistrées côté serveur, courtes et renouvelables (`VIEWER_SESSION_MINUTES`, `VIEWER_SESSION_MAX_HOURS`), liées à l'appareil et à l'IP (`VIEWER_BIND_IP`), révocables par le propriétaire, cookie HttpOnly limité au lien ; lien de fichier non réutilisable ailleurs.
- [PRO-06] Journal haché v2 : l'empreinte couvre tous les champs probants (IP, localisation, appareil, session, consentement, blocage) en JSON canonique ; les événements v1 restent vérifiables. Ancrage externe périodique et chaîné (`ANCHOR_FILE`, `ANCHOR_WEBHOOK_URL`, `ANCHOR_EMAIL`), consultable, forçable et vérifiable depuis l'administration ; suppressions de compte consignées.

### Sécurité applicative (SEC)

- [SEC-01] Rapport de traçabilité : toutes les valeurs insérées sont échappées.
- [SEC-02] Session web dans un cookie HttpOnly, Secure et SameSite (préfixe `__Host-` en production), protection CSRF par en-tête client et contrôle d'origine, expiration gérée avec retour à la connexion ; jeton Bearer conservé pour le mobile ; plus aucun jeton dans le stockage du navigateur.
- [SEC-03] Limites de débit persistantes en base, conservées après un redémarrage.
- [SEC-04] Identification des lecteurs limitée par IP et par lien, réponses uniformes sans fuite d'information.
- [SEC-05] Hachage scrypt asynchrone (paramètres relevés, re-hachage transparent des anciennes empreintes), coût constant pour un compte inexistant ; délais de réception des en-têtes, des corps JSON et des connexions inactives.
- [SEC-06] Quotas de stockage par utilisateur (`STORAGE_QUOTA_MB`, modifiable compte par compte), réserve disque (`DISK_RESERVE_MB`), refus propre des imports et alerte des administrateurs.
- [SEC-07] SheetJS `xlsx` 0.20.3 (distribution officielle) en remplacement de la 0.18.5 vulnérable ; React Router 7.18.
- [SEC-08] Audit des dépendances : résolutions forcées d'`echarts` et d'`uuid`, 0 vulnérabilité connue ; audit automatique en intégration continue.

### Données (DAT)

- [DAT-01] Passage de `node:sqlite` à better-sqlite3 (mode WAL), migrations versionnées et transactionnelles (`PRAGMA user_version`), refus de démarrer sur une base plus récente que le serveur.
- [DAT-02] Filtrage, tri et pagination exécutés en SQL ; toute la couche de données isolée dans `server/db/`, en préparation d'un passage à PostgreSQL.

### Conformité RGPD (RGP)

- [RGP-01] Export complet des données du compte (JSON) et suppression définitive en libre-service, avec contrôle du mot de passe et de la double authentification ; suppression d'un compte par l'administration ou par `npm run delete-user`.
- [RGP-02] Consentement explicite et versionné du lecteur avant toute géolocalisation, enregistré dans le journal haché.

### Qualité et performance (QUA)

- [QUA-01] Lint sans erreur.
- [QUA-02] Limite réelle d'import et espace disponible exposés par l'API (`/api/meta`, `/api/account/storage`) et contrôlés avant l'envoi.
- [QUA-03] Journaux structurés (JSON en production, champs sensibles masqués, identifiant de requête `X-Request-Id`) ; `/api/health` (503 si base ou disque en défaut) et `/api/health/live` ; alertes d'exploitation par e-mail.
- [QUA-04] Vérification TypeScript (`npm run typecheck`, mode strict, JSDoc) de `security.js`, `policy.js` et `events.js` ; `npm run check` enchaîne lint, types, tests et compilation.
- [QUA-05] Garde d'erreur de l'interface (plus d'écran blanc), erreurs auparavant silencieuses affichées ; lecteur de texte corrigé (encodage, 2 Mo au plus).
- [QUA-06] Pages chargées à la demande et bibliothèques regroupées (démarrage de 427 Ko) ; notifications en temps réel par Server-Sent Events (`/api/stream`) au lieu du sondage périodique.
- [QUA-07] Accessibilité : contrastes AA, focus visible, lien d'évitement, rôles et libellés ARIA.
- [QUA-08] Confirmations unifiées ; lecteur sécurisé découpé en modules.
- [QUA-09] Non-régression : 234 vérifications de bout en bout (authentification, isolation des données, lecteur, chiffrement, journal, sauvegarde et restauration, persistance après redémarrage) ; documentation mise à jour (`README.md`, `SECURITY.md`, `docs/DEPLOIEMENT.md`, ce journal).

### Expérience utilisateur (UX)

- [UX-01] Vocabulaire harmonisé (« Empreinte invisible », « Nouvelle protection »).
- [UX-02] Squelettes de chargement et états d'erreur avec « Réessayer ».
- [UX-03] Mouvement : pastille de navigation glissante, transitions d'onglets sans chevauchement, apparition des cartes en cascade, balayage sur mobile, en-tête flottant ; préférence de mouvement réduit respectée.
- [UX-06] Lecteur sécurisé : séquence d'entrée animée.
- [UX-07] Palette de commandes Ctrl+K et raccourcis clavier.
- [UX-08] Thème sombre complet (clair, sombre ou réglage du système).
- [UX-09] E-mail de première consultation d'un document et résumé hebdomadaire d'activité (`DIGEST_HOUR_UTC`), désactivables dans les préférences de notification.
- [UX-10] `robots.txt` et `sitemap.xml` servis par l'application à partir d'`APP_URL`.
- [UX-11] Modèles de protection réutilisables côté serveur (50 par utilisateur).
- Configuration du compte : profil modifiable, notifications, apparence, export et suppression des données.

### Communication (COM)

- [COM-01] Documentation alignée sur la promesse réelle : REVONE dissuade, trace et prouve ; ses limites (capture ou photographie de l'écran) sont exposées dans `README.md` et `SECURITY.md`.

### Corrections

- Le PDF ne s'affichait pas dans le lecteur sécurisé (directive `frame-ancestors`).

### Dépendances

- Ajouts : `better-sqlite3` 12.11, `framer-motion` 11 ; développement : `typescript` 5.9, `@types/node` 22.
- Mises à jour : `react-router-dom` 7.18, `xlsx` 0.20.3 (SheetJS).
- Résolutions forcées : `echarts` 6.1 et `uuid` 11.1.

## [1.0.0]

Première version autonome : front React (Vite, Tailwind) et API Node.js sans framework avec base SQLite embarquée (`node:sqlite`), en remplacement de l'export d'origine dépourvu de backend. Contrôles d'accès côté serveur, journal chaîné calculé par le serveur, double authentification TOTP, lecteur sécurisé avec filigrane, demandes d'autorisation, collaboration et administration.

