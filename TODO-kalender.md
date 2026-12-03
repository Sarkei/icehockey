# Kalender-Export — erledigt

STATUS: fertig (03.12.2026)

## Ziel
Spiele des Lieblingsvereins in den Handy-Kalender bringen, in einen selbst
gewählten Kalender. Weg: ICS-Abo-Link pro Konto (PWA/TWA kann nicht direkt in
den Kalender schreiben).

## Erledigt
1. [x] `server/kalender.ts` — ICS-Bau, Zeitzone Europe/Berlin, Falten, Filter
2. [x] DB-Spalten in `server/konten.ts` (Token + drei Optionen, Migration)
3. [x] Routen in `server/kalender-route.ts`
4. [x] Einstellungen-Karte (`src/components/KalenderKarte.tsx`)
5. [x] Einzelspiel-Export auf der Spielseite
6. [x] `server/saison.ts` — ganze Saison je Verein für alle drei Ligen
7. [x] Build, Tests (`scripts/kalender-test.ts`, `scripts/pruef-saison.mts`),
        Deploy, Live-Prüfung mit `icalendar`
8. [x] README und STAND ergänzt

## Erkenntnisse
- **HashRouter:** Links in die App brauchen `/#/spiel/…`. Ohne `#` landet der
  Klick auf der Startseite.
- **NHL-Saisonplan** hat `name` nicht gefüllt — nur `commonName` + `placeName`;
  erst zusammengesetzt ergibt „Toronto Maple Leafs".
- **DEL-Vergangenheit** hat auf penny-del.org keine Uhrzeit; für künftige Spiele
  ist sie da, und nur die landen im Kalender.
- **Sync-Falle:** `github-sync/repos/` wird alle 15 Minuten überschrieben. Wer
  dort schreibt, muss mit einem frischen Klon unter `workspace/` arbeiten.
