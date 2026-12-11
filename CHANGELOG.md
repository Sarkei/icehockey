# Änderungen Icehockey

Alle nennenswerten Änderungen an diesem Projekt. Format nach
[Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach
[SemVer](https://semver.org/lang/de/).

## [Unreleased]

## [2.0.3] — 11.12.2026

### Behoben
- Android-CI: SDK-Lizenzen als Dateien in `~/.bubblewrap/android_sdk/licenses`
  ablegen. `sdkmanager --licenses` braucht ein TTY und scheitert im Runner.

## [2.0.2] — 11.12.2026

### Behoben
- Android-CI: Lizenzen im bubblewrap-eigenen SDK annehmen (`~/.bubblewrap`),
  nicht mit dem System-`sdkmanager` — den gibt es auf dem Runner nicht.

## [2.0.1] — 11.12.2026

### Behoben
- Android-Build im CI: SDK-Lizenzen werden vorab angenommen, Bubblewrap läuft
  ohne Rückfrage durch. 2.0.0 hatte deshalb keine APK am Release.
- Sicherheitsköpfe (CSP, nosniff, Referrer-Policy) ergänzt, Express-Kennung aus.

## [2.0.0] — 11.12.2026

Umbau der Oberfläche nach dem Muster des Fitness Trackers. Daten, Endpunkte,
Konten und Push bleiben unverändert.

### Geändert
- **Neue Gestaltungsschicht** (`src/styles/tokens.css`, `kit.css`): kühler
  Grund, Eisblau als einziger Akzent, Vereinsfarbe als zweite Ebene. Inter
  selbst gehostet, Zahlen mit Tabellenziffern, 4-px-Raster.
- **Neuer Rahmen**: Schiene ab 1024 px, klebende Kopfzeile mobil, schwebende
  Glas-Leiste unten mit fünf Zielen (Start, Tabelle, Spiele, News, Profil).
  Kein Burger-Menü mehr.
- **Startseite neu aufgebaut**: Tabellenplatz als Held, nächstes Spiel als
  Duell, Kennzahlen, letzte Spiele, Kader, Meldungen — mit Lade-, Leer- und
  Fehlerzustand statt leerer Kästen.
- **Tabelle**: Zonen über Form und Farbe unterscheidbar (gefüllt, Rahmen,
  Warnfläche, Rot), Zeilen weiter aufklappbar und tastaturbedienbar.
- **Spiele, Spiel, News, Artikel, Profil**: neue Kopfzeilen, Karten und Listen;
  Ladezustände als Skelett, Fehler mit „Erneut versuchen".
- **Duell, Verein, Spieler, Trainer** folgen der neuen Palette; ihre
  Spezialansichten (Eisfläche, Vergleichsbalken) bleiben erhalten.
- Anmeldung: ruhige Fläche mit Eis-Verlauf, Felder und Knopf im Kit.

### Behoben
- Ein Netzwerkfehler beim Kontoprüfen meldete ab, statt einen Fehler zu zeigen.
  Jetzt löscht nur eine echte 401 das Token.
- `/api/version` ergänzt (Version und Commit aus dem Build), damit ein Deploy
  prüfbar ist.

### Betrieb
- Compose unter `/host/compose_files/icehockey`, `scripts/deploy.sh` mit
  Rollback-Tag und Healthcheck, Image mit festem Tag, `.env` außerhalb von Git.
- Prüfwerkzeug `scripts/bildpruefung.mjs` (Screenshots 390/1440, hell/dunkel,
  `pageerror`-Mitschnitt).


## [0.1.0] — 03.12.2026

### Hinzugefügt
- Stand dokumentiert: was läuft, bekannte Fehler, Erkenntnisse aus dem Scraper,
  Deploy-Weg und Rollback.
