# Mitmachen — Icehockey

## Einrichten

```bash
git clone https://github.com/Sarkei/icehockey.git
cd icehockey
npm install
npm run dev
```

Werte aus `.env` (Vorlage: `.env.example`). Die `.env` wird nie committet.

## Arbeiten

- **Ein Commit pro Gedanke.** Nachricht: was und warum, nicht „fix".
- **Vor dem Push:** `npm run build` und `npx tsc --noEmit` müssen grün sein.
- **Farben nie direkt im Code** — über die Tokens aus `design/`, erzeugt aus
  `knowledge/design-system/kit/paletten.json`.
- **Datenbankänderung?** Immer als Migration (`ALTER TABLE IF NOT EXISTS`), nie
  von Hand.
- **Scraper-Änderungen** immer gegen die echte Seite prüfen.

## Fallstricke

- **User-Agent ist Pflicht**, sonst HTTP 403.
- **Die App routet über den Hash** — Links brauchen `/#/spiel/…`.
- **Vereinsnews** kommen aus `#club-news` der Clubseite, nicht aus `/news/?club=`.

## Deploy

`vite build` + esbuild für `server.ts`, dann `docker cp` für `server.js` und
`dist/.`, dann `docker restart icehockey`.

Rollback: `/tmp/sich` im Container enthält den vorherigen Stand.
