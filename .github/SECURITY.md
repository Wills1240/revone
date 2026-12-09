# Politique de sécurité de REVONE

REVONE protège des documents confidentiels partagés avec des tiers et produit un journal de traçabilité à valeur probante. Ce document résume l'architecture de sécurité de la version 1.1, ses limites connues, les responsabilités de l'exploitant et la procédure de signalement des vulnérabilités.

## Versions maintenues

| Version | Correctifs de sécurité |
|---|---|
| 1.1.x | oui |
| 1.0.x | non : mettez à jour (voir `api/docs/DEPLOIEMENT.md`, section 14) |

## Signalement d'une vulnérabilité

Merci de signaler toute vulnérabilité de manière confidentielle, sans ouvrir de ticket public :

- adresse : **securite@[à compléter]** ;
- clé de chiffrement : [à compléter, facultatif].

Indiquez la version concernée, une description, les étapes de reproduction, l'impact estimé et, si possible, une preuve de concept. N'incluez aucune donnée personnelle réelle.

Nos engagements :

- accusé de réception sous 3 jours ouvrés ;
- première évaluation de la gravité sous 10 jours ouvrés ;
- correctif publié selon la gravité, et information du rapporteur à chaque étape ;
- divulgation coordonnée, au plus tard 90 jours après le signalement sauf accord contraire ;
- mention du rapporteur dans les notes de version s'il le souhaite.

Nous ne poursuivrons pas une recherche menée de bonne foi qui respecte ces règles : tests limités à vos propres comptes ou à une instance de test, aucun accès aux données d'autrui, aucune dégradation du service (pas de déni de service, pas d'envoi massif), arrêt et signalement dès qu'une donnée sensible est exposée.

Hors périmètre : rapports d'outils automatisés sans démonstration d'impact, absence d'en-têtes sans conséquence exploitable, ingénierie sociale, attaques physiques, capture d'écran ou photographie d'un document affiché (limite connue, voir plus bas).

## Architecture de sécurité

### Chiffrement des fichiers au repos

- Chaque fichier importé a sa propre clé de 256 bits (DEK), tirée au hasard.
- La DEK est enveloppée en AES-256-GCM par une clé maîtresse (KEK) dérivée d'`APP_SECRET` par HKDF-SHA256 ; seule la clé enveloppée est enregistrée en base.
- Le contenu est chiffré en AES-256-GCM par blocs de 64 Kio. Le nonce est le numéro du bloc (unique, la clé étant propre au fichier) ; les données associées lient l'identifiant du fichier, le numéro du bloc et un indicateur de dernier bloc : permuter, déplacer ou tronquer des blocs fait échouer la lecture.
- Les lectures partielles (en-tête HTTP Range, vidéo, gros PDF) ne déchiffrent que les blocs concernés, chacun authentifié.
- L'import est chiffré à la volée : aucun fichier n'est écrit en clair sur le disque. L'empreinte SHA-256 du contenu en clair est conservée pour la preuve d'intégrité.
- `npm run verify` authentifie chaque bloc de chaque fichier et contrôle les empreintes.

### Secret applicatif

- `APP_SECRET` (32 caractères minimum) est obligatoire en production et vient exclusivement de l'environnement : il n'est jamais stocké dans le dossier des données, pour qu'une copie de ce dossier ne suffise pas à déchiffrer les fichiers.
- Il sert à dériver la KEK, à signer les jetons (HMAC-SHA256), à chiffrer les champs sensibles (secrets TOTP, mot de passe SMTP, clés de paiement) et à calculer les empreintes HMAC des codes.
- Il ne doit jamais changer : il doit être conservé dans un coffre, hors du serveur.

### Comptes et mots de passe

- Hachage scrypt asynchrone (N = 32768, r = 8, p = 1) ; les empreintes plus faibles sont re-hachées à la connexion suivante.
- Coût identique pour un compte inexistant, réponses uniformes : pas d'énumération des comptes.
- Verrouillage du compte 15 minutes après 5 échecs, et limite de tentatives par adresse IP.
- Vérification de l'adresse e-mail par code à usage unique avant toute connexion ; réinitialisation du mot de passe par lien à usage unique.
- Double authentification TOTP (RFC 6238) : secret chiffré au repos, codes de secours stockés sous forme d'empreintes.

### Sessions web, mobile et protection CSRF

- Navigateur : jeton de session dans un cookie `HttpOnly`, `SameSite=Lax`, avec `Secure` et préfixe `__Host-` en production HTTPS. Aucun jeton n'est accessible aux scripts de la page.
- Toute requête qui modifie un état avec ce cookie doit porter l'en-tête `X-Revone-Client: web` et provenir de l'origine de l'application (`APP_URL`) : une page tierce ne peut pas forger de requête authentifiée.
- Mobile et intégrations : jeton `Authorization: Bearer`, non exposé aux attaques CSRF.
- Chaque utilisateur porte une version de jeton : « tout déconnecter », changement de mot de passe ou changement de rôle révoquent toutes ses sessions.

### Sessions de lecture des documents partagés

- Courtes (30 minutes renouvelables, 8 heures au plus) et enregistrées côté serveur.
- Liées à l'appareil (empreinte de l'agent utilisateur) et à l'adresse IP (`VIEWER_BIND_IP`) : un lien de fichier copié ne fonctionne pas ailleurs.
- Révocables par le propriétaire à tout moment ; la révocation ou l'expiration d'un lien coupe immédiatement l'accès.
- Cookie de lecture `HttpOnly`, `SameSite=Strict`, limité au chemin du lien concerné.
- Code d'accès, adresse du destinataire, limite de consultations, date d'expiration et verrouillage géographique sont contrôlés côté serveur.

