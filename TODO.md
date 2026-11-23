# TODO — Icehockey-App (DEL2/DEL/NHL)

## Ziel
Eine Web-App, die Tims DEL2-App und Starbulls-App ersetzt: Lieblingsverein im Profil,
Startseite mit allem zum Verein, Live-Board bei Spieltagen, Tabellen mit Live-Umschaltung,
Spielplan (vergangen/zukünftig), News (Liga + Verein), Push-Benachrichtigungen per Pushover.

## Entscheidungen (von Tim bestätigt)
- **Datenquelle:** DEL2.org scrapen, kostenlos. Live alle 15 Sekunden pollen
  (Quelle aktualisiert selbst nur alle 60 s — 15 s ist trotzdem 4× schneller als die App).
  Später auf SportsAPI365 MEGA (Socket.IO-Push) umrüsten, wenn zu langsam.
- **Ligen:** DEL2 + DEL + NHL, auch wenn DEL/NHL weniger Details haben.
- **Code** liegt in `projekte/icehockey` auf Google Drive (Sync nach GitHub).
- **Pushover** als Push-Benachrichtigung, Keys in den Einstellungen eintragbar.

## Datenlage (recherchiert, 23.11.2026)
- `del-2.org` mit normalem User-Agent (sonst 403): Tabelle, Spielplan, Live, News,
  Spiel-Details mit Torschützen + Minute, Lineup (Reihen/Torhüter/Coaches/Schiedsrichter),
  Spielerstats, Top-3-Spieler.
- Verein Rosenheim = `club=44`. News pro Verein: `/news/?club=44`.
- Keine offizielle API. Live-Seite refresht per `window.location.reload()` alle 60 s.
- Sofascore-API blockt (403). SportStatsAPI/SportsAPI365 kostenpflichtig.

## Pakete

- [ ] 1. Grundgerüst: Vite + React + Express + Postgres, Design-System von Tim
- [ ] 2. Scraper del-2.org: Tabelle, Spielplan, News, Spiel-Detail
- [ ] 3. Server: Cache, 15-s-Polling für Live, Endpunkte
- [ ] 4. UI: Startseite (Favorit), Tabelle + Live-Tabelle, Spielplan, News
- [ ] 5. Spiel-Detailseite mit Verlauf, Lineup, Stats
- [ ] 6. Einstellungen: Liga + Lieblingsverein + Pushover-Keys
- [ ] 7. Pushover: Tore und Spielende als Push
- [ ] 8. Deploy auf NAS, Container + Tunnel-Route
- [ ] 9. Drive-Sync nach projekte/icehockey

## Arbeitsweise
Nach jedem Paket: Build und echter Aufruf. Am Ende Bundle gegen Container prüfen,
Git gepusht, Testdaten weg.

## Notizen
- GH_TOKEN liegt in /opt/data/.env; `gh` unter /opt/data/bin/gh.
- Deploy-Muster: dist + server.js in Container, restart, Hash vergleichen.
