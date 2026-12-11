/**
 * Datenquellen für drei Ligen.
 *
 * Alle drei liefern dieselbe Form (Tabelle, Spiele, News), damit die App nur
 * einen Darstellungspfad braucht:
 *
 *  - DEL2: del-2.org (HTML, User-Agent nötig)
 *  - DEL:  penny-del.org (HTML, Tabelle und Spielplan sind echte <table>)
 *  - NHL:  api-web.nhle.com (JSON, offizielle Schnittstelle — kein Scraping)
 */

export type Liga = 'del2' | 'del' | 'nhl';

export type Team = {
  name: string;
  kurz: string;
  /** Logo-URL, falls die Quelle eine liefert. */
  logo?: string;
};

export type TabellenZeile = {
  rang: number;
  team: string;
  kurz: string;
  logo?: string;
  spiele: number;
  tore: number;
  gegentore: number;
  punkte: number;
  diff: number;
  form: string;
};

export type Spiel = {
  id: string;
  datum: string | null;
  zeit: string | null;
  heim: Team;
  gast: Team;
  heimTore: number | null;
  gastTore: number | null;
  live: boolean;
  beendet: boolean;
  spieltag: number | null;
  /** Drittel-Ergebnisse, wenn die Quelle sie liefert. */
  drittel?: Array<{ heim: number; gast: number }>;
};

export type News = {
  titel: string;
  url: string;
  datum: string | null;
  /** Artikelbild, wenn vorhanden. */
  bild?: string;
  /** Kurzfassung: erst der Teaser der Quelle, später die KI-Fassung. */
  anreisser?: string;
  /** true, sobald `anreisser` von der KI stammt. */
  ki?: boolean;
};

const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0 Safari/537.36';

