# Eishockey

**Spielplan, Tabelle und Live-Ergebnisse der Starbulls — ohne fremde App.** Lieblingsverein im
Profil, laufende Spiele mit Uhr und Torschützen, Tabellen mit Zonen, News, Kalender-Abo und
Push-Benachrichtigungen direkt aus der eigenen Instanz.

![Startseite am Handy](docs/bilder/start-mobil-hell.png)

## Was es löst

Die offiziellen Apps zeigen Werbung, ein Verein pro App und keine NHL. Diese App vereint DEL2, DEL
und NHL an einer Stelle, kennt den eigenen Verein und meldet, wenn es losgeht — mit Daten von
del-2.org, penny-del.org und nhl.com, auf dem eigenen NAS zwischengespeichert.

| Tabelle | Spiele |
| --- | --- |
| ![Tabelle](docs/bilder/tabelle-desktop-hell.png) | ![Spiele](docs/bilder/spiele-mobil-dunkel.png) |

## Was drin ist

## Was drin ist

- **Startseite:** Lieblingsverein mit Tabellenplatz, nächstem Spiel, letzten
  Ergebnissen und Vereins-News. Laufende Spiele erscheinen rot ganz oben.
- **Tabelle:** mit Umschalter auf **Live-Tabelle** — laufende Spiele werden mit
  dem aktuellen Stand eingerechnet und die Tabelle neu sortiert.
- **Spiele:** laufende, kommende und beendete, filterbar nach Verein.
- **Duell-Seite (neu):** Klick aufs nächste Spiel öffnet den direkten Vergleich —
  Tabellenlage, Tore/Gegentore pro Spiel, Formkurve mit Serie, Siegquote,
  Heim-/Auswärtsbilanz, die letzten fünf Spiele beider Teams, Direktduelle und
  Kaderkennzahlen, jeweils links gegen rechts.
- **Spielerprofil:** Foto, Nummer, Verein, Geburtsdatum/-ort, Größe, Gewicht,
  Fanghand, Saisonkacheln (GAA/SV% bzw. Tore/Assists/Punkte), letzte fünf
  Einsätze mit Einzelwerten, Game Logs, DEL2-Karriere, kompletter Werdegang
  (eliteprospects) und Meldungen zum Spieler.
- **Spiel-Detail:** Ergebnis, Drittel, Top-Spieler, Spielerstatistiken.
- **News:** Liga und Verein getrennt.
- **Einstellungen:** Liga (DEL2/DEL/NHL), Lieblingsverein, Kalender-Abo und
  Push-Benachrichtigungen für das Gerät.
- **Kalender:** Abo-Link (`/api/kalender/<token>.ics`) mit dem Spielplan des
  Lieblingsvereins; die Spiele landen im Kalender, den man auf dem Handy
  auswählt. Zusätzlich „In den Kalender" auf jeder Spielseite für ein einzelnes
  Spiel.

## Kalender

Warum kein direkter Kalender-Zugriff: die App läuft als PWA/TWA und hat aus dem
Browser heraus keine Kalender-Berechtigung. Der Weg, der auf iPhone und Android
gleich funktioniert, ist ein **Abo**:

1. Einstellungen → Kalender → Adresse kopieren (oder „In den Kalender
   übernehmen").
2. iPhone: Einstellungen → Kalender → Accounts → Andere → Kalenderabo.
   Android: Google Kalender → Per URL hinzufügen. Outlook/Thunderbird: „Kalender
   abonnieren".
3. Zielkalender wählen — fertig. Neue Spieltage kommen von selbst dazu
   (`X-PUBLISHED-TTL:PT6H`).

Der Link ist das Geheimnis: 24 Byte Zufall pro Konto, in den Einstellungen
jederzeit erneuerbar (der alte Link wird dann ungültig). Er zeigt nur den
Spielplan, keine Kontodaten. Optionen pro Konto: nur Heimspiele, Ergebnis im
Termin-Titel, Erinnerung (keine / 30 Min. / 1 / 2 Std. / am Vortag).

**Spielpläne je Liga** (`server/saison.ts`): DEL2 nimmt den Ligaspielplan (364
Partien, alle Vereine), DEL die Vereinsseite auf penny-del.org (52), NHL den
Saisonplan der Club-API (88). Alle Zeiten werden von Europe/Berlin nach UTC
umgerechnet — die Sommerzeitgrenze liegt mitten in der Saison.

**Einzelspiel:** `GET /api/kalender/einzel.ics?id=…&heim=…&gast=…&datum=…` liefert
eine Datei zum Herunterladen. Beim Öffnen fragt das Handy nach dem Zielkalender;
anders als beim Abo landet der Termin wirklich dort.

**Die App routet über den Hash** (`HashRouter`). Links in die App brauchen
deshalb `/#/spiel/…`, sonst landet man auf der Startseite.

## Datenquelle

`del-2.org`, kostenlos, kein Abo. Der Server liest das HTML:

- **Tabelle:** alle 10 Minuten
- **Spiele:** alle 5 Minuten; **alle 15 Sekunden**, solange ein Spiel läuft
- **News:** alle 10 Minuten

**Wichtig:** ein normaler User-Agent ist Pflicht, sonst HTTP 403. Ohne ihn
liefert die Seite nichts.

## Grenzen der kostenlosen Quelle

- **Kein Tor-für-Tor-Verlauf mit Spielminute.** Die Seite zeigt nur Top-Spieler
  mit Toren und Assists. Für einen echten Ticker braucht es eine bezahlte
  Schnittstelle (SportStatsAPI ab Stufe 3, SportsAPI365 MEGA mit Socket.IO).
- **Die Quelle selbst aktualisiert nur im Minutentakt.** 15-Sekunden-Polling
  bringt deshalb begrenzt etwas — es ist die Obergrenze des Möglichen.
- **DEL und NHL sind noch nicht angebunden.** Die Liga-Auswahl ist vorhanden,
  zeigt aber weiter DEL2-Daten, bis eine Quelle ergänzt ist.
- Manche Vereine haben keine eigenen News. Dann erscheinen Liga-Meldungen, die
  den Vereinsnamen enthalten.

## Starten

```bash
npm install
npm run build && npm run build:server
node server.js
```

Container: `node:20-alpine`, Code liegt unter `/app`, Port 3000, Netz
`cloudflare-tunnel-net`. IP: `172.19.0.25:3000`.

## Benachrichtigungen

Web Push: das Gerät meldet sich in den Einstellungen an (Service Worker,
VAPID). Kategorien, Ruhezeit und Verlauf liegen unter „Benachrichtigungen".
Kein Fremdkonto, kein Drittanbieter. Auf dem iPhone nur, wenn die App über
„Zum Home-Bildschirm" installiert ist (ab iOS 16.4).
