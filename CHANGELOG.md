# Änderungen Icehockey

Alle nennenswerten Änderungen an diesem Projekt. Format nach
[Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach
[SemVer](https://semver.org/lang/de/).

## [2.18.0] — 21.12.2026

### Geändert
- **Helles Design ist der verbindliche Startzustand.** Ohne gespeicherte Wahl startet die App hell statt dunkel, passend zu allen anderen Apps. Ein Inline-Script in der index.html setzt das Design vor dem ersten Bild (kein Aufblitzen), die theme-color-Metas folgen dem Design.

## [2.17.0] — 14.12.2026

### Geändert
- **Das Tabellen-Widget zeigt jetzt die ganze Liga, egal wie groß es liegt.** Bisher rechnete das
  Widget aus der gemeldeten Höhe, wie viele Vereine hineinpassen — bei 230 dp waren das zehn von
  vierzehn, der Rest war nicht erreichbar. Jetzt hängen die Zeilen in einer scrollbaren Liste
  (ListView mit eigenem `RemoteViewsService`), jede Zeile ist 24 dp hoch, und alle Vereine sind da
  — auch die 32 der NHL. Tim: „ich will immer die volle tabelle oder das widget scrollbar machen
  damit man alle irgendwie ansehen kann". Der Hinweis „Top 10 von 14" in der Kopfzeile fällt weg,
  weil es nichts mehr zu kürzen gibt.
- Tippen auf eine Zeile öffnet die App (bisher reagierte nur der Widget-Kopf).

## [2.16.1] — 14.12.2026

### Behoben
- **Die Bremse vor „Passwort vergessen“ traf die ganze App statt den Absender.** Gezählt wurde
  `req.ip` — hinter dem Cloudflare-Tunnel ist das für jeden Aufruf dieselbe Tunnel-Adresse, also
  waren es zehn Anfragen je 15 Minuten für alle Nutzer zusammen. Jetzt gilt `CF-Connecting-IP`
  (Rückfall: erste Adresse aus `X-Forwarded-For`, dann `req.ip`), und die Merkliste räumt
  abgelaufene Adressen auf.

## [2.16.0] — 14.12.2026

### Neu
- **Passwort vergessen.** Auf der Anmeldeseite führt „Passwort vergessen?“ zu einem Feld für die
  E-Mail; die App schickt einen Link, der eine Stunde gilt und genau einmal funktioniert. Die neue
  Seite `/passwort-zuruecksetzen` prüft den Link beim Öffnen, nimmt das neue Passwort zweimal
  entgegen und führt danach zurück zur Anmeldung.
- Versand läuft über den zentralen Mailer aller Apps (`POST http://mailer:8080/send`, Netz
  `mail-net`), Absender `eishockey@nas-timgreen.com`. Die App kennt kein SMTP und keinen
  Mail-Schlüssel; sie weist sich mit ihrem eigenen Token aus. Eingehende Post an die Adresse ist
  nicht möglich — die Domain hat bewusst keinen MX.
- In der Datenbank steht nur der SHA-256-Hash des Tokens (`passwort_resets`), das Klartext-Token
  geht ausschließlich in der Mail raus. Jeder gesetzte Reset entwertet alle offenen Links des
  Kontos.
- Anfragen sind gedrosselt (eine Mail je Konto und Minute, zehn Anfragen je Absender in 15
  Minuten); die Antwort ist immer dieselbe, damit sich keine Konten erraten lassen.

### Geändert
- Der Link wird aus `APP_URL` gebaut (`https://eishockey.nas-timgreen.com/#/passwort-zuruecksetzen?token=…`), nicht aus der Anfrage — sonst stand bei internen Aufrufen `https://icehockey:3000` im Text. Die App läuft mit HashRouter, daher das `#/` im Pfad.
- `basisUrl()` liegt jetzt in `server/adresse.ts` und wird von Kalender und Passwort-Reset geteilt.

## [2.15.0] — 13.12.2026

### Neu
- **Tabellen-Widget zeigt den Spieltag wie die App.** Am Spieltag trägt jede Zeile den Pfeil ▲/▼
  für auf- oder abgestiegene Plätze, hinter dem Namen das Ergebnis der heutigen Partie mit
  S/N/U, rechts die Punkte des Tages („+3“, „0“) und ganz hinten die Tore-Differenz „±“ — gefüllt
  bei jedem Verein, auch bei spielfreien. Nach Mitternacht verschwinden die Spalten wieder, dann
  ist es die normale Tabelle.
- Server liefert dafür je Zeile `diff`, `plaetze`, `ergebnis`, `zeichen` und `beendet` in
  `/api/widget/status` — dieselben Werte, die `lagetabelle.ts` schon für die App rechnet.

### Behoben
- **Letzte Tabellenzeile war abgeschnitten.** Die Zeilen hatten feste 27 dp; bei 14 Vereinen waren
  das 378 dp plus Kopf und damit mehr, als ein 4×5-Widget hergibt. Jetzt teilen sich die Zeilen
  per Gewicht die Höhe unter dem Kopf, und das Widget rechnet aus der gemeldeten Größe
  (`OPTION_APPWIDGET_MIN_HEIGHT`), wie viele Vereine sinnvoll sind: 14 passen ab etwa 300 dp
  Höhe, darunter nennt der Kopf „8/14“ statt eine Zeile anzuschneiden. Bei sehr engen Zeilen
  gehen die Schriften eine Stufe zurück.
- Das Widget zeichnet beim Ziehen am Rand neu (`onAppWidgetOptionsChanged`) — vorher blieb die
  Zeilenzahl beim Stand von vorher.

## [2.14.1] — 13.12.2026

### Geändert
- Spielerstats liefern den Spieler-Slug ohne Pfad (`charlie-jahnke_2990` statt `/spieler/…`), wie
  ihn die Aufstellung schon führt. Der Link im Namen baut den Pfad selbst und kodiert ihn.

## [2.14.0] — 13.12.2026

### Neu
- **Spielerstats auf der Spielseite.** Jede Partie zeigt jetzt je Mannschaft die Zahlen aus dem
  Boxscore: Nummer, Name (verlinkt aufs Spielerprofil), Position, Tore, Assists, Punkte, +/−,
  Bullys (gewonnen/verloren), Schüsse, Eiszeit, Wechsel und Strafminuten. Für Torhüter eine eigene
  Tabelle mit Eiszeit, Schüssen gegen, gehaltenen Schüssen, Gegentoren und Fangquote. Umschalten
  zwischen Heim und Gast über zwei Chips, die Tabelle scrollt waagerecht.
- Damit sind die Daten sichtbar, die der Server bei jedem Aufruf der Spielseite ohnehin schon von
  `/spiel/<slug>/boxscore` geholt und bisher verworfen hat (der alte `parseBoxscore` schrieb nur
  „T x · A y · P z“ in ein Behelfsfeld, das die Oberfläche nie las).

### Geändert
- `parseBoxscore` → `parseSpielerstats`: Spalten werden über die Kopfzeile zugeordnet statt über
  feste Nummern. Die Quelle schreibt HTML in die `title`-Attribute ihrer Kopfzellen; die fliegen
  vor dem Auswerten raus, sonst bricht jeder Tag-Treffer mitten im Attribut ab.
- Feldspieler werden nach Punkten, dann Toren sortiert. Fehlende Angaben stehen als „–“, nicht
  als 0 — bei laufenden Partien liefert die Quelle keine Eiszeit (00:00).

### Geprüft
- `npm run test:stats` (21 Fälle, ohne Netz), `npm test`, `tsc --noEmit` und Build grün.
- Gegen die echte Seite 8637: 19 + 18 Feldspieler, je zwei Torhüter, Werte plausibel
  (Keussen +5, Kuhn 92,59 %).

## [2.13.5] — 13.12.2026

### Geändert
- **Live-Ansicht der Spiele zeigt den ganzen Spieltag.** Statt nur der laufenden Partien steht dort
  eine Tageskarte mit allen Spielen von heute — beendete mit Ergebnis, laufende mit Stand und
  „live", kommende mit Anpfiffzeit. Läuft heute nichts, bleibt es beim nächsten Anpfiff mit
  Countdown.
- **Tabelle bleibt den ganzen Spieltag stehen.** Das Spieltag-Fenster endete bisher mit dem letzten
  Abpfiff; danach sprang die Tabelle auf den Stand von vor dem Tag zurück. Jetzt bleibt sie bis
  Mitternacht offen. Zusätzlich zieht der Server die Basistabelle an Spieltagen alle zwei Minuten
  nach (vorher zehn).
- **Ergebnis und Punkte in der Tabellenzeile.** Jeder Verein trägt an seinem Spieltag unter dem
  Namen sein Ergebnis („5:1 S") und in der Spalte `+` die Punkte, die die Partie gebracht hat —
  auch nach dem Abpfiff. Vorher war die Spalte nach dem Spiel leer, weil die Differenz zur
  Basistabelle dann 0 ist (`punkteHeute` neu in der Antwort).
- **Pfeile für die Platzänderung.** Vor der Rangzahl steht am Spieltag ▲ oder ▼ gegenüber dem
  Stand vor dem Spieltag. Der Ausgangspunkt wird aus der Basistabelle rekonstruiert (heutige
  beendete Partien abgezogen, sofern die Quelle sie schon zählt); hinkt sie hinterher, zeigt der
  Verein keinen Pfeil statt eines falschen.
- **Block „Spieltag" unter der Live-Tabelle** mit allen Partien des Tages, eigener Verein
  hinterlegt — dieselben Zeilen wie im Spielplan.

### Behoben
- **Tabellen-Widget: keine Fußzeile mehr.** Die Zeile „Stand 21:45:37" kostete 17 dp und hat die
  letzte Tabellenzeile abgeschnitten. Der Hinweis auf eine gekürzte Tabelle steht jetzt in der
  Kopfzeile („2 live · 16/32").
- **Startseite: Hinweis „Stand alle 15 Sekunden" entfernt.**

### Neu
- **Überzahl live.** `server/livestand.ts` liest die Strafen aus dem Spielverlauf der Spielseite und
  rechnet, wer gerade in Überzahl spielt und wie lange noch. Die Startseite und die Spielseite
  zeigen „Überzahl ECN · 01:33", das Live-Widget ein `PP`-Abzeichen mit Vereinskuerzel. 2- und
  5-Minuten-Strafen zählen, Disziplinar- und Spieldauerstrafen nicht; in der Drittelpause
  verschwindet die Anzeige.

## [2.13.4] — 13.12.2026

### Geändert
- **Drittel-Uhr läuft rückwärts.** Spielseite und Startseite zeigen jetzt die Restzeit im
  Drittel (20:00 → 00:00) statt der verstrichenen Spielzeit — wie das Widget und die Anzeigetafel.
  Grundlage ist dieselbe Live-Rechnung, am Drittelende steht 00:00; in der Pause bleibt es bei
  „Drittelpause", ohne Live-Stand beim Text der Quelle.

## [2.13.3] — 13.12.2026

### Geändert
- **Drittel-Uhr auf der Spielseite läuft sekündlich.** Der Kopf zeigte den Status der Quelle
  („2. Drittel (32:12)") und fror damit die Sekunde des Abrufs ein — 20 Sekunden Stillstand
  zwischen zwei Abrufen. Die Seite liest jetzt denselben Live-Stand wie die Startseite
  (`/api/<liga>/live/<id>`) und lässt die Uhr selbst weiterzählen, am Drittelende gedeckelt.
  In der Drittelpause steht sie still („2. Drittel · Drittelpause"), ohne Live-Stand bleibt es
  beim Text der Quelle.

## [2.13.2] — 13.12.2026

### Behoben
- **Spielseite zeigte bei laufender Partie „– : –".** del-2.org schreibt in den Spielkopf
  „2. Drittel (30:57)" statt „Live"; der Parser verlangte eines von beidem und ließ den Stand
  leer. Stand, Status und Vereine kommen jetzt aus `section.game-hero`, die Textsuche bleibt als
  Rückfallebene. Neues Feld `status`, nur bei laufender Partie unter dem Stand angezeigt.

## [2.13.1] — 13.12.2026

### Behoben
- **Tabellen-Widget: Spalten verrutschten bei Vereinen ohne Live-Spiel.** Die Zuwachs-Zelle
  (`+`) wurde je Zeile auf `GONE` gesetzt, wenn dort keine Partie lief — damit fehlten ihr 32 dp
  und Spiele und Punkte rutschten nach rechts. Am Spieltag steht die Zelle jetzt in jeder Zeile;
  gefüllt wird sie nur für Vereine, die an diesem Tag spielen (`spieltHeute` neu im Status),
  sonst bleibt sie leer. Geprüft im Emulator mit gemischtem Spieltag: live, Anpfiff in einer
  Stunde, Partie später am Tag und spielfrei in einer Tabelle.
- **Kopfzeile fluchtet mit den Zeilen:** `#` ist 26 dp breit wie Rangspalte plus Abstand, davor
  24 dp — die Vereinsnamen standen zwei Punkte links vom Kopf.
- **APK-Bau lokal:** `buildToolsVersion "36.0.0"` festgeschrieben; AGP 8.9 zog sonst 35.0.0,
  das weder im CI noch im lokalen Image liegt.

## [2.13.0] — 13.12.2026

### Neu
- **Demo-Zugang für die Portfolio-Vorschau.** `GET /api/konto/demo` meldet das Beispielkonto
  (`demo@example.com`, Max Muster, Starbulls Rosenheim) an und legt es beim ersten Aufruf an.
  Der Endpunkt antwortet nur auf `demo-*`-Domains, mit `?demo=1` oder wenn `DEMO_LOGIN=1` gesetzt
  ist — die normale Anmeldung bleibt unverändert. Das Frontend nutzt ihn auf `demo-*`-Domains und
  bei `?demo=1` und räumt den Parameter danach aus der Adresse.

## [2.12.2] — 11.12.2026

### Behoben
- **„1 live" im Widget, auch ohne laufende Partie.** Der Status leitete `ligaLive` aus der Zahl der
  Tabelleneinträge ab (`felder.size > 0`) — die ist immer 14. Jetzt zählt die Rechnung
  (`lageTabelle.ligaLive`), und der Widget-Kopf bleibt leer, wenn niemand spielt. Beim Prüfen des
  echten Status-Endpunkts aufgefallen, nicht geraten.

## [2.12.1] — 11.12.2026

### Behoben
- **Nach dem letzten Abpfiff blieb die Live-Ansicht stehen**, wenn vorher der Live-Reiter gewählt
  war: der Umschalter verschwindet mit dem Fenster, die Wahl blieb aber gesetzt. Jetzt gilt
  außerhalb des Spieltag-Fensters immer die normale Tabelle (`live = fenster ? liveWahl ?? true : false`).

## [2.12.0] — 11.12.2026

### Behoben
- **Jedes Team hatte ein LIVE.** `tabelleMitLage` legt einen Eintrag für *jeden* Verein an; das
  Widget prüfte nur, ob ein Eintrag da ist, und zeichnete deshalb auch ohne Spiel eine rote Marke.
  Jetzt entscheidet `LiveFeld.marke` (`live`, `bald`, `keine`) — und die Marke hängt an der eigenen
  Partie des Vereins, nicht am Liga-Fenster.
- **Doppelter LIVE-Begriff:** Die Marke beginnt eine Stunde vor dem eigenen Anpfiff (dort steht die
  Anpfiffzeit, weiche Fläche im Akzentton) und endet mit dem eigenen Abpfiff.

### Geändert
- **Tabellen-Widget:** Marke und Zuwachsspalte nur noch in Zeilen von Vereinen, die an diesem
  Spieltag spielen. Spielfreie Zeilen bleiben leer — statt einer roten Null.
- **Tabelle in der App:** Der Umschalter erscheint nur am Spieltag (ab einer Stunde vor dem ersten
  Anpfiff bis zum letzten Abpfiff). Live steht links und ist vorgewählt, die Tabelle von vor dem
  Spiel rechts. An spielfreien Tagen gibt es nur die normale Tabelle, ohne Umschalter.
- **Nächstes-Spiel-Widget:** Countdown von 28 sp auf 14,5 sp verkleinert, dafür die Paarung als zwei
  Zeilen mit Vereinswappen und vollen Namen; Termin und Heimrecht stehen klein oben rechts. Der
  Status liefert dafür `heimName`, `gastName`, `heimLogo`, `gastLogo` zur nächsten Partie.

## [2.11.0] — 11.12.2026

### Neu
- **Saisonzonen im Tabellen-Widget.** Der Rang trägt jetzt dieselbe Markierung wie in der
  App-Tabelle: Plätze 1–4 gefüllt (Playoffs mit Heimrecht), 5–6 mit Ring (Playoffs), 7–10
  bernstein (Pre-Playoffs), 11–14 rot hinterlegt (Playdowns). Die Zone sitzt auf dem Rang, damit
  die Zeile keine Spalte verliert; hell und dunkel mit den Tönen der App.

### Geändert
- **Eine Zonenregel für App und Widget.** Die Einteilung stand bisher nur im Frontend
  (`TabellePage.tsx`); das Widget hätte sie zweitens nachbauen müssen. Jetzt rechnet
  `server/lagetabelle.ts` (`zoneFuer`) sie einmal, beide Oberflächen lesen `zone` aus der Antwort.
  DEL und NHL behalten ihre Formate und bekommen keine Markierung.

### Geprüft
- `npm test` grün (46 native Prüfungen, davon neun neue: vier Zeichnungen, Farben in beiden
  Themen, Zone im Widget und in den Daten; elf neue im Lage-Test für die Zonengrenzen),
  `tsc --noEmit` still, Widget im Emulator gerendert (hell und dunkel).

## [2.10.0] — 11.12.2026

### Behoben
- **Die Widgets aktualisierten sich oft nur beim Öffnen der App.** Gemessen am 11.12. während
  laufender Partien: Tims Telefon fragte alle **45 bis 136 Sekunden** nach, obwohl der Code 15 s
  plante (belegt über `widget_geraete.zuletzt`). Ursache ist Androids Drosselung, nicht der Code:
  exakte Wecker werden im Doze-Schlaf auf etwa einen pro neun Minuten gestreckt und im
  App-Standby zusätzlich verschoben.
- **Die Weckerkette konnte abreißen.** Starb der Prozess mitten im Abruf (Empfänger bekommen nur
  wenige Sekunden), wurde der nächste Takt nie gestellt. Sagte der zuletzt bekannte Stand „nichts
  zu tun", endete die Kette ganz — ein einziger fehlgeschlagener Abruf konnte sie für Stunden
  stilllegen. Jetzt wird der nächste Takt **vor** dem Netzaufruf gestellt, und solange ein Widget
  liegt, gibt es immer einen Rückfall: 15 Minuten Herzschlag, bei altem Stand jede Minute.

### Neu
- **Live-Dienst** (`widget/LiveDienst`, Vordergrunddienst vom Typ `specialUse`): hält den
  15-Sekunden-Takt, solange eine Partie läuft oder eine Stunde davor, und ist von Doze und
  App-Standby ausgenommen. Er benutzt **dieselbe Dauerbenachrichtigung** wie bisher — es kommt
  keine zweite in die Leiste. Ist nichts mehr zu zeigen, beendet er sich und gibt an die
  Weckerkette zurück.
- **Ein Rechenweg für alle:** `widget/LiveTakt` — Wecker, Dienst und Verteiler holen den Stand und
  zeichnen mit demselben Code.

### Geprüft
- Im Emulator gegen eine laufende Partie: Dienst läuft als Vordergrunddienst (`specialUse`, Kennung
  4212, Livemeldung „3:1 · SBR – DEG · 2. Drittel"), Abrufe im Takt **15,01–15,04 s** über sechs
  Messungen.
- Mit **erzwungenem Doze** (`dumpsys deviceidle force-idle`, Bildschirm aus) blieb der Takt bei
  15 s — genau dort brach die alte Weckerkette ein.
- Bei „kein Spiel" beendet sich der Dienst selbst, die Weckerkette übernimmt.

## [2.9.3] — 11.12.2026

### Behoben
- **Die Tabelle in der App lud nicht nach.** Der 15-Sekunden-Takt hing am Live-Reiter, und der
  wurde nur beim Öffnen der Seite einmal bestimmt: Wer die Tabelle vor dem Anpfiff aufrief, behielt
  den Stand von vor dem Spiel, und der Fuß zeigte den Zeitstempel der Basistabelle (zehn Minuten
  alt). Jetzt holt die Seite einen Datenstrom — die live gerechnete Tabelle — im Spieltag-Fenster
  alle 15 s, sonst alle 60 s, pausiert im Hintergrund und lädt beim Zurückkehren sofort. Sie
  schaltet selbst auf Live, sobald irgendwo gespielt wird, und nach dem letzten Abpfiff zurück.
- **Der Stand im Fuß zählt jetzt Sekunden** („Stand 21:58:12 · live gerechnet") und kommt vom
  Server-Zeitpunkt der Rechnung, nicht mehr vom Zeitstempel der Basistabelle.

### Neu
- **Live-Marken in der Tabelle der App**, wie im Widget: „LIVE 2:1" unter dem Vereinsnamen, grün
  bei Führung, rot bei Rückstand, neutral bei Gleichstand; rechts die Spalte **+** mit dem Zuwachs
  durch die laufende Partie (grün, wenn es zählt; rot, wenn der Verein hinten liegt). Beide
  erscheinen ab einer Stunde vor dem ersten Anpfiff und verschwinden nach dem letzten Abpfiff.
- **Eine Rechnung für App und Widget:** `server/lagetabelle.ts` liefert Rang, Punkte, Marke,
  Zuwachs und Zeitfenster an beide Oberflächen. Zwei getrennte Wege hatten schon einmal
  abweichende Zahlen erzeugt.
- Prüfungen: `npm run test:lage` (16 Fälle, ohne Netz) und ein Eintrag im nativen Selbsttest, der
  die gemeinsame Quelle festhält.

## [2.9.2] — 11.12.2026

### Behoben
- **Tabellen-Punkte blieben im Widget stehen.** Zwei Ursachen, beide beseitigt: Der Verteiler
  zeichnete alle Widgets in einer Schleife — warf das Spiel-Widget eine Ausnahme (fehlendes Wappen,
  leerer Text), brach sie ab und das große Tabellen-Widget behielt seinen alten Stand. Jetzt wird
  jedes Widget einzeln gezeichnet und einzeln abgesichert; ein Fehler landet als `Log.w` im
  Logcat, statt still zu bleiben. Zweitens lief der Live-Takt mit 45 Sekunden: eine Minute
  Rückstand zum Spielstand, den die Live-Ansicht längst zeigte. Beide Widgets folgen jetzt dem
  15-Sekunden-Takt der App.
- **Im Fuß des Tabellen-Widgets steht am Spieltag die Sekunde** („Stand 21:33:05"). Damit ist ohne
  Rätselraten zu sehen, dass der Stand wirklich nachgeführt wird.
- **Die Tabelle in der App schaltet sich am Spieltag selbst auf Live** und fragt dann alle 15
  Sekunden nach. Vorher blieb sie auf dem Stand von vor dem Anpfiff, solange niemand den
  Live-Reiter antippte.

### Geprüft
- Server gegen sieben echte laufende Partien: `lage`, `zuwachs`, `ligaFenster` stimmen.
- Widget im Emulator mit echtem Kopplungscode: Live-Marken grün/rot/neutral, `+3`/`0`, Punkte
  bewegen sich mit dem Stand, Fuß zählt mit (21:31 → 21:33 ohne Zutun).

## [2.9.1] — 11.12.2026

### Behoben
- **Die Markierung der eigenen Zeile im Tabellen-Widget ging nicht bis zum Rand.** Der seitliche
  Rand des Widgets (14/12 dp) lag auf der Wurzel, die Zeilen saßen darin — die eingefärbte Fläche
  endete deshalb vor dem Rand und wirkte an erster und letzter Spalte abgeschnitten. Jetzt trägt
  die Zeile ihren Rand selbst (`widget_zeile_tabelle.xml`), die Wurzel keinen seitlichen mehr;
  Kopf, Spaltenzeile, Trennlinie und Fuß behalten ihren Abstand einzeln. Die Markierung läuft von
  Kante zu Kante.
- Der Selbsttest der nativen Stufe hält das fest: seitlicher Rand auf der Zeile, keiner auf der
  Wurzel — sonst schlägt `npm test` fehl.

## [2.9.0] — 11.12.2026

### Behoben
- **Die Spieluhr im Live-Widget fehlte ab dem zweiten Drittel.** del-2.org zählt die
  **Gesamtspielzeit** durch („2. Drittel (26:43)" = 6:43 im zweiten Drittel). Der Parser gab den
  Wert roh weiter, das Widget rechnete `1200 − 1603` und blendete die Uhr wegen negativer Restzeit
  aus. `server/drittel.ts` rechnet jetzt auf das laufende Drittel um (auch `3. Drittel (45:12)` →
  5:12, Nachspielzeit eines Drittels bleibt lesbar, Verlängerung ab 60:00).
- **Torschüsse fehlten im Widget — die Quelle liefert sie doch.** „Schüsse auf Tor" steht live in
  der Seitenleiste derselben Spielseite (`<strong>14</strong><span>Schüsse auf Tor</span>…`). Die
  frühere Annahme „erst nach dem Abpfiff" war falsch; `livestand.ts` liest die Werte jetzt mit.
  Gilt damit auch in der App (Spielkarte) und im Spiel-Widget.

### Neu
- **Tabellen-Widget: Live-Marke in grün/rot/neutral.** Führt der Verein in seiner laufenden
  Partie, ist die Marke grün, liegt er hinten rot, bei Gleichstand neutral. Die Lage kommt vom
  Server (`lage` je Zeile), damit App und Widget nie auseinanderlaufen.
- **Neue Spalte „+" (Zuwachs).** Ganz rechts steht, wie viele Punkte die laufende Partie gerade
  bringt: „+3" grün bei Führung, „0" rot bei Rückstand, sonst leise. Wert ist `livePunkte − punkte`
  aus derselben Rechnung wie die Tabelle.
- **Live-Spalten nur am Spieltag.** Ab einer Stunde vor dem ersten Anpfiff trägt die Tabelle
  Marken und Zuwachs-Spalte, nach dem letzten Abpfiff ist sie wieder die normale Tabelle
  (`ligaFenster`). Ein Weckruf öffnet das Fenster pünktlich statt erst beim nächsten Herzschlag.
- Widget-Vorschau zeigt alle drei Lagen samt Zuwachs-Spalte; die Debug-Probe hat dafür
  `tabelle` (live) und `tabelle-ruhig` (ohne Live-Spalten).

### Prüfungen
- `scripts/widget-status-test.ts`: Lage je Verein gegen echte laufende Partien, +3 für Führende,
  Fenster (90 min vorher zu, 40 min vorher offen, nach Abpfiff zu).
- `npm run test:drittel` um Gesamtspielzeit-Fälle erweitert (12 Fälle), `npm test` grün.

## [2.8.0] — 11.12.2026

### Behoben
- **Laufende Partie stand doppelt auf der Startseite.** Unter „Läuft gerade" und unter „Nächstes
  Spiel" war dieselbe Begegnung zu sehen: ein laufendes Spiel ist nicht beendet, deshalb fiel es
  durch den Filter für das nächste Spiel. Jetzt gibt es genau einen Block, und `!s.live` hält die
  Partie aus der Auswahl des nächsten Spiels heraus. Im Widget (`/api/widget/status`) stand
  dieselbe Verwechslung — auch dort liefert `naechstes` erst wieder die folgende Begegnung.
- **In der Drittelpause fehlte Drittel und Uhr.** del-2.org schreibt dann „1. Drittel beendet";
  der Parser kannte nur „1. Drittel (07:57)" und lieferte `null` (App zeigte „Läuft" ohne alles).
  Neu `server/drittel.ts` versteht beide Formen, dazu Verlängerung und Nachspielzeit; die App
  schreibt „1. Drittel · Drittelpause".

### Neu
- **Ein Block für die eigene Partie, der mitwächst.** Mehr als 60 Minuten vorher wie bisher
  (Wappen, VS, Countdown). Ab 60 Minuten vor dem Anpfiff wird daraus der Vorbericht mit
  **Starting Six und Reihen beider Teams** (aus der Aufstellungsseite, nachgeladen alle fünf
  Minuten bis sie da ist) sowie Halle, Gegnerplatz und Anpfiffzeit. Mit dem ersten Bully
  dieselbe Karte als Live-Ansicht: Stand, Drittel, sekundengenaue Uhr, Torschüsse (wenn die
  Quelle sie liefert) und die Drittelergebnisse.
- Eigener Endpunkt `GET /api/<liga>/live/<id>` für Drittel, Uhr und Schüsse; die Startseite
  fragt ihn während der Partie alle 15 Sekunden ab, die Uhr läuft dazwischen lokal weiter.
- Prüfskripte: `npm run test:zustand` (Zustandswechsel und Uhr, 18 Fälle) und
  `npm run test:drittel` (Spielstandstext, 9 Fälle) — beide Teil von `npm test`.

## [2.7.2] — 11.12.2026

### Geändert
- **Widget-Auswahl zeigt 4 × 1 statt 3 × 1.** `minWidth` stand bei 250 dp, der Launcher rechnete
  daraus drei Zellen. Jetzt 300 dp bei 250 dp Mindestbreite zum Ziehen — Tims Formatvorgabe
  („Widgets immer 4 × 1") gilt damit auch für Spiel- und Tabellen-Widget.

## [2.7.1] — 11.12.2026

### Behoben
- **Android-Build war rot.** Beim Umbau von `SpielWidget` blieb ein Restblock der alten
  Live-Verzweigung stehen (zwei Zeilen `setViewVisibility` plus schließende Klammern) — Java
  ließ sich nicht übersetzen, das Release v2.7.0 hatte deshalb keine APK. Entfernt, `assembleRelease
  --no-daemon` läuft lokal grün durch.

### Geändert
- Der APK-Bau passiert ab jetzt **vor** dem Tag: `assembleRelease` lokal mit `android-build:36`,
  erst danach Version und Tag. Der CI-Lauf hat den Fehler gefunden, aber eine Stunde zu spät.

## [2.7.0] — 11.12.2026

### Neu
- **Live-Ansicht im Spiel-Widget.** Läuft die Partie, wechselt das Widget auf ein eigenes Layout:
  links das Wappen des Heimteams, rechts das des Auswärtsteams, daneben innen die Vereinsnamen,
  in der Mitte der Stand, darunter je Team die Torschüsse und unten Drittel plus ablaufende Zeit.
  Tims Vorgabe vom 11.12.2026 („links Heim, rechts Auswärts, ganz außen die Logos").
- **Die Uhr zählt sekundengenau herunter.** Sie läuft als Chronometer im Launcher weiter und wird
  bei jedem Abruf (45 s während der Partie) nachgestellt; der Server schickt dafür Drittel,
  verstrichene Sekunden und den Zeitpunkt des Abrufs (`server/livestand.ts`).
- Wappen kommen aus dem 100-px-Satz (`wappenUrl`) statt aus den 50-px-Logos des Spielplans und
  liegen nach dem ersten Abruf im Cache der App — RemoteViews kann keine URL laden
  (`WidgetBilder.java`).
- NHL: Torschüsse je Team aus der offiziellen Schnittstelle (Summe der `sog`), Dauer 20 min,
  in Verlängerung 5 min.

### Geändert
- `live.drittel` im Widget-Status ist jetzt das laufende Drittel von der Spielseite; vorher war es
  die Anzahl vorhandener Drittel-Ergebnisse.
- Selbsttest `scripts/live-stand-test.ts` prüft den Live-Parser gegen die echte Spielplan-Seite
  (Drittel plausibel, Uhr im Bereich, Abrufzeit frisch).

### Grenze der Quelle
- **del-2.org veröffentlicht Torschüsse erst im Spielbericht nach dem Abpfiff.** Während der
  Partie zeigt das Widget deshalb keine Schusszahlen — lieber nichts als geraten. Sobald die
  Quelle sie live liefert, füllt derselbe Pfad sie ohne weitere Änderung.


## [2.5.2] — 11.12.2026

### Behoben
- **Die installierte App zeigte das Fitness-Symbol.** Im Android-Projekt lag
  der komplette Symbolsatz des Fitness-Trackers: Hantel im Glut-Verlauf als
  Launcher- und Adaptive Icon, Fitness-Splash, Fitness-Benachrichtigungssymbol,
  sogar das Fitness-Manifest als `raw/web_app_manifest.json` im APK. Nur die
  Web-Symbole waren eigene.

### Geändert
- **Eigenes Symbol in Eiszeit-Optik**: Eisblau-Verlauf als Grund, Schläger mit
  Puck in Tinte — dieselbe Form wie die Marke im Kopf der App. Erzeugt für
  Launcher, Adaptive Icon (mit einfarbiger Fassung für Themen-Symbole), Splash,
  Benachrichtigung, Web-Favicon, PWA-Manifest, Windows-Symbol und Push-Badge.
- **Eine Quelle statt vieler Dateien**: `scripts/icons-bauen.py` zeichnet alle
  Größen aus einer Geometrie und schreibt sie an ihren Platz;
  `scripts/make-icon.py` (nur Web) ist darin aufgegangen. Der Adaptive-Hintergrund
  ist jetzt eine PNG-Ebene aus demselben Verlauf statt eines separaten
  XML-Verlaufs, damit Grund und Launcher-Symbol nachweislich gleich aussehen.
- Favicons und Manifest-Icons tragen neue Dateinamen (Inhalts-Hash), damit
  Chrome nicht monatelang das alte Bild aus dem Cache zeigt.

## [2.5.1] — 11.12.2026

### Behoben
- **Push war komplett tot**: die VAPID-Schlüssel lagen nur im Container
  (`/app/push-keys.env`) und waren beim nächsten `docker compose up -d` weg.
  `/api/push/key` antwortete mit 503, die App zeigte „Kein Schlüssel vom
  Server", und bestehende Geräte wurden vom Push-Dienst mit
  `403 VAPID credentials do not correspond` abgewiesen. Die Schlüssel stehen
  jetzt dauerhaft in der Compose-`.env` (env_file) und überleben jeden Neubau.
- **Tote Abos räumen sich ab**: ein 403 mit VAPID-Hinweis löscht das Abo in
  `push_abos`, statt es für immer mit `letzter_fehler` zu behalten.
- **Gerät heilt sich selbst**: die Einstellungskarte vergleicht beim Öffnen den
  Schlüssel des eigenen Abos mit dem des Servers und meldet das Gerät bei
  Abweichung einmal neu an — ohne Zutun, ohne Fehlermeldung.
- **Ehrlicher Hinweis**: fehlen dem Server die Schlüssel, steht das in der
  Karte, statt still nichts zu senden.

## [2.5.0] — 11.12.2026

### Neu
- **Dauerbenachrichtigung zum Spiel**: eine Stunde vor dem Anpfiff steht die
  Partie in der Benachrichtigungsleiste (Paarung, Anpfiffzeit, Spieltag,
  Heim/Auswärts, Restzeit). Mit dem ersten Bully wechselt dieselbe Meldung auf
  Spielstand und eine Spielzeit, die ab dem Anpfiff hochzählt. Sie ist nicht
  wegwischbar (`ongoing`), meldet sich still und verschwindet nach dem Abpfiff
  von selbst. Ein Knopf „Ausblenden" schaltet sie für diese Partie stumm.
- Der Takt kommt aus einer Weckerkette statt aus einem Vordergrunddienst: ein
  exakter Weckruf eine Stunde vorher, danach alle 45 Sekunden. Nach Neustart und
  beim Öffnen der App wird sie neu gesetzt.
- Profil-Karte „Live-Meldung" mit Knopf für die Android-Erlaubnis; das native
  Fenster `icehockey://benachrichtigungen` holt sie einmal ein und führt bei
  dauerhafter Ablehnung in die App-Einstellungen.

### Geändert
- **Spiel-Widget** zählt während der Partie die Spielzeit hoch: „LIVE · 2.
  Drittel" links, Uhr rechts, Stand als große Zahl, Paarung darunter. Vorher
  war im Live-Fall nur der Stand zu sehen.
- `/api/widget/status` liefert im Live-Zweig zusätzlich `beginn`, `spieltag`
  und `zuhause` — ohne Anpfiff kann keine Uhr laufen.

### Behoben
- Nach dem Anpfiff bleibt die Meldung zehn Minuten stehen, bis der Server das
  Live-Kennzeichen setzt, statt kurz zu verschwinden und wiederzukommen.


## [2.4.0] — 11.12.2026

### Neu
- Native Stufe: eingechecktes Gradle-Projekt in `twa/`, gebaut und signiert in
  der CI (Gradle + apksigner statt bubblewrap).
- Zwei Android-Widgets, 4 × 1: „Nächstes Spiel" (Gegner, Countdown, Stand bei
  laufender Partie) und „Tabellenplatz" (Platz, Punkte, Bilanz, Form, Balken
  zur Spitze). Beide ohne geöffnete App, Kopplung per Sechs-Ziffern-Code.
- Profil-Karte „Widgets": Code erzeugen, gekoppelte Geräte trennen, installierte
  APK-Fassung und Update-Knopf.
- Die App aktualisiert sich selbst über ihre GitHub-Releases (Meldung, Fenster,
  System-Installer) — dieselbe Fassung wie das Web.

### Geändert
- `android.yml` baut das Projekt direkt mit Gradle; `jcenter()` ist aus dem
  Buildscript raus (hing beim Auflösen).

### Behoben
- `/api/widget/*` nutzt denselben Cache wie die App — Tabelle live gerechnet,
  kein zweiter Rechenweg.

## [2.3.0] — 11.12.2026

### Geändert
- Spiele-Übersicht als Tageskarten: jeder Spieltag eine Karte mit Tag, Datum
  und Spieltagsnummer, ab 900 px zwei Karten nebeneinander. Vorher war die
  Seite als einziger Bereich eine endlose Folge von Trennlinien.
- Partie-Zeilen zeigen beide Mannschaften untereinander mit ausgeschriebenem
  Namen und den Toren in einer Spalte, statt Kürzel links und rechts eines
  zentrierten Stands. Sieger fett, Verlierer gedämpft.
- Der heutige Spieltag ist im Kopf in der Akzentfarbe hinterlegt, eigene
  Partien bleiben an der Vereinsfarbe markiert.
- Vereinsfilter als Blatt mit Wappen und Namen statt Auswahlfeld in einer
  Hilfskarte; Escape schließt.
- Live ohne laufende Partie zeigt den nächsten Anpfiff als Duell mit Countdown
  statt einer leeren Fläche. Laufende Partien stehen als Karte mit Dritteln.
- Beim Filtern auf einen Verein zeigt „Vergangen" die Bilanz (S/N/U).
- Vier Spieltage je Schritt statt zwölf.

## [2.2.0] — 11.12.2026

### Geändert
- Zurück-Pfeile gehen einen Schritt im eigenen Verlauf zurück, statt auf einen
  festen Bereich zu springen. Ein Spiel, das von der Startseite geöffnet wurde,
  führt beim Zurück wieder dorthin; bei geteilten Links greift weiter ein festes
  Ziel. Der Reiter in der Leiste bleibt auf Detailseiten markiert, statt einen
  falschen zu behaupten (`/spieler/…` zeigte „News").
- Beim Zurückgehen wird die Scrollposition wiederhergestellt, statt an den
  Seitenanfang zu springen.
- Spiele-Übersicht: drei Zustände statt drei Sortierungen — Live, Kommend,
  Vergangen. Eigene Partien sind hinterlegt und tragen S/N/U, kommende Partien
  sind verlinkt, lange Listen laden in Schritten nach.
- Startseite: Punkte, Bilanz und Tore stehen im Hero statt in drei Kacheln
  daneben; dafür zeigt die Seite die Tabelle um den eigenen Platz. Unter dem
  Vereinsnamen steht das letzte Ergebnis, Ergebnisse in eigener Richtung.
- Ergebnisse und Live-Partien der Startseite sind echte Links (Mittelklick,
  Verlauf, Zurück-Knopf der App).

### Behoben
- Schriften aus `/fonts/` konnten im Image für den `node`-Benutzer unlesbar sein
  (Build als root oder mit strengem umask) — im Browser kam das als stiller
  500er an. Der Build normalisiert die Rechte jetzt.

## [2.1.1] — 11.12.2026

### Behoben
- Android-Workflow ohne `permissions: contents: write`: der Build lief durch,
  das Anhängen der APK ans Release scheiterte mit 403.
- Android und Windows legen dasselbe Release an; sie laufen jetzt über eine
  gemeinsame concurrency-Gruppe nacheinander statt parallel.

## [2.1.0] — 11.12.2026

### Geändert
- Spielplan vollständig: DEL und NHL liefern die ganze Saison statt eines
  Monats beziehungsweise zweier Tage (DEL 69 → 364 Partien, NHL 17 → 585).
- Spiele-Ansicht neu gebaut: Tagesblöcke statt einer Karte je Spieltag, drei
  Ansichten (Kommend / Ergebnisse / Saison), ein Vereinsfilter statt zwei.
- Startseite: Tabellenplatz mit Beschriftung, drei statt vier Kennzahlen, Kader
  als Überblick mit Verweis in den Verein, Ergebnisse in Spielrichtung.
- Polling mit `?seit=<stand>`: unveränderte Antworten sind ein Zweizeiler statt
  des ganzen Saisonplans. Zusätzlich wird beim Zurückkehren in die App sofort
  nachgeladen.

### Behoben
- Reiterleiste schnitt „Vergangen" ab, der Reiter war nicht antippbar.
- NHL-Spiele erschienen nie: sie tragen keinen Spieltag, die Ansicht verwarf sie.
- Uhrzeit stand doppelt in jeder Spielzeile, Teamnamen brachen mitten im Wort.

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