/** HTML-Entities auflösen und Tags entfernen. */
export function text(roh: string): string {
  return String(roh ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    /*
     * Numerische Entities allgemein (&#039;, &#8211; …). Vorher war nur &#39;
     * abgedeckt — „Shawn O&#039;Donnell" blieb stehen und der Kurznamen-Filter
     * griff nicht, weil das Apostroph nicht erkannt wurde.
     */
    .replace(/&#(\d+);/g, (_, nr) => String.fromCharCode(Number(nr)))
    .replace(/&#x([0-9a-f]+);/gi, (_, nr) => String.fromCharCode(parseInt(nr, 16)))
    .replace(/&auml;/g, 'ä')
    .replace(/&ouml;/g, 'ö')
    .replace(/&uuml;/g, 'ü')
    .replace(/&Auml;/g, 'Ä')
    .replace(/&Ouml;/g, 'Ö')
    .replace(/&Uuml;/g, 'Ü')
    .replace(/&szlig;/g, 'ß')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Spieltags-Datum aus den Reitern („19. Spieltag · 22. Nov.").
 * Wird für Spiele ohne Uhrzeit im Label gebraucht.
 */
function spieltagDaten(html: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const m of html.matchAll(
    /data-select-gameday="(\d+)"[^>]*>[\s\S]{0,200}?<span class="games-strip-sub">\s*(\d{1,2})\.\s*([A-Za-zäöü]{3,9})/g,
  )) {
    const monat = MONATS_INDEX[m[3].slice(0, 3).toLowerCase()];
    if (monat == null) continue;
    const jahr = monat < 6 ? new Date().getFullYear() + 1 : new Date().getFullYear();
    map.set(Number(m[1]), `${jahr}-${String(monat).padStart(2, '0')}-${m[2].padStart(2, '0')}`);
  }
  return map;
}

const MONATS_INDEX: Record<string, number> = {
  jan: 1, feb: 2, mär: 3, mar: 3, apr: 4, mai: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, okt: 10, nov: 11, dez: 12,
};

async function holeHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
}

/* ------------------------------------------------------------ DEL2 (HTML) */

const DEL2 = 'https://www.del-2.org';

/** Bekannte Club-IDs für Spielplan und News. */
/** Club-ID → Slug auf del-2.org (aus /clubs ausgelesen). */
const DEL2_CLUB_SLUG: Record<number, string> = {
  36: 'bietigheim-steelers',
  73: 'blue-devils-weiden',
  44: 'dresdner-eisloewen',
  7: 'duesseldorfer-eg',
  45: 'ec-bad-nauheim',
  17: 'ec-kassel-huskies',
  95: 'ecdc-memmingen-indians',
  24: 'ehc-freiburg',
  27: 'ev-landshut',
  38: 'eisbaren-regensburg',
  37: 'eispiraten-crimmitschau',
  30: 'lausitzer-fuechse',
  39: 'ravensburg-towerstars',
  16: 'starbulls-rosenheim',
};

export const DEL2_CLUBS: Record<string, number> = {
  'Starbulls Rosenheim': 16,
  'Eisbären Regensburg': 38,
  'Dresdner Eislöwen': 44,
  'Blue Devils Weiden': 73,
  'Düsseldorfer EG': 7,
  'Bietigheim Steelers': 36,
  'EC Kassel Huskies': 17,
  'EV Landshut': 27,
  'Lausitzer Füchse': 30,
  'EC Bad Nauheim': 45,
  'ECDC Memmingen Indians': 95,
  'EHC Freiburg': 24,
  'Eispiraten Crimmitschau': 37,
  'Ravensburg Towerstars': 39,
};

export async function del2Tabelle(): Promise<TabellenZeile[]> {
  const html = await holeHtml(`${DEL2}/tabelle/`);
  const tab = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tab) return [];

  const zeilen: TabellenZeile[] = [];
  for (const tr of tab[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) ?? []) {
    const zellen = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
    if (zellen.length < 8) continue;
    const rang = Number(zellen[0]);
    if (!Number.isFinite(rang) || rang <= 0) continue;
    const team = zellen[2] ?? '';
    if (!team) continue;

    // Logo-URL aus dem img-Tag der Zeile
    const logoMatch = tr.match(/<img[^>]+src="(https:\/\/assets\.holema\.de\/core\/image\/[A-Z0-9]+)"/);
    const kuerzel = [...tr.matchAll(/<span[^>]*>\s*([A-ZÄÖÜ]{2,4})\s*<\/span>/g)].map((m) => m[1]);
    const zahl = (i: number) => {
      const v = Number(String(zellen[i] ?? '').replace(/[^\d-]/g, ''));
      return Number.isFinite(v) ? v : 0;
    };
    const formTeile = zellen.slice(8).join(' ');
    const form = (formTeile.match(/\b[SNU]\b/g) ?? []).join('');

    zeilen.push({
      rang,
      team,
      kurz: kuerzel.find((k) => k !== team.toUpperCase()) ?? team.slice(0, 3).toUpperCase(),
      logo: logoMatch?.[1],
      spiele: zahl(3),
      tore: zahl(4),
      gegentore: zahl(5),
      punkte: zahl(6),
      diff: zahl(7),
      form,
    });
  }
  return zeilen;
}

/**
 * Spiele von del-2.org — der ganze Spielplan mit Spieltagen.
 *
 * Aufbau der Seite: `<section class="games-day" data-date="2026-09-18">` enthält
 * Kopf mit Spieltag und darunter `games-row`-Zeilen mit `data-gameday`,
 * `data-home`, `data-away`, `data-status`. Die Spielkarten tragen Teamnamen,
 * Ergebnis und Logos; das `aria-label` fasst alles zusammen.
 */
export async function del2Spiele(): Promise<Spiel[]> {
  const html = await holeHtml(`${DEL2}/spielplan/`);
  const spiele: Spiel[] = [];
  const gesehen = new Set<string>();

  /*
   * Tages-Sektionen über ihre Startpositionen schneiden — ein Regex auf
   * `</section>` bricht an der ersten verschachtelten Sektion ab.
   */
  /*
   * Zukünftige Spieltage tragen zusätzlich `data-future="1"`:
   *   <section class="games-day" data-date="2027-02-28" data-future="1">
   * Das alte Muster verlangte `data-date="…">` direkt und erkannte deshalb nur
   * die 19 bereits gespielten Tage. Alle späteren Spiele fielen in die letzte
   * Sektion — Spieltag 19 bekam 238 statt 7 Spiele.
   */
  const starts = [...html.matchAll(/<section class="games-day" data-date="([\d-]+)"[^>]*>/g)];
  const sektionen: Array<[string, string, string]> = starts.map((m, i) => {
    const start = (m.index ?? 0) + m[0].length;
    const ende = i + 1 < starts.length ? starts[i + 1].index ?? html.length : html.length;
    return [m[0], m[1], html.slice(start, ende)];
  });

  const verarbeite = (datum: string | null, block: string) => {
    const tagMatch = block.match(/(\d{1,2})\.\s*Spieltag/);
    const spieltag = tagMatch ? Number(tagMatch[1]) : null;

    /*
     * Uhrzeiten je Spiel-ID einsammeln. Die Spielkarte ist so aufgebaut:
     *   <div class="games-row …" data-gameday="20">
     *     <div class="games-meta">
     *       <span class="games-meta-day">20. Spt</span>
     *       <span class="games-meta-time">19:30</span>
     * Im aria-label des Links steht nur das Datum, deshalb dieser Umweg.
     */
    const zeiten = new Map<string, string>();
    /*
     * Auch den Spielstatus (`data-status`) einsammeln — er steht am selben
     * `games-row`-Block wie die Uhrzeit und ist die einzige verlässliche
     * Quelle dafür, ob ein Spiel läuft. Ohne ihn hing „live" an vorhandenen
     * Toren und ein 0:0 wurde nie als laufend erkannt.
     */
    const status = new Map<string, string>();
    for (const zeile of block.split('<div class="games-row')) {
      const zeitText = zeile.match(/games-meta-time[^>]*>\s*(\d{1,2}:\d{2})/)?.[1];
      const idText = zeile.match(/\/spiel\/[a-z0-9-]+_(\d+)/)?.[1];
      if (zeitText && idText && !zeiten.has(idText)) zeiten.set(idText, zeitText);
      const statusText = zeile.match(/data-status="([a-z]+)"/i)?.[1];
      if (statusText && idText && !status.has(idText)) status.set(idText, statusText);
    }

    /*
     * Format der Spiel-Links auf der Spielplan-Seite:
     *   aria-label="Spielpaarung: A gegen B am 18.09.2026, Ergebnis: 3 zu 7"
     *   title="Drittel: 0:2, 2:2, 1:3"
     * Bei kommenden Spielen fehlt „Ergebnis", dann steht dort eine Uhrzeit.
     */
    for (const m of block.matchAll(
      /<a[^>]*href="\/spiel\/([a-z0-9-]+)_(\d+)"[^>]*aria-label="([^"]*)"[^>]*>/gi,
    )) {
      const [, , id, label] = m;
      if (gesehen.has(id)) continue;
      const titel = m[0].match(/title="([^"]*)"/)?.[1] ?? '';

      /*
       * Zwei Formulierungen im aria-label:
       *   beendet:  "... am 18.09.2026, Ergebnis: 3 zu 7"
       *   laufend:  "... am 29.11.2026, live: 2 zu 4"
       *
       * Vorher war nur "Ergebnis" bekannt. Bei laufenden Spielen blieben die
       * Tore damit null — der Spielplan meldete zwar `data-status="live"`,
       * aber ohne Stand. Folge: In der App stand ein laufendes Spiel ohne
       * Ergebnis, und es aktualisierte sich scheinbar nicht, obwohl der Server
       * alle 15 Sekunden neu lud.
       */
      const paar = label.match(/Spielpaarung:\s*(.+?)\s+gegen\s+(.+?)\s+am\s+([\d.]+)(?:,\s*(?:Ergebnis|live|Stand):\s*(\d+)\s+zu\s+(\d+))?/);
      if (!paar) continue;
      gesehen.add(id);

      const [, heimName, gastName, datumRoh, hTor, gTor] = paar;
      const heimTore = hTor != null ? Number(hTor) : null;
      const gastTore = gTor != null ? Number(gTor) : null;
      const drittel = [...titel.matchAll(/(\d+):(\d+)/g)].map((d) => ({ heim: Number(d[1]), gast: Number(d[2]) }));

      /*
       * Teamkürzel stehen NICHT in `fw-bold`-Spans (das gilt nur für den
       * Kopf-Slider oben), sondern im Spielblock als Kurzform neben dem
       * ausgeschriebenen Namen:
       *   <span class="games-team-name">
       *     <span class="d-none d-md-inline">Starbulls Rosenheim</span>
       *     <span class="d-md-none">SBR</span></span>
       * Die frühere Fassung suchte `fw-bold` und fand nichts — dadurch blieb
       * `kurz` leer und Benachrichtigungen zeigten „Anpfiff: – –".
       */
      /*
       * Kürzel und Wappen stehen im Spielblock VOR dem Link, nicht im Link
       * selbst. `m[0]` ist nur das <a>-Tag — deshalb wird ein Fenster davor
       * gelesen. Ein pauschales „alles im m[0]" fand nichts, wodurch `kurz`
       * leer blieb (Benachrichtigung „Anpfiff: – –").
       */
      /*
       * Der Heimblock steht VOR dem Link, der Gastblock DAHINTER — ein
       * einseitiges Fenster lieferte nur ein Kürzel. Deshalb wird der ganze
       * `games-row`-Block gelesen: er beginnt mit `<div class="games-row` und
       * enthält beide Mannschaften samt Wappen.
       */
      const posLink = m.index ?? 0;
      const posStart = block.lastIndexOf('<div class="games-row', posLink);
      const posEnde = block.indexOf('</div>', block.indexOf('games-info', posLink));
      const umfeld = block.slice(
        posStart >= 0 ? posStart : Math.max(0, posLink - 1200),
        posEnde > posLink ? posEnde + 600 : posLink + 1500,
      );
      const kuerzel = [...umfeld.matchAll(/<span class="d-md-none">([A-ZÄÖÜ0-9]{2,4})<\/span>/g)].map((x) => x[1]);
      const logos = [...umfeld.matchAll(/src="(https:\/\/assets\.holema\.de\/core\/image\/[A-Z0-9]+)"/g)].map((x) => x[1]);
      const dm = datumRoh.match(/(\d{2})\.(\d{2})\.(\d{4})/);

      /*
       * Die Uhrzeit steht nicht im aria-label des Spiel-Links, sondern in der
       * Meta-Zeile der Spielkarte: <span class="games-meta-time">19:30</span>.
       * Deshalb zuerst dort nachsehen, dann im Label.
       */
      const zeitAusKarte = zeiten.get(id);
      const zeitAusLabel = label.match(/(\d{2}):(\d{2})/);
      const zeitWert = zeitAusKarte ?? (zeitAusLabel ? `${zeitAusLabel[1]}:${zeitAusLabel[2]}` : null);

      /*
       * Status auswerten. Reihenfolge:
       *   1. `data-status="live"` → das Spiel läuft (auch bei 0:0)
       *   2. `data-status="played"` → beendet
       *   3. ohne Statusangabe: Tore vorhanden = beendet (altes Verhalten)
       */
      const statusRoh = status.get(id) ?? '';
      const beendet = /played|beendet|finished/i.test(statusRoh)
        ? true
        : !/live|running/i.test(statusRoh) && heimTore != null && gastTore != null;
      const live = !beendet && (/live|running/i.test(statusRoh) || (heimTore != null && gastTore != null));

      spiele.push({
        id,
        datum: dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : datum,
        zeit: zeitWert,
        heim: { name: text(heimName), kurz: kuerzel[0] ?? '', logo: logos[0] },
        gast: { name: text(gastName), kurz: kuerzel[1] ?? '', logo: logos[1] },
        heimTore,
        gastTore,
        live,
        beendet,
        spieltag,
        drittel: drittel.length === 3 ? drittel : undefined,
      });
    }

    // Zweites Format (Live-Seite): „A 2 zu 4 B, Beendet"
    for (const m of block.matchAll(
      /<a[^>]*href="\/spiel\/([a-z0-9-]+)_(\d+)"[^>]*aria-label="([^"]*)"[\s\S]{0,1200}?<\/a>/gi,
    )) {
      const [, , id, label] = m;
      if (gesehen.has(id)) continue;
      const t = label.match(/^(.+?)\s+(\d+|-)\s+zu\s+(\d+|-)\s+(.+?)(?:,\s*(.+))?$/);
      if (!t) continue;
      gesehen.add(id);

      const [, heimName, hTor, gTor, gastName, status] = t;
      const heimTore = hTor === '-' ? null : Number(hTor);
      const gastTore = gTor === '-' ? null : Number(gTor);
      const beendet = /Beendet/i.test(status ?? '');
      const kuerzel = [...m[0].matchAll(/<span class="fw-bold">([A-ZÄÖÜ]{2,4})<\/span>/g)].map((x) => x[1]);
      const logos = [...m[0].matchAll(/src="(https:\/\/assets\.holema\.de\/core\/image\/[A-Z0-9]+)"/g)].map((x) => x[1]);
      const zeitMatch = (status ?? '').match(/(\d{2}):(\d{2})\s*Uhr/);

      spiele.push({
        id,
        datum,
        zeit: zeitMatch ? `${zeitMatch[1]}:${zeitMatch[2]}` : null,
        heim: { name: text(heimName), kurz: kuerzel[0] ?? '', logo: logos[0] },
        gast: { name: text(gastName), kurz: kuerzel[1] ?? '', logo: logos[1] },
        heimTore,
        gastTore,
        live: !beendet && heimTore != null && gastTore != null,
        beendet,
        spieltag,
      });
    }
  };

  if (sektionen.length) {
    for (const [, datum, block] of sektionen) verarbeite(datum, block);
  } else {
    // Fallback: Seite ohne Tages-Sektionen (z. B. Live-Ansicht)
    verarbeite(null, html);
  }

  return spiele;
}

