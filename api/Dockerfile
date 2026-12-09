# REVONE : image de production (API Node et front compilé servis par le même processus).
#
# Construction (depuis la racine du dépôt) : docker build -f api/Dockerfile -t revone .
# Exploitation : voir api/docker-compose.yml et api/docs/DEPLOIEMENT.md.
#
# Image Debian « slim » (glibc) et non Alpine (musl) : better-sqlite3 télécharge un binaire natif précompilé
# pour linux-x64 et linux-arm64 glibc, ce qui évite toute chaîne de compilation dans l'image.

ARG NODE_IMAGE=node:22-bookworm-slim

# ── Étape 1 : compilation du front ────────────────────────────────────────────
FROM ${NODE_IMAGE} AS build
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web ./
RUN npm run build

# ── Étape 2 : dépendances de production uniquement ────────────────────────────
FROM ${NODE_IMAGE} AS deps
WORKDIR /app/api
ENV NODE_ENV=production
COPY api/package.json api/package-lock.json ./
# Si le téléchargement du binaire précompilé de better-sqlite3 échoue (réseau filtré), npm tente une compilation
# locale qui exige python3, make et g++ : ajoutez-les à cette étape seulement, jamais à l'image finale.
RUN npm ci --omit=dev --no-audit --no-fund \
 && npm cache clean --force

# ── Étape 3 : image d'exécution ───────────────────────────────────────────────
FROM ${NODE_IMAGE} AS runtime

LABEL org.opencontainers.image.title="REVONE" \
      org.opencontainers.image.description="Plateforme de protection et de traçabilité documentaire"

# Valeurs adaptées au conteneur. Ne les redéfinissez pas dans .env (même vides) : une variable vide
# transmise par env_file remplace la valeur de l'image.
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3001 \
    DATA_DIR=/data \
    BACKUP_DIR=/backups \
    ANCHOR_FILE=/anchors/journal.log \
    TRUST_PROXY=true \
    NPM_CONFIG_UPDATE_NOTIFIER=false

WORKDIR /app/api

# Dossiers persistants : propriété de l'utilisateur non privilégié « node » (uid 1000), accès réservé.
# Un volume nommé vide reprend ces droits à sa première utilisation.
RUN mkdir -p /data /backups /anchors \
 && chown node:node /data /backups /anchors \
 && chmod 700 /data /backups /anchors

# Le code appartient à root et reste en lecture seule pour le processus applicatif.
COPY --from=deps /app/api/node_modules ./node_modules
COPY --from=build /app/web/dist /app/web/dist
COPY api/package.json ./
COPY api/src ./src
COPY api/scripts ./scripts

USER node

EXPOSE 3001
VOLUME ["/data", "/backups", "/anchors"]

# Sonde de vie sans curl : Node 22 fournit fetch. Le délai de démarrage couvre la migration initiale
# (chiffrement des fichiers d'une base 1.0), pendant laquelle le serveur n'écoute pas encore.
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health/live', { signal: AbortSignal.timeout(4000) }).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["node", "src/index.js"]
