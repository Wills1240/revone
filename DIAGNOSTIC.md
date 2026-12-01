# Diagnostic complet du code source REVONE et corrections

## 1. Constat sur l'export d'origine
L'archive était une **coquille sans backend** : aucune fonctionnalité ne pouvait fonctionner.
- `src/api/base44Client.js` et le préambule de 28 fichiers : faux client « no-op » (toutes les lectures renvoyaient `[]`, tous les `create` `{}`).
- `vite.config.js` appelait `base44()` sans l'importer → le build échouait.
- `AuthContext.jsx` utilisait `createAxiosClient` inexistant → l'application plantait au démarrage.
- Aucun code serveur : seuls des schémas d'entités et des règles RLS existaient.
- `index.html` : titre « Base44 APP », favicon distant ; `README` et `package.json` liés à la plateforme.
- Fichier parasite `assets/other/%23noise` (page HTML de la plateforme).

## 2. Failles de sécurité corrigées
| Problème d'origine | Correction |
|---|---|
| Code admin `ISG001` **en dur dans le navigateur**, vérifié côté client ; la page /admin n'exigeait même pas le rôle admin | Code haché côté serveur, 5 essais/15 min, rôle admin **et** code requis, jeton d'accès admin d'1 h |
| `SiteConfig` (contenant le code admin) lisible par tout visiteur | Code jamais exposé ; écriture réservée aux admins |
| `PaymentMethod` (clés API secrètes) lisible/modifiable par tous | Admin uniquement ; secrets **chiffrés AES-256-GCM** au repos et masqués |
| `AccessCode` lisible par tous, « hash » = code en clair, modifiable par tous | Aucun accès via l'API générique ; HMAC ; codes liés à l'action ; usage unique |
| URL du fichier protégé exposée dans la config du lien (avant même le code) | Fichier servi uniquement avec une session de lecture signée (6 h) ; coupé après révocation/expiration |
| Journal chaîné calculé **par le client** (falsifiable) | Horodatage + chaînage SHA-256 **côté serveur**, journal immuable (update/delete refusés) |
| Jetons de lien et codes générés par le navigateur ; config (propriétaire, URL fichier, approbateurs) fournie par le client | Générés et imposés par le serveur |
| Un code d'accès initial pouvait autoriser un téléchargement/impression (et se consommer) | Codes à portée `access` / `action` + type d'action |
| Pas de limitation d'essais sur les codes, OTP, connexions | Limitation de débit + verrouillage de compte après 5 échecs |
| Redirection `?redirect=` non validée (open redirect) | Chemins internes uniquement |
| Fichiers privés : n'importe quelle URL externe acceptée, aucun contrôle de type | Types dangereux refusés, URL limitée aux imports REVONE, diffusion authentifiée |
| `SendEmail` ouvert (relais de spam) | Envois côté serveur uniquement, quotas |

## 3. Fonctionnalités incomplètes ou illogiques corrigées
- **Profil d'inscription jamais enregistré** (11 champs collectés puis perdus) → enregistré et affiché dans Paramètres.
- **Révocation de lien** gérée par le lecteur mais **aucun bouton** dans l'interface → ajouté (révoquer / réactiver).
- **`max_views` jamais appliqué** (`view_count` jamais incrémenté) → compteur atomique serveur + sélecteur dans l'assistant de protection.
- **`geo_lock`** : option affichée mais sans effet → pays de la 1ʳᵉ consultation épinglé, accès refusé et alerte critique ailleurs.
- **Associés** : un associé ne pouvait pas enregistrer l'empreinte forensique (RLS) et en générait une différente → empreinte unique et permanente par fichier, partagée.
- Approbation d'une demande : réservée en théorie aux approbateurs mais écrite par le client → endpoint serveur ; le code est **envoyé par e-mail** au demandeur.
- Lien d'invitation : redirection `?next=` ignorée par la page de connexion → corrigée ; invitation expirant à 14 jours ; anti-doublon.
- Double authentification (TOTP) : composants liés à la plateforme et jamais branchés → remplacés par une vraie MFA TOTP + codes de secours dans *Paramètres → Sécurité*, avec étape de connexion.
- Changement de mot de passe, « tout déconnecter », verrouillage de compte, vérification d'e-mail avant connexion : ajoutés.
- Mot de passe oublié : nécessitait un service tiers → lien à usage unique (1 h) par e-mail.
- Aperçu Office via un service Microsoft impossible (fichier derrière session) → message explicite.
- Libellés trompeurs de l'admin (« MES FICHIERS », « taux d'adoption » = fichiers/utilisateurs) → statistiques plateforme correctes via `/api/admin/stats`.
- Listes déroulantes d'expiration affichant « 0 » → libellés lisibles.
- Page 404 en anglais → française et de marque.
- Les routes publiques étaient redirigées vers la connexion en cas de jeton expiré → corrigé.