/** Marker, Bild und Spielerlink aus einem Clubseiten-Ausschnitt lesen. */
function parseNewsAus(html: string, limit: number): News[] {
  const eintraege = new Map<string, News>();
  for (const m of html.matchAll(/href="(\/news\/[a-z0-9-]+_\d+)"/gi)) {
    const url = m[1];
    if (eintraege.has(url)) continue;
    const umgebung = html.slice(m.index ?? 0, (m.index ?? 0) + 1500);

    let titel = '';
    const h = umgebung.match(/<h[234][^>]*>([\s\S]{5,200}?)<\/h[234]>/i);
    if (h) titel = text(h[1]);
    if (!titel) {
      const aria = umgebung.match(/aria-label="([^"]{12,200})"/i);
      if (aria) titel = text(aria[1]);
    }
    if (!titel) continue;

    const bild = umgebung.match(/src="(\/media\/news\/\d{3,4}\/[^"]+\.(?:jpg|jpeg|png|webp))"/i)?.[1]
      ?? umgebung.match(/src="(https:\/\/www\.del-2\.org\/media\/news\/[^"]+)"[^>]*>/i)?.[1];
    /* Teaser unter der Überschrift — dient als Sofort-Text, bis die KI liefert. */
    const teaser = umgebung.match(/<p[^>]*>([\s\S]{10,400}?)<\/p>/i)?.[1];
    /* Datum steht entweder als ISO im datetime-Attribut oder als 22.11.2026 im Text. */
    const isoDatum = umgebung.match(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})"/i)?.[1] ?? null;
    const datum = umgebung.match(/(\d{2})\.(\d{2})\.(\d{4})/);

    eintraege.set(url, {
      titel,
      url: `${DEL2}${url}`,
      datum: isoDatum ?? (datum ? `${datum[3]}-${datum[2]}-${datum[1]}` : null),
      bild: bild ? (bild.startsWith('http') ? bild : `${DEL2}${bild}`) : undefined,
      anreisser: teaser ? text(teaser).slice(0, 180) : undefined,
    });
    if (eintraege.size >= limit) break;
  }
  return [...eintraege.values()];
}

export async function del2News(club?: number, limit = 12): Promise<News[]> {
  /*
   * Vereinsnews stehen auf der Clubseite im Abschnitt „News" — und zwar unter
   * einer eigenen Club-News-ID. Beispiel Starbulls: Club-ID 16, Club-News-ID
   * 188. Ein Aufruf von /news/?club=16 liefert deshalb fremde Meldungen.
   * Deshalb wird hier die Clubseite gelesen, die nur eigene News zeigt.
   */
  if (club) {
    const vereinName = Object.entries(DEL2_CLUBS).find(([, id]) => id === club)?.[0] ?? '';
    /*
     * Der News-Abschnitt der Clubseite enthält auch Liga-Rundumschläge, in denen
     * der Verein nur nebenbei vorkommt („Füchse überraschen in Düsseldorf").
     * Für Tim zählt nur, was ihn betrifft — deshalb muss der Vereinsname im
     * Titel stehen. Taugt der Titel nicht, fällt die Meldung raus.
     */
    const woerter = vereinName
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3);
    const betrifftVerein = (titel: string) => {
      const t = titel.toLowerCase();
      return woerter.some((w) => t.includes(w));
    };

    const slug = DEL2_CLUB_SLUG[club];
    if (slug) {
      try {
        const seite = await holeHtml(`${DEL2}/clubs/${slug}_${club}`);
        const start = seite.indexOf('id="club-news"');
        if (start >= 0) {
          const ende = seite.indexOf('id="club-videos"', start);
          const block = seite.slice(start, ende > start ? ende : start + 60_000);
          const eigene = parseNewsAus(block, limit * 2).filter((n) => betrifftVerein(n.titel));
          if (eigene.length) return eigene.slice(0, limit);
        }
      } catch {
        // Clubseite nicht erreichbar: unten auf Liga-News zurückfallen.
      }
    }

    // Fallback: Liga-News, ausschließlich solche mit dem Vereinsnamen im Titel.
    const alle = await del2News(undefined, 40);
    return alle.filter((n) => betrifftVerein(n.titel)).slice(0, limit);
  }

  const html = await holeHtml(`${DEL2}/news`);
  return parseNewsAus(html, limit);
}

/* ------------------------------------------------------------- DEL (HTML) */

const DEL = 'https://www.penny-del.org';

export async function delTabelle(): Promise<TabellenZeile[]> {
  const html = await holeHtml(`${DEL}/tabelle`);
  const tab = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tab) return [];

  const zeilen: TabellenZeile[] = [];
  for (const tr of tab[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) ?? []) {
    const zellen = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
    if (zellen.length < 6) continue;
    const rang = Number(zellen[0]);
    if (!Number.isFinite(rang) || rang <= 0) continue;
    const team = zellen[1] ?? '';
    if (!team) continue;

    // Spalten: Pos | Teams | GP | PTS | PPG | TD | W | OTW ...
    const zahl = (i: number) => {
      const v = Number(String(zellen[i] ?? '').replace(/[^\d-]/g, ''));
      return Number.isFinite(v) ? v : 0;
    };
    const logo = tr.match(/<img[^>]+src="([^"]+)"/)?.[1];

    zeilen.push({
      rang,
      team,
      kurz: team.slice(0, 3).toUpperCase(),
      logo: logo ? (logo.startsWith('http') ? logo : `${DEL}${logo}`) : undefined,
      spiele: zahl(2),
      punkte: zahl(3),
      tore: 0, // DEL-Tabelle führt nur die Tordifferenz (TD), keine Einzeltore
      gegentore: 0,
      diff: zahl(5),
      form: '',
    });
  }
  return zeilen;
}

/**
 * Ein Monat des DEL-Spielplans als Slugs, in Saison-Reihenfolge.
 *
 * penny-del.org zeigt immer nur einen Monat (`/spiele/monat/<slug>`). Vorher
 * wurde die Startseite gelesen — und die zeigt den laufenden Monat. Deshalb
 * standen in der App nie mehr als die vier Wochen um heute herum. Jetzt wird
 * jeder Monat einmal geholt und zwischengespeichert; nur der laufende Monat
 * verfällt schnell, abgeschlossene Monate ändern sich nicht mehr.
 */
const DEL_MONATE = ['august', 'september', 'oktober', 'november', 'dezember', 'januar', 'februar', 'maerz', 'april'];
const delMonatCache = new Map<string, { zeit: number; spiele: Spiel[] }>();

