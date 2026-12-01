# REVONE — Traçabilité & sécurité documentaire

Application complète et **autonome** : front React (Vite + Tailwind) + API Node.js avec base SQLite embarquée.
Aucune dépendance à une plateforme externe : tout tourne sur votre ordinateur ou votre serveur.

## Prérequis
- **Node.js ≥ 22.13** (https://nodejs.org — version LTS). Le serveur utilise le module SQLite intégré à Node : aucune base à installer.

## Démarrage en local (3 commandes)
```bash
npm install
cp .env.example .env        # (Windows : copy .env.example .env)
npm run dev
```
- Application : http://localhost:5173  — API : http://localhost:3001
- **Premier compte créé = administrateur** (sauf si `ADMIN_EMAILS` est défini dans `.env`).
- **Code d'accès administrateur** initial : `Revone123` (ou la valeur de `ADMIN_ACCESS_CODE`). Il est stocké haché et se change dans *Admin → Sécurité* — **changez-le avant toute mise en ligne**.
- **E-mails** : sans SMTP configuré, les e-mails (code de vérification, invitations, codes d'autorisation) sont **affichés dans la console du serveur** et enregistrés dans `data/outbox.log`. Pour de vrais e-mails : *Admin → E-mail (SMTP)* (préréglages Gmail, Outlook, OVH, Brevo, bouton de test, mot de passe chiffré) ou variables `SMTP_*` dans `.env` (les réglages de l'admin ont priorité).

## Parcours de test conseillé
1. *S'inscrire* → copier le code à 6 chiffres affiché dans la console → vous arrivez sur le tableau de bord.
2. *Fichiers* → importer un PDF/image → **Protéger** → copier le lien `/v/…` et le code.
3. Ouvrir le lien dans une fenêtre privée → e-mail du destinataire + code → lecture avec filigrane, journal et alertes.
4. Dans le lecteur : tenter *Imprimer* / *Télécharger* → demande d'autorisation → *Demandes* → approuver → saisir le code reçu.
5. *Historique de protection* → révoquer le lien → le lecteur est immédiatement bloqué.
6. *Paramètres → Sécurité* → activer la double authentification (TOTP).
7. `/admin` → code administrateur → utilisateurs, site, messages, moyens de paiement.

## Production
```bash
npm run build
# .env : NODE_ENV=production, APP_URL=https://votre-domaine, SMTP_*, TRUST_PROXY=true derrière un proxy
npm run start:prod        # sert l'API ET le front compilé sur le port PORT
```
Placez un reverse-proxy HTTPS (Caddy / Nginx) devant. Sauvegardez le dossier `data/` (base `revone.db`, fichiers `uploads/`, `secret.key`).

## Tests automatiques
`npm test` lance un serveur temporaire et exécute 100+ vérifications de bout en bout (auth, isolation des données, lecteur sécurisé, journal chaîné, MFA, admin…).

## Architecture
```
server/            API Node sans dépendance (http, crypto, node:sqlite)
  index.js         serveur HTTP + fichiers statiques
  policy.js        règles d'accès par entité (qui lit / écrit quoi)
  events.js        journal de traçabilité chaîné SHA-256 (calculé côté serveur)
  routes/          auth · entities · files · links · public (lecteur) · admin
src/               front React (pages, composants, api/client.js)
data/              base SQLite + fichiers importés (créé au 1er lancement, non versionné)
```

## Limites connues (à connaître)
- Un navigateur ne peut pas empêcher *absolument* une capture d'écran ou la photo d'un écran : REVONE **dissuade, journalise et trace** (filigrane + empreinte forensique), il ne garantit pas l'impossibilité de copie.
- Tous les types de fichiers sont importables (jusqu'à 4 Go, réglable avec `MAX_FILE_SIZE_MB`). Le lecteur affiche PDF, images, vidéo, audio, texte, **Word (.docx), Excel (.xlsx/.xls/.ods) et PowerPoint (.pptx)**. Les autres formats (zip, .doc/.ppt anciens…) sont protégés et tracés mais sans aperçu intégré.
- Capture d'écran : REVONE détecte les raccourcis réellement dédiés à la capture (PrtSc, Win+Maj+S, Cmd+Maj+3/4/5, barre de jeu Windows…). Changer de fenêtre n'est jamais signalé. Une capture faite par un logiciel tiers sans raccourci, un second appareil photo ou un partage d'écran **ne peuvent pas être détectés par un navigateur** ; le filigrane et l'empreinte forensique servent alors à identifier la source d'une fuite.
- Géolocalisation : le lecteur demande la **position GPS** du navigateur (autorisation de la personne) puis retrouve la ville réelle (ex. Korhogo) ; les alertes indiquent « position GPS ». Si elle refuse ou si la page n'est pas en HTTPS/localhost, on retombe sur l'adresse IP, **approximative** (souvent la ville du fournisseur d'accès, d'où « Abidjan » pour tout le pays) et signalée comme telle.
- Les moyens de paiement sont **configurables** (clés chiffrées au repos) mais aucun encaissement n'est branché : c'est un registre de configuration.
- Récupération du code admin perdu : arrêter le serveur, supprimer la ligne `admin_code_hash` de la table `kv` (SQLite), définir `ADMIN_ACCESS_CODE`, redémarrer.
