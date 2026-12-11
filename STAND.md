# Stand Icehockey — 03.12.2026

Eishockey-App für DEL2, DEL und NHL. Container `icehockey`, Domain
`eishockey.nas-timgreen.com`.

## Läuft

**Scraper (`server/del2.ts`)** — läuft gegen die echte Seite:
- **Tabelle:** 14 Zeilen mit Rang, Team, Kürzel (SBR), Spielen, Toren, Punkten, Form.
  Verifiziert: Düsseldorfer DEG 46 P, Eisbären Regensburg 35 P, **Starbulls Rosenheim 32 P, Rang 3**.
- **Spiele:** 28 Stück aus der Live-Seite, mit Kürzeln, Ergebnis, Status
  (beendet/live/geplant), Datum und Uhrzeit.
- **News:** 12 Artikel mit Titel und URL, pro Verein filterbar (`?club=44` = Rosenheim).
- **Spiel-Detail:** Drittel-Ergebnisse (1. 2:0 · 2. 0:2 · 3. 0:2), Zuschauer,
  Spieltag, Arena. Boxscore-Tabelle mit Spielerstatistiken (Nr, Name, Pos, T, A, P, +/-).
- **Live-Tabelle:** rechnet laufende Spiele in die Tabelle ein (3 Punkte Sieg,
  Neusortierung nach Punkten und Tordifferenz).

## Wichtige Erkenntnisse

- **User-Agent ist Pflicht.** Ohne ihn antwortet del-2.org mit HTTP 403.
- **Spiele am zuverlässigsten über `aria-label`:** `"Team A 2 zu 4 Team B, Beendet"`.
- **Spielplan kommt aufsteigend** (Spieltag 1 zuerst). „Letzte Spiele“ muss
  deshalb nach Datum absteigend sortieren — `slice(0,5)` direkt auf die
  beendeten Spiele zeigt sonst die fünf ältesten Partien der Saison
  (Helfer: `src/lib/spiele.ts`).
- **Form-Zellen (`S/N`) liefert die Quelle bereits neuestes zuerst.** Nicht
  umdrehen, sonst stehen die letzten fünf Spiele spiegelverkehrt.
- **Spiele haben kein Kürzel.** `spiel.heim.kurz` bleibt leer, nur die Tabelle
  führt Kürzel. Deshalb zeigt die Duell-Seite in den Kurzlisten den Namen
  (zweizeilig) statt eines Kürzels.
- **Club-News haben eine eigene ID.** `/news/?club=16` liefert fremde Meldungen —
  die Club-News-ID der Starbulls ist 188. Vereinsnews deshalb aus dem Abschnitt
  `#club-news` der Clubseite lesen.
- **Gastname fehlt im HTML-Kopf bei manchen Spielen** (kein Drittelblock in der
  erwarteten Form). Dann bleibt `gast` leer — und die Logo-Suche darf ohne Namen
  nicht matchen, sonst bekommen beide Teams das erste Wappen der Tabelle. Der
  Server füllt Heim/Gast samt Kürzel aus den Query-Parametern der App.
- **Pro Spiel gibt es genau ein Foto** (`/media/news/…` im Spielbericht),
  manchmal keins. Eine Galerie führt del-2.org nicht; die Bilder in der
  Seitenleiste eines Artikels gehören zu anderen Meldungen.
- **Spielerfotos** stehen nur in der Kartenansicht (`player-card-avatar`), nicht
  in den Kadertabellen. Pro Karte parsen, sonst greift man das Nationalitäten-
  Fähnchen oder das Bild des nächsten Spielers.
- **Spielerprofil hat mehr als zwei Tabellen:** 0 = Game Logs, 1 = DEL2-Karriere,
  2 = kompletter Werdegang von eliteprospects. Der Kopfbereich (`teamHeader`)
  trägt Geburtstag, Geburtsort, Größe, Gewicht und Fanghand als Kacheln.
- **Drittel über `<small>1.</small>2:0`** — das einzige belastbare Ergebnismuster.
- **Die Spielzeit ist ab dem 2. Drittel die Gesamtspielzeit.** „2. Drittel (26:43)" heißt 6:43 im
  zweiten Drittel. `server/drittel.ts` rechnet um; roh weitergereicht ergab das eine negative
  Restzeit und damit keine Uhr im Widget (behoben in 2.9.0).
- **Torschüsse stehen live auf der Spielseite**, in der Seitenleiste als
  `<strong>14</strong><span>Schüsse auf Tor</span><strong>9</strong>`. Die frühere Notiz „erst im
  Spielbericht nach dem Abpfiff" war falsch (geprüft 11.12.2026 an sieben laufenden Partien).
- **Es gibt KEINEN Tor-für-Tor-Verlauf mit Minute** im kostenlosen HTML.
  Die Seite zeigt nur „Top 3 Spieler" mit Toren/Assists. Für echte Ticker-Daten
  braucht es SportStatsAPI ab Stufe 3.