function delAktuellerMonat(): string {
  const monate = ['januar', 'februar', 'maerz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
  return monate[new Date().getMonth()] ?? 'dezember';
}

/** Spielplan eines Monats. Fehlende Monate (Sommer) liefern eine leere Liste. */
async function delMonat(slug: string): Promise<Spiel[]> {
  const jetzt = Date.now();
  const treffer = delMonatCache.get(slug);
  /*
   * Der laufende Monat ändert sich (Ergebnisse, Verlegungen), alte Monate
   * nicht. Ein leerer Monat wird lange gemerkt, damit die Sommerlücke nicht
   * bei jedem Takt neu abgefragt wird.
   */
  const ttl = slug === delAktuellerMonat() ? 3 * 60_000 : 6 * 60 * 60_000;
  if (treffer && jetzt - treffer.zeit < ttl) return treffer.spiele;

  let html = '';
  try {
    html = await holeHtml(`${DEL}/spiele/monat/${slug}`);
  } catch {
    return treffer?.spiele ?? [];
  }
  const tab = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tab) {
    delMonatCache.set(slug, { zeit: jetzt, spiele: [] });
    return [];
  }

  const spiele: Spiel[] = [];
  for (const tr of tab[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi) ?? []) {
    const zellen = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
    if (zellen.length < 6) continue;
    // Datum | Uhrzeit | Spieltag | Heim | Gast | … | Ergebnis (mit Dritteln)
    const datumRoh = zellen[0] ?? '';
    if (!/\d{2}\.\d{2}\.\d{4}/.test(datumRoh)) continue;

    const heim = zellen[3] ?? '';
    const gast = zellen[4] ?? '';
    if (!heim || !gast) continue;

    const ergebnis = zellen.find((z) => /\d+\s*:\s*\d+/.test(z)) ?? '';
    const tore = ergebnis.match(/(\d+)\s*:\s*(\d+)/);
    const drittel = [...ergebnis.matchAll(/\((\d+):(\d+),?\s*(\d+):(\d+),?\s*(\d+):(\d+)\)/g)].flatMap((d) => [
      { heim: Number(d[1]), gast: Number(d[2]) },
      { heim: Number(d[3]), gast: Number(d[4]) },
      { heim: Number(d[5]), gast: Number(d[6]) },
    ]);
    const dm = datumRoh.match(/(\d{2})\.(\d{2})\.(\d{4})/);

    const id = `del_${(dm ? `${dm[3]}${dm[2]}${dm[1]}` : 'x')}_${heim}_${gast}`.replace(/\s+/g, '_');

    spiele.push({
      id,
      datum: dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : null,
      zeit: /^\d{2}:\d{2}$/.test(zellen[1] ?? '') ? zellen[1] : null,
      heim: { name: heim, kurz: heim.slice(0, 3).toUpperCase() },
      gast: { name: gast, kurz: gast.slice(0, 3).toUpperCase() },
      heimTore: tore ? Number(tore[1]) : null,
      gastTore: tore ? Number(tore[2]) : null,
      live: false,
      beendet: Boolean(tore),
      spieltag: Number(zellen[2]) || null,
      drittel: drittel.length === 3 ? drittel : undefined,
    });
  }
  delMonatCache.set(slug, { zeit: jetzt, spiele });
  return spiele;
}

/** Ganze DEL-Saison: alle Monate, doppelte Paarungen entfernt, nach Datum sortiert. */
export async function delSpiele(): Promise<Spiel[]> {
  const ergebnisse = await Promise.allSettled(DEL_MONATE.map((m) => delMonat(m)));
  const alle = new Map<string, Spiel>();
  for (const e of ergebnisse) {
    if (e.status !== 'fulfilled') continue;
    for (const s of e.value) if (!alle.has(s.id)) alle.set(s.id, s);
  }
  return [...alle.values()].sort(
    (a, b) => String(a.datum).localeCompare(String(b.datum)) || String(a.zeit).localeCompare(String(b.zeit)),
  );
}

export async function delNews(limit = 12): Promise<News[]> {
  const html = await holeHtml(`${DEL}/news`);
  const eintraege = new Map<string, News>();

  for (const m of html.matchAll(/href="(\/news\/detail\/[a-z0-9-]+)"/gi)) {
    const url = m[1];
    if (eintraege.has(url)) continue;
    const umgebung = html.slice(m.index ?? 0, (m.index ?? 0) + 1500);

    let titel = '';
    const h = umgebung.match(/<h[234][^>]*>([\s\S]{5,200}?)<\/h[234]>/i);
    if (h) titel = text(h[1]);
    if (!titel) {
      const aria = umgebung.match(/aria-label="([^"]{12,200})"/i);
      if (aria) titel = text(aria[1]);
    }
    // Letzter Ausweg: sprechender Slug („berlin-zurueck-an-der-spitze").
    if (!titel) {
      const slug = url.split('/detail/')[1] ?? '';
      const ohneNummer = slug.replace(/^\d+-/, '');
      if (ohneNummer.length > 12) {
        titel = ohneNummer
          .split('-')
          .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
          .join(' ');
      }
    }
    if (!titel) continue;

    const bild = umgebung.match(/src="(\/media\/[^"]+\.(?:jpg|jpeg|png|webp))"/i)?.[1]
      ?? html.match(new RegExp(`src="(/media/[^"]+)"[^>]*[^>]*${url.split('/').pop()?.slice(0, 20)}`, 'i'))?.[1];

    eintraege.set(url, {
      titel,
      url: `${DEL}${url}`,
      datum: null,
      bild: bild ? (bild.startsWith('http') ? bild : `${DEL}${bild}`) : undefined,
    });
    if (eintraege.size >= limit) break;
  }
  return [...eintraege.values()];
}

/* --------------------------------------------------------------- NHL (JSON) */

const NHL = 'https://api-web.nhle.com';

type NhlTeam = { default?: string };

type NhlStanding = {
  teamAbbrev?: NhlTeam;
  teamCommonName?: NhlTeam;
  teamName?: NhlTeam;
  points?: number;
  wins?: number;
  losses?: number;
  otLosses?: number;
  goalFor?: number;
  goalAgainst?: number;
  goalDifferential?: number;
  conferenceName?: string;
};

/** NHL-Logo nach fester Konvention: https://assets.nhle.com/logos/nhl/svg/<ABK>_light.svg */
function nhlLogo(abk: string): string {
  return `https://assets.nhle.com/logos/nhl/svg/${abk}_light.svg`;
}

export async function nhlTabelle(): Promise<TabellenZeile[]> {
  const res = await fetch(`${NHL}/v1/standings/now`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`NHL: HTTP ${res.status}`);
  const d = (await res.json()) as { standings?: NhlStanding[] };
  const liste = d.standings ?? [];

  const zeilen: TabellenZeile[] = liste.map((s, i) => {
    const abk = s.teamAbbrev?.default ?? '';
    /*
     * teamCommonName ist der Spitzname („Hurricanes"), teamName der volle Name
     * („Carolina Hurricanes"). Beides zusammen ergäbe „Hurricanes Carolina
     * Hurricanes" — deshalb den vollen Namen nehmen.
     */
    const name = s.teamName?.default ?? s.teamCommonName?.default ?? abk;
    return {
      rang: i + 1,
      team: name,
      kurz: abk,
      logo: abk ? nhlLogo(abk) : undefined,
      spiele: (s.wins ?? 0) + (s.losses ?? 0) + (s.otLosses ?? 0),
      tore: s.goalFor ?? 0,
      gegentore: s.goalAgainst ?? 0,
      punkte: s.points ?? 0,
      diff: s.goalDifferential ?? 0,
      form: '',
    };
  });

  // Nach Punkten, dann Tordifferenz — die API sortiert nach Conference.
  zeilen.sort((a, b) => b.punkte - a.punkte || b.diff - a.diff);
  zeilen.forEach((z, i) => {
    z.rang = i + 1;
  });
  return zeilen;
}

/** Acht Wochen zurück, drei voraus — mehr braucht keine Übersicht. */
const NHL_WOCHEN_ZURUECK = 8;
const NHL_WOCHEN_VOR = 3;

export async function nhlSpiele(): Promise<Spiel[]> {
  // Siehe nhlWoche() — hier nur noch das Zusammenführen des Fensters.
  const wochen: string[] = [];
  for (let i = -NHL_WOCHEN_ZURUECK; i <= NHL_WOCHEN_VOR; i++) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + i * 7);
    wochen.push(d.toISOString().slice(0, 10));
  }

  const ergebnisse = await Promise.allSettled(wochen.map((w) => nhlWoche(w)));
  const alle = new Map<string, Spiel>();
  for (const e of ergebnisse) {
    if (e.status !== 'fulfilled') continue;
    for (const s of e.value) if (!alle.has(s.id)) alle.set(s.id, s);
  }
  return [...alle.values()].sort(
    (a, b) => String(a.datum).localeCompare(String(b.datum)) || String(a.zeit).localeCompare(String(b.zeit)),
  );
}

