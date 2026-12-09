# REVONE

Plateforme de protection et de traçabilité documentaire. Version 1.1.0.

REVONE permet de partager des documents confidentiels avec des tiers tout en gardant la maîtrise de leur diffusion :

- import de fichiers de tout type (jusqu'à 4 Go), **chiffrés au repos** (AES-256-GCM, une clé par fichier) ;
- liens protégés : code d'accès, destinataire nominatif, date d'expiration, nombre maximal de consultations, verrouillage géographique, révocation immédiate ;
- lecteur sécurisé dans le navigateur : filigrane nominatif, empreinte forensique invisible, impression, copie et téléchargement soumis à autorisation, détection des raccourcis de capture ; affichage des PDF, images, vidéos, sons, textes, documents Word, Excel et PowerPoint ;
- **journal de traçabilité probant** : chaque consultation et chaque tentative est horodatée et chaînée par le serveur (SHA-256), avec ancrage périodique hors du serveur ;
- alertes et notifications en temps réel, demandes d'autorisation, collaboration, rapports PDF, double authentification, administration.

La promesse est claire : REVONE **dissuade, trace et prouve**. Un navigateur ne peut pas empêcher absolument une capture ou une photographie de l'écran ; le filigrane et l'empreinte forensique permettent alors d'identifier l'origine d'une fuite (voir [Limites connues](#limites-connues)).

## Pile technique

| Couche | Technologies |
|---|---|
| Front | React 18, Vite 6, Tailwind CSS 3, Radix UI, TanStack Query 5, React Router 7, Framer Motion ; visionneuses : PDF du navigateur, mammoth (Word), SheetJS (Excel), pptx-preview (PowerPoint) ; filigrane PDF par pdf-lib |
| API | Node.js 22 (module `http` natif, sans framework), chiffrement par `node:crypto`, client SMTP natif, temps réel par Server-Sent Events |
| Données | SQLite via better-sqlite3 (mode WAL, migrations versionnées), fichiers chiffrés sur disque |
| Qualité | ESLint 9, vérification TypeScript du cœur de sécurité (JSDoc), tests de bout en bout sans dépendance |
| Exploitation | Docker (image Debian slim, utilisateur non root), Docker Compose, Caddy 2 (HTTPS automatique), GitHub Actions |

## Démarrage local

Prérequis : **Node.js 22.13 ou plus récent** (version LTS sur https://nodejs.org). better-sqlite3 installe un binaire précompilé pour Windows, macOS et Linux.

```bash
cd api && npm install        # API
cd ../web && npm install      # front
npm run dev                   # (dans web) lance l'API et le front ensemble
```

- Application : http://localhost:5173 (serveur Vite). API : http://localhost:3001.
- Configuration facultative en développement : dans `api`, `cp .env.example .env` (Windows : `copy .env.example .env`). Toutes les variables y sont décrites.
- Si `ADMIN_EMAILS` est vide, le **premier compte créé devient administrateur** (développement uniquement).
- Code d'accès à l'administration en développement : `Revone123`, ou la valeur de `ADMIN_ACCESS_CODE`.
- Sans SMTP, les e-mails (codes de vérification, invitations, codes d'autorisation) s'affichent dans la console du serveur, dans `data/outbox.log` et sur `http://localhost:3001/api/dev/outbox`.
- Le secret de développement est créé dans `data/secret.key` au premier lancement.
- Pour diriger le proxy de Vite vers une autre API, définissez la variable `VITE_API_TARGET` dans le shell avant `npm run dev`.

Sous Windows, `api/scripts/windows/MISE-A-JOUR.bat` installe les dépendances et lance l'application ; `REINITIALISER-CODE-ADMIN.bat` (même dossier) remet le code d'administration de développement.

## Organisation du dépôt

Deux projets indépendants, chacun avec ses dépendances (`package.json`) :

```text
api/                      API Node.js (serveur) et exploitation
  src/                    code du serveur
    index.js              serveur HTTP, contrôles de démarrage, service du front compilé (../web/dist)
    config.js             configuration (variables d'environnement)
    http.js, auth.js      routeur, cookies, en-têtes de sécurité, sessions et CSRF
    security.js           mots de passe, jetons, chiffrement de champs, TOTP
    storage.js            chiffrement des fichiers par blocs
    policy.js             règles d'accès par entité
    events.js, anchor.js  journal chaîné et ancrage externe
    backup.js, jobs.js    sauvegardes chiffrées et tâches planifiées
    realtime.js           notifications temps réel (SSE)
    db/                   couche SQL (connexion, migrations, requêtes)
    routes/               auth, entities, files, explorer, links, public (lecteur), admin
  scripts/                exploitation : secret, sauvegarde, restauration, vérification, comptes (windows/ : lanceurs .bat)
  tests/smoke.mjs         tests de bout en bout
  deploy/                 Caddyfile (reverse-proxy HTTPS) et serveur/ (publication sur le serveur partagé)
  docs/                   guide de déploiement, journal des versions, diagnostic, import Jira, fiche technique
  Dockerfile, docker-compose.yml, .env.example
  data/                   base et fichiers (créé au premier lancement, non versionné)
web/                      front React
  src/                    pages, composants, client d'API
  public/                 icônes et manifeste
  scripts/dev.js          lance l'API et Vite ensemble
.github/                  intégration continue, surveillance, SECURITY.md, CODEOWNERS
```

## Commandes

Dans `api` :

| Commande | Rôle |
|---|---|
| `npm run dev` | API seule, avec rechargement automatique |
| `npm start` / `npm run start:prod` | serveur (API et front compilé de `../web/dist`) / en `NODE_ENV=production` |
| `npm test` | tests de bout en bout sur un serveur isolé |
| `npm run lint` / `npm run lint:fix` | analyse statique / corrections automatiques |
| `npm run typecheck` | vérification TypeScript de `security.js`, `policy.js` et `events.js` |
| `npm run check` | lint, types et tests, comme l'intégration continue |
| `npm run secret` | génère `APP_SECRET`, `BACKUP_KEY` et `ADMIN_ACCESS_CODE` |
| `npm run backup` | sauvegarde chiffrée immédiate (nécessite `BACKUP_KEY`) |
| `npm run restore -- <archive> <dossier>` | restauration dans un dossier vide, puis vérification complète |
| `npm run verify` | vérification du dossier de données : base, fichiers, chaînes du journal, ancrages |
| `npm run delete-user -- <email> --confirm` | suppression définitive d'un compte et de ses données |
| `npm run reset-admin-code -- [code]` | réinitialisation du code d'administration (code robuste obligatoire en production) |

Dans `web` :

| Commande | Rôle |
|---|---|
| `npm run dev` | API (`../api`) et front Vite ensemble |
| `npm run dev:web` | front seul |
| `npm run build` | compilation du front dans `web/dist` |
| `npm run lint` / `npm run lint:fix` | analyse statique / corrections automatiques |

## Tests

```bash
cd api && npm test          # vérifications de bout en bout
cd api && npm run check     # lint, types et tests
cd web && npm run check     # lint et compilation
```

`npm test` démarre un serveur isolé sur un port aléatoire avec un dossier de données temporaire, exerce l'API comme le feraient le front, l'application mobile et un attaquant (authentification, isolation des comptes, lecteur sécurisé, chiffrement, journal, sauvegarde et restauration), puis le redémarre pour vérifier la persistance. L'intégration continue (`.github/workflows/ci.yml`) exécute ces contrôles pour l'API et le front, l'audit des dépendances de production et la construction de l'image Docker à chaque push.

## Production

Le déploiement de référence utilise Docker Compose et Caddy :

```bash
cd api
cp .env.example .env      # puis renseigner les variables obligatoires
docker compose up -d --build
```

Le guide pas à pas (secrets, HTTPS, e-mails, sauvegardes, restauration, supervision, migration depuis la 1.0) est dans [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md).

## Documentation

- [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md) : mise en production et exploitation.
- [SECURITY.md](../.github/SECURITY.md) : architecture de sécurité et signalement des vulnérabilités.
- [CHANGELOG.md](docs/CHANGELOG.md) : contenu de chaque version.
- [.env.example](.env.example) : toutes les variables de configuration.
- [LISEZMOI-MISE-A-JOUR.txt](docs/LISEZMOI-MISE-A-JOUR.txt) : mise à jour d'une installation locale.
- [docs/JIRA-IMPORT.csv](docs/JIRA-IMPORT.csv) : actions du plan opérationnel, au format d'import Jira.
- [docs/Revone_Fiche_Technique_Code_Source.pdf](docs/Revone_Fiche_Technique_Code_Source.pdf) : fiche technique.

## Limites connues

- Capture d'écran : REVONE détecte les raccourcis dédiés (Impr. écran, Win+Maj+S, Cmd+Maj+3, 4 ou 5, barre de jeu Windows) sans signaler un simple changement de fenêtre. Une capture par un logiciel tiers sans raccourci, un second appareil ou un partage d'écran ne peuvent pas être détectés par un navigateur ; le filigrane et l'empreinte forensique servent alors à identifier la source.
- Géolocalisation : après consentement du lecteur, la position du navigateur donne la ville réelle ; sans consentement ou hors HTTPS, la localisation par adresse IP est approximative (souvent la ville du fournisseur d'accès) et signalée comme telle.
- Formats : tous les fichiers sont protégés et tracés ; les formats sans visionneuse intégrée (archives, anciens .doc et .ppt) ne sont pas prévisualisés.
- Moyens de paiement : configurables (clés chiffrées au repos), sans encaissement branché.
- Une instance correspond à un processus applicatif unique (SQLite).
