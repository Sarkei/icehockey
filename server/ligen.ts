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
export const DEL2_CLUBS: Record<string, number> = {
  'Starbulls Rosenheim': 44,
  'Eisbären Regensburg': 16,
  'Dresdner Eislöwen': 3,
  'Blue Devils Weiden': 212,
  'Düsseldorfer EG': 213,
  'Bietigheim Steelers': 14,
  'EC Kassel Huskies': 1,
  'EV Landshut': 115,
  'Lausitzer Füchse': 20,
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
 * Spiele von del-2.org.
 *
 * Die Spielkarten tragen alles im `aria-label`:
 *   „Eisbären Regensburg 2 zu 4 Starbulls Rosenheim, Beendet"
 */
export async function del2Spiele(pfad = '/live/'): Promise<Spiel[]> {
  const html = await holeHtml(`${DEL2}${pfad}`);
  const spiele: Spiel[] = [];
  const gesehen = new Set<string>();

  for (const m of html.matchAll(
    /<a[^>]*href="\/spiel\/([a-z0-9-]+)_(\d+)"[^>]*aria-label="([^"]*)"[\s\S]{0,1200}?<\/a>/gi,
  )) {
    const [, slug, id, label] = m;
    if (gesehen.has(id)) continue;
    gesehen.add(id);

    const t = label.match(/^(.+?)\s+(\d+|-)\s+zu\s+(\d+|-)\s+(.+?),\s*(.+)$/);
    if (!t) continue;
    const [, heimName, hTor, gTor, gastName, status] = t;
    const heimTore = hTor === '-' ? null : Number(hTor);
    const gastTore = gTor === '-' ? null : Number(gTor);
    const kuerzel = [...m[0].matchAll(/<span class="fw-bold">([A-ZÄÖÜ]{2,4})<\/span>/g)].map((x) => x[1]);
    const logos = [...m[0].matchAll(/src="(https:\/\/assets\.holema\.de\/core\/image\/[A-Z0-9]+)"/g)].map((x) => x[1]);
    const beendet = /Beendet/i.test(status);
    const live = !beendet && heimTore != null && gastTore != null;
    const zeitMatch = status.match(/(\d{2})\.(\d{2})\.\s*(\d{2}:\d{2})?\s*Uhr/);

    spiele.push({
      id,
      datum: zeitMatch ? datumKurz(`${zeitMatch[1]}.${zeitMatch[2]}`) : null,
      zeit: zeitMatch?.[3] ?? null,
      heim: { name: text(heimName), kurz: kuerzel[0] ?? '', logo: logos[0] },
      gast: { name: text(gastName), kurz: kuerzel[1] ?? '', logo: logos[1] },
      heimTore,
      gastTore,
      live,
      beendet,
      spieltag: null,
    });
  }
  return spiele;
}

export async function del2News(club?: number, limit = 12): Promise<News[]> {
  const html = await holeHtml(club ? `${DEL2}/news/?club=${club}` : `${DEL2}/news`);

  // Vereine ohne eigene Meldungen: auf Liga-News zurückfallen.
  if (club && /Keine News gefunden/i.test(html)) {
    const alle = await del2News(undefined, 40);
    const vereinName = Object.entries(DEL2_CLUBS).find(([, id]) => id === club)?.[0] ?? '';
    const wort = vereinName.split(' ')[0].toLowerCase();
    const passend = wort ? alle.filter((n) => n.titel.toLowerCase().includes(wort)) : [];
    return (passend.length ? passend : alle.slice(0, limit)).slice(0, limit);
  }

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
      ?? umgebung.match(/src="(https:\/\/www\.del-2\.org\/media\/news\/[^"]+)"/i)?.[1];
    const datum = umgebung.match(/(\d{2})\.(\d{2})\.(\d{4})/);

    eintraege.set(url, {
      titel,
      url: `${DEL2}${url}`,
      datum: datum ? `${datum[3]}-${datum[2]}-${datum[1]}` : null,
      bild: bild ? (bild.startsWith('http') ? bild : `${DEL2}${bild}`) : undefined,
    });
    if (eintraege.size >= limit) break;
  }
  return [...eintraege.values()];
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

export async function delSpiele(): Promise<Spiel[]> {
  const html = await holeHtml(`${DEL}/spiele`);
  const tab = html.match(/<table[^>]*>([\s\S]*?)<\/table>/i);
  if (!tab) return [];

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
  return spiele;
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

export async function nhlSpiele(): Promise<Spiel[]> {
  // Heute und morgen — mehr braucht die Übersicht nicht.
  const tage = [0, 1].map((i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d.toISOString().slice(0, 10);
  });

  const spiele: Spiel[] = [];
  for (const tag of tage) {
    try {
      const res = await fetch(`${NHL}/v1/score/${tag}`, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) continue;
      const d = (await res.json()) as {
        games?: Array<{
          id?: number;
          gameState?: string;
          startTimeUTC?: string;
          homeTeam?: { abbrev?: string; commonName?: NhlTeam; score?: number };
          awayTeam?: { abbrev?: string; commonName?: NhlTeam; score?: number };
        }>;
      };
      for (const g of d.games ?? []) {
        const heimAbk = g.homeTeam?.abbrev ?? '';
        const gastAbk = g.awayTeam?.abbrev ?? '';
        const zustand = String(g.gameState ?? '');
        const beendet = /OFF|FINAL/i.test(zustand);
        const live = /LIVE|CRIT/i.test(zustand);
        spiele.push({
          id: `nhl_${g.id ?? `${tag}_${heimAbk}`}`,
          datum: tag,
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
          live,
          beendet,
          spieltag: null,
        });
      }
    } catch {
      /* nächster Tag */
    }
  }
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