const nhlWocheCache = new Map<string, { zeit: number; spiele: Spiel[] }>();

/**
 * Eine Woche NHL-Spielplan (die Schnittstelle liefert immer sieben Tage ab
 * `<start>`). Die laufende Woche verfällt nach einer Minute, alte Wochen nach
 * einer Stunde — abgeschlossene Partien ändern sich nicht mehr.
 */
async function nhlWoche(start: string): Promise<Spiel[]> {
  const jetzt = Date.now();
  const treffer = nhlWocheCache.get(start);
  const ende = new Date(`${start}T00:00:00Z`);
  ende.setUTCDate(ende.getUTCDate() + 6);
  const heute = new Date().toISOString().slice(0, 10);
  const laufend = heute >= start && heute <= ende.toISOString().slice(0, 10);
  const ttl = laufend ? 60_000 : 60 * 60_000;
  if (treffer && jetzt - treffer.zeit < ttl) return treffer.spiele;

  const spiele: Spiel[] = [];
  try {
    const res = await fetch(`${NHL}/v1/schedule/${start}`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return treffer?.spiele ?? [];
    const d = (await res.json()) as {
      gameWeek?: Array<{
        date?: string;
        games?: Array<{
          id?: number;
          gameState?: string;
          startTimeUTC?: string;
          homeTeam?: { abbrev?: string; commonName?: NhlTeam; score?: number };
          awayTeam?: { abbrev?: string; commonName?: NhlTeam; score?: number };
        }>;
      }>;
    };
    for (const tag of d.gameWeek ?? []) {
      const datum = tag.date ?? start;
      for (const g of tag.games ?? []) {
        const heimAbk = g.homeTeam?.abbrev ?? '';
        const gastAbk = g.awayTeam?.abbrev ?? '';
        const zustand = String(g.gameState ?? '');
        spiele.push({
          id: `nhl_${g.id ?? `${datum}_${heimAbk}`}`,
          datum,
          zeit: g.startTimeUTC
            ? new Date(g.startTimeUTC).toLocaleTimeString('de-DE', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Europe/Berlin',
              })
            : null,
          heim: {
            name: g.homeTeam?.commonName?.default ?? heimAbk,
            kurz: heimAbk,
            logo: heimAbk ? nhlLogo(heimAbk) : undefined,
          },
          gast: {
            name: g.awayTeam?.commonName?.default ?? gastAbk,
            kurz: gastAbk,
            logo: gastAbk ? nhlLogo(gastAbk) : undefined,
          },
          heimTore: g.homeTeam?.score ?? null,
          gastTore: g.awayTeam?.score ?? null,
          live: /LIVE|CRIT/i.test(zustand),
          beendet: /OFF|FINAL/i.test(zustand),
          spieltag: null,
        });
      }
    }
  } catch {
    return treffer?.spiele ?? [];
  }
  nhlWocheCache.set(start, { zeit: jetzt, spiele });
  return spiele;
}

export async function nhlNews(): Promise<News[]> {
  try {
    const res = await fetch(`${NHL}/v1/news/now?limit=10`, {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return [];
    const d = (await res.json()) as {
      articles?: Array<{ headline?: string; slug?: string; image?: { url?: string } }>;
    };
    return (d.articles ?? []).map((a) => ({
      titel: String(a.headline ?? ''),
      url: `https://www.nhl.com/news/${a.slug ?? ''}`,
      datum: null,
      bild: a.image?.url,
    }));
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------- Gemeinsam */

function datumKurz(kurz: string): string | null {
  const m = kurz.match(/^(\d{2})\.(\d{2})$/);
  if (!m) return null;
  const jetzt = new Date();
  let jahr = jetzt.getFullYear();
  if (Number(m[2]) < 6 && jetzt.getMonth() >= 7) jahr += 1;
  return `${jahr}-${m[2]}-${m[1]}`;
}

/** Tabelle für eine Liga. */
export function tabelleFuer(liga: Liga): Promise<TabellenZeile[]> {
  if (liga === 'del2') return del2Tabelle();
  if (liga === 'del') return delTabelle();
  return nhlTabelle();
}

/** Spiele für eine Liga. */
export function spieleFuer(liga: Liga): Promise<Spiel[]> {
  if (liga === 'del2') return del2Spiele();
  if (liga === 'del') return delSpiele();
  return nhlSpiele();
}

/** News für eine Liga. */
export function newsFuer(liga: Liga, club?: number, limit = 12): Promise<News[]> {
  if (liga === 'del2') return del2News(club, limit);
  if (liga === 'del') return delNews(limit);
  return nhlNews();
}

/**
 * Tabelle hochrechnen, als wären laufende Spiele entschieden.
 * Eishockey: Sieg = 3 Punkte. Bei Gleichstand keine Punkte (Spiel offen).
 */
export function rechneLiveTabelle(
  tabelle: TabellenZeile[],
  laufende: Spiel[],
): Array<TabellenZeile & { livePunkte: number; liveRang: number }> {
  const punkte = new Map<string, number>();
  for (const z of tabelle) punkte.set(z.kurz, z.punkte);

  for (const s of laufende) {
    if (!s.live || s.heimTore == null || s.gastTore == null) continue;
    if (!punkte.has(s.heim.kurz) || !punkte.has(s.gast.kurz)) continue;
    if (s.heimTore > s.gastTore) punkte.set(s.heim.kurz, (punkte.get(s.heim.kurz) ?? 0) + 3);
    else if (s.gastTore > s.heimTore) punkte.set(s.gast.kurz, (punkte.get(s.gast.kurz) ?? 0) + 3);
  }

  const neu = tabelle.map((z) => ({
    ...z,
    livePunkte: punkte.get(z.kurz) ?? z.punkte,
    liveRang: 0,
  }));
  neu.sort((a, b) => b.livePunkte - a.livePunkte || b.diff - a.diff);
  neu.forEach((z, i) => {
    z.liveRang = i + 1;
  });
  return neu;
}

/* ------------------------------------------------- Artikel im Volltext */

export type Artikel = {
  titel: string;
  url: string;
  datum: string | null;
  bild?: string;
  /** Absätze des Artikels, in Reihenfolge. */
  absaetze: string[];
  /** Kurzer Anreißer (erster Absatz, gekürzt). */
  anreisser: string;
};

/**
 * Artikel vollständig lesen — Tim will die News in der App lesen, nicht
 * nur einen Link sehen. Der Link zur Quelle steht nur unten als Hinweis.
 */
export async function ladeArtikel(liga: Liga, url: string): Promise<Artikel | null> {
  if (liga === 'nhl') return ladeNhlArtikel(url);
  return ladeHtmlArtikel(url);
}

/**
 * News mit echtem Titel und Bild anreichern.
 *
 * Der Listen-Slug ergibt oft nur ein kleines Prosa-Titelstück. Der Artikel
 * selbst trägt den richtigen Titel in `og:title` und das Bild in `og:image` —
 * beides wird hier nachgezogen, damit die App echte Schlagzeilen zeigt.
 */
export async function reicheNewsAn(liga: Liga, news: News[], max = 8): Promise<News[]> {
  const mitBild = news.slice(0, max);
  const ergebnis = [...news];

  const angereichert = await Promise.all(
    mitBild.map(async (n) => {
      if (liga === 'nhl') return n;
      try {
        const html = await holeHtml(n.url);
        const t = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)?.[1];
        const b = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1];
        return {
          ...n,
          titel: t ? text(t).replace(/^(DEL2|PENNY DEL)\s*\|\s*/i, '').replace(/\s*\|\s*(DEL2|PENNY DEL).*$/i, '') : n.titel,
          bild: b ?? n.bild,
        };
      } catch {
        return n;
      }
    }),
  );

  for (const a of angereichert) {
    const i = ergebnis.findIndex((x) => x.url === a.url);
    if (i >= 0) ergebnis[i] = a;
  }
  return ergebnis;
}

/** Gemeinsamer Weg für DEL2 und DEL: Absätze aus dem HTML ziehen. */
async function ladeHtmlArtikel(url: string): Promise<Artikel | null> {
  try {
    const html = await holeHtml(url);

    const titelMatch =
      html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i) ??
      html.match(/<title>([^<]+)<\/title>/i);
    let titel = titelMatch ? text(titelMatch[1]).replace(/\s*\|\s*(DEL2|PENNY DEL).*$/i, '') : '';
    // „DEL2 | " steht bei manchen Quellen vorn.
    titel = titel.replace(/^(DEL2|PENNY DEL|NHL)\s*\|\s*/i, '');

    const bildMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i);
    const bild = bildMatch?.[1];

    const datumMatch =
      html.match(/<meta\s+property="article:published_time"\s+content="(\d{4}-\d{2}-\d{2})/i) ??
      html.match(/(\d{2})\.(\d{2})\.(\d{4})/);

    /*
     * Der Text steht im `<article>`-Element. Vorher werden Navigation, Kurzticker
     * und „Spielbericht"-Kästen entfernt — sonst landen Menüeinträge und
     * Ergebniszeilen im Artikel.
     */
    let bereich = html;
    const artStart = html.search(/<article[\s>]/i);
    if (artStart >= 0) {
      const artEnde = html.indexOf('</article>', artStart);
      bereich = artEnde > artStart ? html.slice(artStart, artEnde) : html.slice(artStart);
    }

    // Störende Blöcke entfernen
    bereich = bereich
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<figure[\s\S]*?<\/figure>/gi, ' ')
      .replace(/<aside[\s\S]*?<\/aside>/gi, ' ');

    const absaetze: string[] = [];
    for (const m of bereich.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
      const t = text(m[1]);
      // Filter: zu kurz, oder typische Menü-/Metazeilen
      if (t.length < 60) continue;
      if (/^(Darstellung ändern|Zum Hauptinhalt|Leichte Sprache|Suche|Menü)/i.test(t)) continue;
      if (/^\d+\s*:\s*\d+/.test(t)) continue; // Ergebniszeilen
      if (absaetze.includes(t)) continue;
      absaetze.push(t);
    }

    if (!titel || absaetze.length === 0) return null;

    let datum: string | null = null;
    if (datumMatch) {
      datum = datumMatch[0].includes('-')
        ? datumMatch[0].slice(0, 10)
        : `${datumMatch[3]}-${datumMatch[2]}-${datumMatch[1]}`;
    }

    return {
      titel,
      url,
      datum,
      bild,
      absaetze,
      anreisser: absaetze[0].slice(0, 180),
    };
  } catch {
    return null;
  }
}