- Live-Seite aktualisiert selbst nur alle 60 s (`location.reload()`).
  Wir pollen trotzdem alle 15 s — bringt nur dann etwas, wenn die Quelle
  schneller schreibt. **Ehrlich: der Gewinn ist begrenzt.**

## Bekannte Fehler

**Sekundenschnelle Aktualisierung ist mit kostenlosen Quellen nicht möglich.**
DEL2.org schreibt selbst nur im Minutentakt. Wer wirklich „Tor fällt → Push in
2 Sekunden" will, braucht eine bezahlte Quelle:
- **SportsAPI365 MEGA**: Socket.IO-Push, Preis nicht öffentlich gelistet
- **SportStatsAPI ab Stufe 3**: Live-Scores + Stats

Empfehlung: App jetzt mit 15-s-Polling fertig bauen, Push für Tore und
Spielende anhängen. Wenn das zu langsam ist, Abo nachrüsten — der Scraper ist
so gebaut, dass die Datenquelle austauschbar ist.

## Kalender-Abo (03.12.2026)

- **`server/kalender.ts`** baut die ICS-Datei: Zeitzone Europe/Berlin inklusive
  Sommerzeitregel als `VTIMEZONE`, `REFRESH-INTERVAL:PT6H`, Zeilenfalten nach
  RFC 5545 (in Bytes gezählt, damit Umlaute nicht zerteilt werden).
- **`server/saison.ts`** holt die ganze Saison je Verein: DEL2 364 Partien
  (Ligaspielplan), DEL 52 (Vereinsseite), NHL 88 (Club-API). 6 Stunden
  Zwischenspeicher, bei Fehlern bleibt der letzte Stand.
- **`server/kalender-route.ts`** bedient `/api/kalender/ich` (Einstellungen),
  `/ich/neu` (Token erneuern), `/<token>.ics` (Abo) und `/einzel.ics` (eine
  Partie).
- Datenbank: vier Spalten in `konten` (`kalender_token`,
  `kalender_heimspiele_nur`, `kalender_ergebnis_im_titel`,
  `kalender_erinnerung_minuten`) per `ALTER TABLE IF NOT EXISTS`, plus
  eindeutiger Index auf `kalender_token`.
- **Geprüft:** `scripts/kalender-test.ts` (24 Prüfungen: Winter-/Sommerzeit,
  Falten, Filter, Optionen) und `scripts/pruef-saison.mts` (alle drei Ligen
  vollständig). Live-Feeds von `icalendar` 7.3.2 fehlerfrei gelesen.
- **Wichtig:** die App routet über den Hash. Links in die App brauchen
  `/#/spiel/…` — ohne `#` landet der Klick auf der Startseite.

## Nächste Schritte

- [ ] DEL-Tabelle anbinden — die Quelle liefert aktuell nur DEL2 und NHL
- [ ] Bei Bedarf kostenpflichtige Live-Quelle nachrüsten — der Scraper ist so
      gebaut, dass die Datenquelle austauschbar ist
- [ ] Kanäle je Spieltag ergänzen, soweit öffentlich

## Deploy

| Was | Wert |
|---|---|
| Container | `icehockey` |
| Domain | `eishockey.nas-timgreen.com` |
| Datenbank | `icehockey-db` (Postgres) |
| Build | `vite build` + esbuild für `server.ts` → `server.js` |
| Deploy | `docker cp server.js` + `docker cp dist/.` → `docker restart` |
| Rollback | `/tmp/sich` im Container (alter `server.js` + `dist`) |

## 2.0 „Eiszeit" (11.12.2026)

Oberfläche komplett neu, Datenwege unverändert.

- Schicht `src/styles/tokens.css` + `kit.css`; Akzent Eisblau, Vereinsfarbe als
  zweite Ebene (`--verein*`), Inter selbst gehostet.
- Rahmen: Schiene ab 1024 px, Glas-Leiste unten, fünf Ziele.
- Startseite: Tabellenplatz als Held, nächstes Spiel als Duell, Kennzahlen,
  letzte Spiele, Kader, Meldungen; Lade-/Leer-/Fehlerzustand überall.
- `npm test` prüft die Gestaltungsregeln (Hex-Verbot, alte Klassen, Tokens).
- `GET /api/version` liefert Version und Commit; Deploy über `scripts/deploy.sh`
  mit Rollback-Tag und Healthcheck, Compose unter `/host/compose_files/icehockey`.
- Sicherheitsköpfe (CSP, nosniff, Referrer-Policy) gesetzt.
- Screenshot-Prüfung: `scripts/bildpruefung.mjs` im Playwright-Container.

Offen: native Stufe (Gradle-Projekt, Widgets, Selbst-Update). `twa/` enthält nur
das Manifest, die APK entsteht per bubblewrap im CI.
