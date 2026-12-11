# Bauen und Ausliefern getrennt: das Laufzeit-Image enthält nur Bundles und
# Produktionsabhängigkeiten, keine Quelldateien und kein npm-Cache.
FROM node:20-alpine AS laufzeit
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.js ./
COPY dist ./dist

# Die Rechte der gebauten Dateien hängen davon ab, wer `vite build` ausgeführt
# hat. Ein Build als root oder mit strengem umask hinterlässt Schriften, die der
# `node`-Benutzer nicht lesen kann — die App antwortet dann mit 500 auf
# /fonts/…, sichtbar nur als stiller Konsolenfehler. Deshalb hier normalisieren.
RUN chmod -R a+rX ./dist

# Build-Args müssen in dieser Stufe erneut deklariert werden, sonst steht
# 0.0.0-dev in /api/version.
ARG APP_VERSION=0.0.0-dev
ARG GIT_SHA=
ENV APP_VERSION=$APP_VERSION \
    GIT_SHA=$GIT_SHA \
    NODE_ENV=production \
    PORT=3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

USER node
EXPOSE 3000
CMD ["node", "server.js"]
