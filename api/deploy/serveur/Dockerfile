# REVONE sur le serveur partagé : le front est compilé sur le poste (web/dist), l'image n'installe que
# le pilote SQLite. Aucune compilation lourde sur le serveur, qui héberge d'autres sites.
FROM node:22-bookworm-slim AS deps
WORKDIR /deps
RUN npm install --no-audit --no-fund --no-package-lock better-sqlite3@12.11.1

FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3001 \
    DATA_DIR=/data \
    BACKUP_DIR=/backups \
    ANCHOR_FILE=/anchors/journal.log \
    TRUST_PROXY=true \
    NPM_CONFIG_UPDATE_NOTIFIER=false
WORKDIR /app/api
COPY --from=deps /deps/node_modules ./node_modules
COPY api/package.json ./
COPY api/src ./src
COPY api/scripts ./scripts
COPY web/dist /app/web/dist
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3001/api/health/live', { signal: AbortSignal.timeout(4000) }).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "src/index.js"]