## 4. Suppression de la plateforme tierce
`@base44/sdk`, `@base44/vite-plugin`, dossier `base44/`, `export-report.json`, variables `VITE_BASE44_*` : supprimés. Dépendances inutilisées retirées (stripe, three, moment, lodash, react-quill, react-markdown…).

## 5. Marque
Aucune occurrence de « Safi » n'existe dans l'archive (recherche insensible à la casse, y compris dans les assets). Le code d'accès par défaut `ISG001` (seule trace d'un sigle d'organisation) a été supprimé. Le produit reste nommé **REVONE** dans toute l'interface, les e-mails et les pages légales.

## 6. Ce qui n'a pas été modifié (fonctionnait déjà)
Design system et pages marketing, moteur de filigrane (`watermark.js`), moteur forensique, vérificateur de chaîne (`logVerifier.js`, compatible avec le nouveau journal serveur), composants UI, pages CGU / confidentialité.

## 7. Seconde passe (retours de test)
- **Import** : plus aucune restriction de type (Word, Excel, PowerPoint, PDF, archives, etc.) ; réception en flux vers le disque, limite portée à 4 Go (`MAX_FILE_SIZE_MB`). Les types non sûrs ne sont jamais interprétés par le navigateur.
- **Lecteur Office** : .docx, .xlsx/.xls/.ods et .pptx s'affichent dans le lecteur (rendu dans une iframe sans script).
- **Capture d'écran** : changer de fenêtre/onglet puis revenir ne déclenche plus rien. Seuls les raccourcis de capture réels sont détectés ; Win/Cmd+Maj n'est retenu que si l'outil de capture prend le focus juste après. Signalement et masquage **instantanés** (couverture noire posée en synchrone dans le DOM, envoi sans attendre la géolocalisation) ; seul le doublon d'un même geste (≈1 s) est ignoré, deux captures distinctes sont toutes signalées.
- **Erreur d'identifiants** : une mauvaise adresse ou un mauvais code ne crée plus de « demande d'accès ». Le propriétaire reçoit « tentative d'accès par une personne non reconnue » (ou « code incorrect saisi »), une seule fois par personne / 5-10 min. Une demande n'existe que si la personne la formule.
- **Géolocalisation** : GPS navigateur + géocodage inverse (Korhogo et non plus « Abidjan » par défaut) ; repli IP clairement étiqueté « approximatif » ; verrouillage géographique sur code pays.
- **Alertes** : « page masquée » n'est plus journalisé ; gestes répétés dédoublonnés.
- **SMTP** : configurable depuis Admin → E-mail (inchangé) ; sans SMTP, les e-mails restent affichés dans la console pour tester en local.
- **Protection préventive** : dès que Win/Cmd + Maj/Alt sont enfoncés, le document est masqué avant la 3ᵉ touche (sans alerte) ; relâché après 1,5 s si aucune capture ne suit.
- **Raccourcis couverts** : PrtSc (+Alt/Ctrl/Maj/Win), Win+Maj+S, Win+G, Win+Alt+R / PrtSc, Cmd+Maj+3/4/5, Cmd+Ctrl+Maj+3/4/5, Ctrl+Maj+S (Edge/Firefox), Ctrl+Maj+5 (Opera), impression par le menu (`beforeprint`).