### Administration

- Accès réservé aux comptes de rôle administrateur dont l'adresse figure dans `ADMIN_EMAILS` (obligatoire en production).
- Double authentification obligatoire en production (`ADMIN_REQUIRE_MFA`).
- Code d'accès supplémentaire robuste (10 caractères minimum, 3 types de caractères), stocké sous forme d'empreinte HMAC, limité à 5 essais par 15 minutes ; le code de développement est refusé en production.
- L'accès accordé dure une heure (cookie `SameSite=Strict`).
- Le dernier administrateur ne peut pas être supprimé ; les actions d'administration sensibles (déverrouillage, échecs, changement de code, modification ou suppression d'un compte, réglages SMTP) sont journalisées.

### En-têtes HTTP et politique de contenu

- CSP des pages : `default-src 'self'`, `script-src 'self'` (aucun script en ligne), `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'self'`, `upgrade-insecure-requests` en production. Seuls deux services de géolocalisation sont autorisés en connexion sortante ; le lecteur ne les appelle qu'après consentement.
- CSP de l'API : `default-src 'none'; frame-ancestors 'none'`.
- `Strict-Transport-Security` (un an) en production, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy` et `Cross-Origin-Resource-Policy` en `same-origin`.
- `Permissions-Policy` : caméra, micro, paiement et USB désactivés ; géolocalisation autorisée pour la seule application.

### Limites de débit et ressources

- Limites de débit stockées en base : elles survivent aux redémarrages (connexion, codes à usage unique, double authentification, code d'administration, identification des lecteurs, essais de codes d'accès, demandes d'autorisation, événements du lecteur, tests SMTP). Réponse `429`, avec `Retry-After` lorsque le délai est connu.
- Corps JSON limités en taille et en durée de réception ; délais sur les en-têtes et les connexions inactives.
- Quota de stockage par utilisateur, taille maximale par fichier et réserve d'espace disque : un import qui la menacerait est refusé et les administrateurs sont alertés.

### Journal de traçabilité

- Chaque événement (consultation, tentative d'impression, de copie, de capture ou de téléchargement, incident) est horodaté et chaîné **côté serveur** : SHA-256 sur la sérialisation canonique de tous les champs probants (type, horodatage, IP, localisation, appareil, session, consentement, blocage) et de l'empreinte précédente (version 2). Modifier, insérer ou supprimer un événement rompt la chaîne.
- Le journal est immuable par l'API ; les événements de la version 1.0 restent vérifiables avec leur formule d'origine.
- **Ancrage externe** : périodiquement, une empreinte globale de toutes les chaînes, elle-même chaînée, est publiée hors de la base (fichier sur un autre volume, webhook, e-mail). Une altération ultérieure, même par un administrateur du serveur, devient détectable.
- Les chaînes effacées lors d'une suppression de compte sont consignées, pour distinguer un effacement légitime d'une altération.

### Sauvegardes

- Archive complète (copie cohérente de la base, fichiers chiffrés, `APP_SECRET`) chiffrée par `BACKUP_KEY` : dérivation scrypt, puis AES-256-GCM par blocs authentifiés.
- `BACKUP_KEY` donne accès à `APP_SECRET` et doit être protégé au même niveau.
- Restauration dans un dossier vide suivie d'une vérification complète de l'intégrité.

### Données personnelles

- Géolocalisation précise uniquement après consentement explicite et versionné du lecteur ; à défaut, estimation par adresse IP signalée comme approximative.
- Export complet des données et suppression définitive du compte en libre-service.
- Journaux applicatifs structurés dont les champs sensibles (mots de passe, jetons, cookies, codes) sont masqués.

### Chaîne de développement

- Intégration continue à chaque push : lint, vérification des types du cœur de sécurité, tests de bout en bout (dont des scénarios d'attaque), compilation, `npm audit` des dépendances de production (niveau modéré) et construction de l'image Docker.
- Image Docker exécutée par un utilisateur non privilégié, code en lecture seule, sans outils de compilation.

## Limites connues

- Un navigateur ne peut pas empêcher absolument une capture d'écran, une photographie de l'écran ou un partage d'écran. REVONE dissuade (filigrane, blocages, alertes), trace et prouve ; il n'empêche pas toute copie. Le filigrane et l'empreinte forensique servent à identifier la source d'une fuite.
- La localisation par adresse IP est approximative.
- L'instance repose sur SQLite : un seul processus applicatif par instance.
- L'adresse du client est lue dans la première valeur de `X-Forwarded-For` lorsque `TRUST_PROXY=true`. C'est sûr derrière le Caddy fourni, qui remplace cet en-tête ; derrière un CDN qui complète un en-tête fourni par le client, cette valeur peut être forgée.

## Responsabilités de l'exploitant

- Générer et conserver hors serveur `APP_SECRET`, `BACKUP_KEY` et `ADMIN_ACCESS_CODE` ; ne jamais les réutiliser d'un environnement à l'autre.
- Servir l'application uniquement en HTTPS, derrière le reverse-proxy, sans exposer le port de l'application.
- Activer la double authentification de chaque administrateur et limiter `ADMIN_EMAILS`.
- Configurer les sauvegardes quotidiennes, leur copie hors serveur et un test de restauration mensuel.
- Configurer au moins une cible d'ancrage externe hors du serveur.
- Superviser `/api/health` et les journaux, appliquer les mises à jour de sécurité de REVONE, de Docker et du système.

Procédures détaillées : `api/docs/DEPLOIEMENT.md`.