/** NHL-Artikel: Inhalt kommt als Blöcke aus der Forge-API. */
async function ladeNhlArtikel(url: string): Promise<Artikel | null> {
  const slug = url.split('/news/')[1]?.split('?')[0]?.replace(/\/$/, '');
  if (!slug) return null;
  try {
    const res = await fetch(
      `https://forge-dapi.d3.nhle.com/v2/content/en-us/stories?tags.slug=news&q=${encodeURIComponent(slug)}`,
      { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) },
    );
    if (!res.ok) return null;
    const d = (await res.json()) as {
      items?: Array<{
        title?: string;
        headline?: string;
        slug?: string;
        summary?: string;
        content?: string;
        image?: { url?: string };
      }>;
    };
    const treffer = (d.items ?? []).find((x) => x.slug === slug) ?? d.items?.[0];
    if (!treffer) return null;

    const roh = String(treffer.content ?? treffer.summary ?? '');
    const absaetze = roh
      .split(/<\/p>|<br\s*\/?>/i)
      .map((x) => text(x))
      .filter((x) => x.length > 40);

    const titel = text(treffer.title ?? treffer.headline ?? '');
    if (!titel) return null;

    return {
      titel,
      url,
      datum: null,
      bild: treffer.image?.url,
      absaetze: absaetze.length ? absaetze : [text(roh)].filter(Boolean),
      anreisser: text(treffer.summary ?? absaetze[0] ?? '').slice(0, 180),
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------- Club-Daten (DEL2) */

export type KaderSpieler = {
  nummer: string;
  name: string;
  position: 'G' | 'D' | 'F' | string;
  nationalitaet: string;
  alter: number | null;
  groesse: number | null;
  gewicht: number | null;
  /** U21 / Import-Kennzeichnung, falls vorhanden. */
  marker?: string;
  /** Pfad zur Spielerseite, z. B. daniel-fiessinger_3092. */
  slug?: string;
  /** Porträtfoto, absolute URL. */
  bild?: string;
};

export type Offizieller = {
  name: string;
  /** Rolle im Verein, z. B. „Headcoach" oder „Geschäftsführer". */
  rolle: string;
  /** Länderkürzel, falls angegeben (GER, SWE, …). */
  nation: string | null;
  /** Absolute Bild-URL. */
  bild: string | null;
};

export type ClubInfo = {
  name: string;
  /** Club-ID auf del-2.org. */
  clubId: number;
  arena: string | null;
  adresse: string | null;
  gegruendet: string | null;
  kader: { torhueter: KaderSpieler[]; verteidiger: KaderSpieler[]; stuermer: KaderSpieler[] };
  /** Trainer, Geschäftsführung und Betreuer aus dem Abschnitt „Offizielle". */
  offizielle: Offizieller[];
  /** Tabellenplatz und Form aus der Vereinstabelle. */
  platz: number | null;
  punkte: number | null;
  spiele: number | null;
  diff: number | null;
};

/**
 * Club-Seite lesen: Kader, Arena, Gründung.
 *
 * Die Seite hat vier Tabellen: Vereinstabelle (5 Zeilen), Torhüter, Verteidiger,
 * Stürmer. Die Kadertabellen sind gleich aufgebaut:
 *   Nr | Spieler | Pos | Nat | Alter | cm | kg [| Marker]
 */
export async function ladeClubInfo(clubId: number): Promise<ClubInfo | null> {
  try {
    const slug = DEL2_CLUB_SLUG[clubId];
    if (!slug) return null;
    const html = await holeHtml(`${DEL2}/clubs/${slug}_${clubId}`);

    const arenaMatch = html.match(/(SPIE\s+Arena[^<]*|Arena\s+Rosenheim)/i);
    const adresseMatch = html.match(/Jahnstraße\s*\d+[^<]*/i);
    const gegruendetMatch = html.match(/Gegründet\s*(\d{4})/i);

    const tabellen = [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)].map((m) => m[1]);

    /*
     * Spielerbilder: In der Kartenansicht steht das Porträt in
     * `<div class="player-card-avatar"><img …></div>`, der Spielerlink folgt im
     * selben Block. Wichtig: nur diesen Block lesen — das nächste <img> ist
     * sonst das Nationalitäten-Fähnchen, und auf dem Handy sähe man statt
     * Gesichtern lauter Flaggen.
     */
    const spielerBilder = new Map<string, string>();
    for (const karte of html.split('<div class="player-card">').slice(1)) {
      /* Karte für Karte lesen: sonst greift der Ausdruck über Kartengrenzen und
         ein Spieler bekommt das Porträt des nächsten. */
      const bild = karte.match(/class="player-card-avatar">\s*<img src="([^"]+)"/)?.[1];
      const slug = karte.match(/href="\/spieler\/([a-z0-9-]+_\d+)"/)?.[1];
      if (!bild || !slug) continue;
      const quelle = bild.startsWith('http') ? bild : `${DEL2}${bild}`;
      if (!quelle.includes('dummy_person') && !quelle.includes('/nations/')) spielerBilder.set(slug, quelle);
    }

    const parseKader = (roh: string): KaderSpieler[] => {
      const liste: KaderSpieler[] = [];
      for (const tr of roh.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
        const z = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
        if (z.length < 6) continue;
        if (!/^\d{1,2}$/.test(z[0])) continue;
        // Name kann doppelt stehen („Daniel Fießinger D. Fießinger") — den langen nehmen.
        const rohName = z[1] ?? '';
        // „Daniel Fießinger D. Fießinger" → „Daniel Fießinger"
        /*
         * „Kevin Norén K. Norén" → „Kevin Norén". Das Muster ist beliebig:
         * Vorname(n) Nachname, gefolgt von Initial + Kurznachname. Das alte
         * Muster griff nur bei einem einzelnen Vornamen.
         */
        const name =
          rohName.replace(/\s+[A-ZÄÖÜ]\.\s*[A-ZÄÖÜ][\wäöüß'-]*\s*$/, '').trim() ||
          rohName;
        // Fallback: der Kurzname kann auch ohne Punkt kommen („Kevin Norén K Norén").
        const ohneKurz = name.replace(/\s+[A-ZÄÖÜ]\s+[A-ZÄÖÜ][\wäöüß'-]*\s*$/, '').trim();
        // Spielerlink aus derselben Zeile ziehen
        const slugMatch = tr.match(/href="\/spieler\/([a-z0-9-]+_\d+)"/);
        liste.push({
          nummer: z[0],
          name: ohneKurz || name,
          slug: slugMatch?.[1],
          position: z[2] ?? '',
          nationalitaet: z[3] ?? '',
          alter: Number(z[4]) || null,
          groesse: Number(z[5]) || null,
          gewicht: Number(z[6]) || null,
          marker: z[7]?.trim() || undefined,
          bild: slugMatch ? spielerBilder.get(slugMatch[1]) : undefined,
        });
      }
      return liste;
    };

    const kader = {
      torhueter: tabellen[1] ? parseKader(tabellen[1]) : [],
      verteidiger: tabellen[2] ? parseKader(tabellen[2]) : [],
      stuermer: tabellen[3] ? parseKader(tabellen[3]) : [],
    };

    /*
     * Abschnitt „Offizielle" (Trainer, Geschäftsführung, Betreuung).
     * Aufbau je Person:
     *   <div class="player-card">
     *     <div class="player-card-avatar"><img src="/media/verantwortliche/70.png" alt="Christoph Sandner"></div>
     *     <div class="player-card-body">
     *       <div class="player-card-name">Christoph <b>Sandner</b></div>
     *       <div class="player-card-meta"><img … alt="GER"><span>Headcoach</span></div>
     *     </div>
     *   </div>
     * Der Abschnitt endet mit der nächsten Sektion.
     */
    const offizielle: Offizieller[] = [];
    const offStart = html.indexOf('id="club-officials"');
    if (offStart >= 0) {
      const offEnde = html.indexOf('id="club-news"', offStart);
      const offHtml = html.slice(offStart, offEnde > offStart ? offEnde : offStart + 40_000);
      for (const teil of offHtml.split('<div class="player-card">').slice(1)) {
        const nameRoh = teil.match(/class="player-card-name">([\s\S]*?)<\/div>/)?.[1];
        if (!nameRoh) continue;
        const metaRoh = teil.match(/class="player-card-meta">([\s\S]*?)<\/div>/)?.[1] ?? '';
        const bildRoh = teil.match(/<img src="([^"]+)"[^>]*alt="/)?.[1];
        const nation = metaRoh.match(/alt="([A-Z]{2,3})"/)?.[1] ?? null;
        const rolle = text(metaRoh.replace(/<img[^>]*>/g, '')).trim();
        if (!rolle) continue;
        offizielle.push({
          name: text(nameRoh),
          rolle,
          nation,
          bild: bildRoh ? (bildRoh.startsWith('http') ? bildRoh : `${DEL2}${bildRoh}`) : null,
        });
      }
    }

    // Eigene Zeile aus der Vereinstabelle
    let platz: number | null = null;
    let punkte: number | null = null;
    let spiele: number | null = null;
    let diff: number | null = null;
    if (tabellen[0]) {
      for (const tr of tabellen[0].match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) ?? []) {
        const z = [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((m) => text(m[1]));
        if (!/^\d+$/.test(z[0] ?? '')) continue;
        if (!/rosenheim|starbull/i.test(z[1] ?? '')) continue;
        platz = Number(z[0]);
        spiele = Number(z[2]) || null;
        diff = Number(String(z[3] ?? '').replace(/[^\d-]/g, '')) || null;
        punkte = Number(z[4]) || null;
      }
    }

    return {
      name: 'Starbulls Rosenheim',
      clubId,
      arena: arenaMatch
        ? text(arenaMatch[1]).split(/Jahnstraße|derzeit nicht/i)[0].trim()
        : null,
      adresse: adresseMatch ? text(adresseMatch[0]) : null,
      gegruendet: gegruendetMatch ? gegruendetMatch[1] : null,
      kader,
      offizielle,
      platz,
      punkte,
      spiele,
      diff,
    };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------ Spieler-Detailseite */

export type SpielerInfo = {
  name: string;
  nummer: string;
  position: string;
  nation: string | null;
  /** Flagge zur Nationalität (absolute URL). */
  nationFlagge: string | null;
  club: string | null;
  clubLogo: string | null;
  geburtstag: string | null;
  geburtsort: string | null;
  groesse: number | null;
  gewicht: number | null;
  alter: number | null;
  /** Fanghand bei Torhütern. */
  fanghand: string | null;
  vertrag: string | null;
  foto: string | null;
  /** Überschrift der Saisonkacheln, z. B. „2026-2027 · Hauptrunde". */
  saisonLabel: string | null;
  /** Kacheln der laufenden Saison: Spiele, Siege, GAA, SV%, Shutouts, Minuten. */
  saisonWerte: Array<{ label: string; wert: string }>;
  /** Die letzten fünf Einsätze mit Ergebnis und Spiel-Link. */
  letzte: Array<{
    spielId: string | null;
    datum: string;
    gegner: string;
    heim: boolean;
    ergebnis: string;
    art: 'S' | 'N' | 'U';
    werte: Array<{ label: string; wert: string }>;
  }>;
  /** Statistik je Spiel: Datum, Gegner, Werte. */
  spiele: Array<{ datum: string; gegner: string; heim: boolean; werte: string[] }>;
  /** Kopfzeile der Spieltabelle. */
  spalten: string[];
  /** Saisonhistorie in der DEL2: Saison, Runde, Club, Werte. */
  saisonen: Array<{ saison: string; runde?: string; club: string; werte: string[] }>;
  saisonSpalten: string[];
  /** Kompletter Werdegang (eliteprospects): stationenweise mit Liga und Werten. */
  karriere: { spalten: string[]; zeilen: string[][] };
  /** Meldungen zu diesem Spieler. */
  news: News[];
};

/**
 * Spieler-Detailseite lesen.
 *
 * Die Seite hat drei Tabellen: die laufende Saison Spiel für Spiel (mit Gegner),
 * die Saisonhistorie und die Karriere. Kopfzeile mit Position, Fanghand und
 * Vertrag steht im Text.
 */
export async function ladeSpielerInfo(slug: string): Promise<SpielerInfo | null> {
  try {
    const html = await holeHtml(`${DEL2}/spieler/${slug}`);

    /*
     * Kopfbereich: <section class="teamHeader …"> mit Foto, Nummer, Verein,
     * Positions- und Nationalitäten-Badge sowie einer Kachelreihe
     * (Alter, Geburtsort, Größe, Gewicht, Fanghand).
     */
    const kopfStart = html.indexOf('teamHeader');
    const kopf = kopfStart >= 0 ? html.slice(kopfStart, kopfStart + 12_000) : html;

    const vorname = text(kopf.match(/class="d-block fs-4 fw-light">([\s\S]{1,60}?)<\/span>/)?.[1] ?? '');
    const nachname = text(kopf.match(/class="display-6 fw-bold">([\s\S]{1,60}?)<\/span>/)?.[1] ?? '');
    const name = [vorname, nachname].filter(Boolean).join(' ') || text(html.match(/<h1[^>]*>([\s\S]{0,200}?)<\/h1>/i)?.[1] ?? '');
    if (!name) return null;

    const nummer = kopf.match(/#(\d{1,2})\s*<\/span>/)?.[1] ?? '';
    const halt = kopf.match(/<h1[^>]*>[\s\S]*?<\/h1>([\s\S]{0,900}?)<\/div>/)?.[1] ?? '';
    const position = text(halt.match(/class="badge rounded-pill[^"]*"[^>]*>([^<]{3,60})<\/span>/)?.[1] ?? '');
    const nationBild = halt.match(/<img src="(\/assets\/img\/nations\/[a-z]+\.png)"[^>]*>\s*([A-Z]{2,3})/i);
    const nation = nationBild?.[2] ?? null;
    const nationFlagge = nationBild ? `${DEL2}${nationBild[1]}` : null;
    const clubName = text(kopf.match(/class="bg-white rounded-circle p-1 d-lg-none"[^>]*>\s*([^<]{3,60})</)?.[1] ?? '');
    const clubLogo = kopf.match(/<img[^>]*alt="Teamlogo"[^>]*src="([^"]+)"/i)?.[1]
      ?? kopf.match(/<img[^>]*src="([^"]+)"[^>]*alt="Teamlogo"/i)?.[1]
      ?? null;

    /** Kacheln „Label über Wert" aus einem Ausschnitt lesen. */
    const kacheln = (ausschnitt: string): Array<{ label: string; wert: string }> => {
      const liste: Array<{ label: string; wert: string }> = [];
      const muster = /<div class="small[^"]*text-uppercase[^"]*"[^>]*>([^<]{2,40})<\/div>\s*<div class="fw-bold[^"]*"[^>]*>([\s\S]{1,80}?)<\/div>/gi;
      for (const m of ausschnitt.matchAll(muster)) {
        const label = text(m[1]);
        const wert = text(m[2].replace(/<span[^>]*>([\s\S]*?)<\/span>/i, ''));
        if (label && wert) liste.push({ label, wert });
      }
      return liste;
    };
    const kopfWerte = kacheln(kopf);
    const wertVon = (label: string) => kopfWerte.find((k) => k.label.toLowerCase().startsWith(label.toLowerCase()))?.wert ?? null;

    const gebTag = kopf.match(/\((\d{2})\.(\d{2})\.(\d{4})\)/);
    const geburtstag = gebTag ? `${gebTag[3]}-${gebTag[2]}-${gebTag[1]}` : null;
    const geburtsort = wertVon('Geburtsort');
    const groesseRoh = wertVon('Gr');
    const gewichtRoh = wertVon('Gewicht');
    const fanghand = wertVon('Fanghand');
    const alter = wertVon('Alter')?.match(/^(\d{1,2})/)?.[1];

    const vertragRoh = html.match(/Vertrag[^<]{0,60}?(\d{2}\.\d{2}\.\d{4}|20\d{2})/i)?.[1];
    const vertrag = vertragRoh && /^(20[2-4]\d|\d{2}\.\d{2}\.20[2-4]\d)$/.test(vertragRoh) ? vertragRoh : null;
    const foto = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)?.[1] ?? null;

    /* Saisonkacheln: „2026-2027 · Hauptrunde" mit Werten wie Spiele/Siege/GAA/SV%. */
    const saisonLabel = text(html.match(/game-sidebar-card-heading[^>]*>\s*<span class="flex-fill">([^<]{4,40})<\/span>/)?.[1] ?? '');
    const saisonWerte = [...html.matchAll(
      /<div class="fs-3 fw-bold lh-1">([^<]{1,10})<\/div>\s*<div class="small fw-bold text-uppercase[^"]*">([^<]{2,20})<\/div>/g,
    )].slice(0, 8).map((m) => ({ wert: text(m[1]), label: text(m[2]) }));

    /* Letzte fünf Spiele mit Ergebnis und Link. */
    const letzteBlock = html.slice(html.indexOf('Letzte 5 Spiele'), html.indexOf('id="playerround"'));
    const letzte = [...letzteBlock.matchAll(
      /<a href="\/spiel\/([a-z0-9-]+_(\d+))"[^>]*>([\s\S]{0,2500}?)<\/a>/gi,
    )].map((m) => {
      const inhalt = m[3];
      const art = /bg-success"[^>]*>\s*S/.test(inhalt) ? 'S' : /bg-danger"[^>]*>\s*N/.test(inhalt) ? 'N' : 'U';
      const gegner = text(inhalt.match(/class="d-block text-truncate">([^<]{2,40})<\/span>/)?.[1] ?? '');
      const datumRoh = inhalt.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      const ergebnis = text(inhalt.match(/bg-light border rounded fw-bold[^"]*">([^<]{3,10})<\/span>/)?.[1] ?? '');
      const werte = [...inhalt.matchAll(/<div class="fw-bold">([^<]{1,12})<\/div>\s*<div class="small text-muted">([^<]{1,12})<\/div>/g)]
        .map((w) => ({ wert: text(w[1]), label: text(w[2]) }));
      return {
        spielId: m[2],
        datum: datumRoh ? `${datumRoh[3]}-${datumRoh[2]}-${datumRoh[1]}` : '',
        gegner,
        heim: !gegner.startsWith('@'),
        ergebnis,
        art: art as 'S' | 'N' | 'U',
        werte,
      };
    }).filter((s) => s.datum);

    const tabellen = [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)].map((m) => m[1]);

    /** Tabelle mit Kopfzeile lesen. */
    const liesTabelle = (roh: string): { spalten: string[]; zeilen: string[][] } => {
      const zeilen = [...roh.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) =>
        [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1])),
      );
      if (!zeilen.length) return { spalten: [], zeilen: [] };
      return { spalten: zeilen[0], zeilen: zeilen.slice(1).filter((z) => z.length > 1) };
    };

    // Tabelle 1: laufende Saison Spiel für Spiel
    const spielTabelle = tabellen[0] ? liesTabelle(tabellen[0]) : { spalten: [], zeilen: [] };
    const spiele = spielTabelle.zeilen
      .filter((z) => /^\d{2}\.\d{2}\.\d{4}$/.test(z[0] ?? ''))
      .map((z) => {
        const gegner = z[1] ?? '';
        const heim = !gegner.startsWith('@');
        const dm = z[0].match(/(\d{2})\.(\d{2})\.(\d{4})/);
        return {
          datum: dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : z[0],
          gegner: gegner.replace(/^[@vs\.]+\s*/i, '').replace(/\s+[A-Z]{3}$/, '').trim(),
          heim,
          werte: z.slice(2),
        };
      });

    // Tabelle 2: DEL2-Karriere (Saison, Runde, Club, …)
    const saisonTabelle = tabellen[1] ? liesTabelle(tabellen[1]) : { spalten: [], zeilen: [] };
    const saisonen = saisonTabelle.zeilen
      .filter((z) => /^\d{4}-\d{4}$/.test(z[0] ?? ''))
      .map((z) => ({ saison: z[0], runde: z[1] ?? '', club: z[2] ?? '', werte: z.slice(3) }));

    /*
     * Tabelle 3: kompletter Werdegang (eliteprospects). Spalten je nach Position
     * unterschiedlich, deshalb unverändert durchreichen.
     */
    const karriereTabelle = tabellen[2] ? liesTabelle(tabellen[2]) : { spalten: [], zeilen: [] };

    /* News zum Spieler. */
    const newsStart = html.indexOf('id="player-news"');
    const newsBlock = newsStart >= 0 ? html.slice(newsStart, newsStart + 20_000) : '';
    const news: News[] = [];
    const gesehen = new Set<string>();
    for (const m of newsBlock.matchAll(/href="(\/news\/[a-z0-9-]+_\d+)"/gi)) {
      if (gesehen.has(m[1])) continue;
      gesehen.add(m[1]);
      const umgebung = newsBlock.slice(m.index ?? 0, (m.index ?? 0) + 900);
      const titel = text(umgebung.match(/<h[34][^>]*>([\s\S]{5,160}?)<\/h[34]>/i)?.[1] ?? '');
      if (!titel) continue;
      const bild = umgebung.match(/src="(\/media\/news\/[^"]+\.(?:jpg|jpeg|png|webp))"/i)?.[1];
      const iso = umgebung.match(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})"/i)?.[1] ?? null;
      news.push({
        titel,
        url: `${DEL2}${m[1]}`,
        datum: iso,
        bild: bild ? `${DEL2}${bild}` : undefined,
      });
      if (news.length >= 5) break;
    }

    return {
      name,
      nummer,
      position,
      nation,
      nationFlagge,
      club: clubName || null,
      clubLogo,
      geburtstag,
      geburtsort,
      alter: alter ? Number(alter) : null,
      groesse: groesseRoh ? Number(groesseRoh.replace(/[^\d]/g, '')) || null : null,
      gewicht: gewichtRoh ? Number(gewichtRoh.replace(/[^\d]/g, '')) || null : null,
      fanghand,
      vertrag,
      foto,
      saisonLabel: saisonLabel || null,
      saisonWerte,
      letzte,
      spiele,
      spalten: spielTabelle.spalten.slice(2),
      saisonen,
      saisonSpalten: saisonTabelle.spalten.slice(3),
      karriere: { spalten: karriereTabelle.spalten, zeilen: karriereTabelle.zeilen },
      news,
    };
  } catch {
    return null;
  }
}