## 8. Troisième passe (essai réel avec l'Outil Capture d'écran de Windows)
- **Cause constatée** : la capture a été prise alors que l'Outil Capture avait le focus et que le lecteur restait visible derrière. → Le document est désormais **masqué en permanence dès que la fenêtre perd le focus** (autre application, Alt+Tab, outil de capture lancé par son bouton), sans alerte, et réapparaît au retour. Vérifié par `document.hasFocus()` + minuterie de secours (pas de faux masquage quand on clique dans le PDF).
- La touche Windows/Cmd seule masque aussitôt le document (silencieux) ; la combinaison avec Maj/Alt reste, elle, signalée si la capture a lieu.
- **PDF de 171 Mo** : le serveur l'accepte (testé). Le refus venait de l'ancienne limite à 100 Mo conservée dans l'ancien `.env`. La variable s'appelle maintenant `MAX_FILE_SIZE_MB` (4 Go par défaut) et l'ancienne valeur est ignorée.
- **Code admin** : insensible à la casse par défaut (Revone123 = REVONE123 = revone123) ; option « respecter la casse », longueur 4 à 64, tous caractères sans espace. `npm run reset-admin-code` remet Revone123 si l'ancien code d'une base existante est inconnu.
- **Limite incompressible** : un site web ne peut pas interdire à Windows de photographier l'écran. Le blocage total n'existe que dans une application bureau native (affichage « exclu de la capture » de Windows/macOS), non fournie ici.
- **Écran de protection** : tout masquage (capture, perte de focus, touche Windows, impression) affiche le même écran que celui de la plateforme — bouclier or, « ◈ CONTENU MASQUÉ », message explicatif, « PROPRIÉTAIRE NOTIFIÉ · N TENTATIVE(S) » et bouton « Retourner au document » pour les tentatives signalées. Il est posé en synchrone dans le DOM (avant le rendu React).
- **Code admin après mise à jour** : migration unique au premier démarrage de cette version — une base créée par une version précédente est remise à `Revone123` (ou `ADMIN_ACCESS_CODE`) ; les changements faits ensuite dans l'administration sont conservés. `REINITIALISER-CODE-ADMIN.bat` reste disponible en secours.

## 9. Incidents ≠ notifications
Tout était auparavant mélangé sous « Incidents » (consultation, invitation, demande d'accès, tentative de capture…). Classification désormais appliquée côté serveur (champs `category` et `group`) et côté interface (anciennes alertes classées à la volée) :
| Espace | Contenu |
|---|---|
| **INCIDENTS** (sécurité) | capture d'écran, copie, impression sans code, téléchargement bloqué, outils développeur, code incorrect saisi, personne non reconnue, accès hors zone autorisée, et toute alerte « critique » |
| **NOTIFICATIONS** (cloche + page `/notifications`) | *Demandes* : nouvelle demande, code approuvé, demande rejetée · *Collaboration* : invitation envoyée, **« vous avez été invité à collaborer »** (nouveau, pour l'invité), invitation acceptée, protection par un associé · *Autorisations* : téléchargement / impression / capture autorisés · *Activité* : document consulté |
- Cloche dans la barre supérieure (badge doré, aperçu des 8 dernières, « tout lire », onglets Toutes / Non lues) + page complète groupée par jour avec filtres.
- Les compteurs, le badge rouge « Incidents », la barre d'état et le tableau de bord ne comptent plus que les vrais incidents.
- Les messages existants (ex. à l'envoi d'une invitation) sont inchangés.
