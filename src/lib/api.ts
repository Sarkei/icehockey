/** Zugriff auf die API und das Konto. */

export type Liga = 'del2' | 'del' | 'nhl';

export type Team = { name: string; kurz: string; logo?: string };

/**
 * Die Partien eines Spieltags, wie sie die Tabelle mitliefert — für den Block
 * „Spieltag" unter der Live-Tabelle. Tim: an Spieltagen soll man in der Tabelle
 * alle Spiele des Tages sehen, nicht nur die eigenen Zeilen.
 */
export type SpieltagBlock = {
  nummer: number | null;
  spiele: Array<{
    id: string;
    zeit: string | null;
    heim: string;
    gast: string;
    heimKurz: string;
    gastKurz: string;
    heimLogo: string | null;
    gastLogo: string | null;
    heimTore: number | null;
    gastTore: number | null;
    live: boolean;
    beendet: boolean;
  }>;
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
  livePunkte?: number;
  liveRang?: number;
  /** Spielt der Verein gerade? Marke und Zuwachs kommen aus derselben Rechnung wie im Widget. */
  live?: boolean;
  /** Stand aus Sicht des Vereins, z. B. „2:1“. */
  stand?: string | null;
  lage?: 'fuehrt' | 'zurueck' | 'gleich' | null;
  /** Punkte, die die laufende Partie gerade einbringt (0 oder 3). */
  zuwachs?: number;
  /**
   * Marke des Vereins: `live` in der laufenden Partie, `bald` ab einer Stunde
   * vor dem eigenen Anpfiff, `keine` ohne Spiel an diesem Tag. Marke und
   * Zuwachsspalte hängen daran — nicht am Liga-Fenster.
   */
  marke?: 'live' | 'bald' | 'keine';
  /** Steht der Verein an diesem Spieltag im Plan? */
  spieltHeute?: boolean;
  /** Anpfiff der heutigen Partie, z. B. „19:30". */
  anpfiff?: string | null;
  /** Saisonzone (nur DEL2) — kommt aus derselben Regel wie das Widget. */
  zone?: 'heimrecht' | 'playoffs' | 'pre' | 'playdown' | null;
  /**
   * Punkte der heutigen Partie — auch nach dem Abpfiff. `zuwachs` ist die
   * Verschiebung gegenüber der Basistabelle und nach dem Spiel wieder 0.
   */
  punkteHeute?: number;
  /** Ergebnis der heutigen Partie aus Sicht des Vereins („3:2"), leer wenn spielfrei. */
  ergebnis?: string;
  /** S / N / U der heutigen Partie — leer, solange sie läuft. */
  zeichen?: 'S' | 'N' | 'U' | '';
  /** Heutige Partie ist beendet. */
  beendet?: boolean;
  /** Platzänderung gegenüber dem Stand vor dem Spieltag (+ aufgestiegen). */
  plaetze?: number;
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
  drittel?: Array<{ heim: number; gast: number }>;
};

/**
 * Drittel, Spieluhr und Torschüsse einer laufenden Partie.
 *
 * `uhrSekunden` gilt zum Zeitpunkt `abgerufen`; die Anzeige zählt von dort
 * selbst weiter. `null` heißt: die Quelle liefert diesen Wert nicht (DEL2
 * veröffentlicht Torschüsse erst im Spielbericht).
 */
export type LiveStand = {
  drittel: number | null;
  uhrSekunden: number | null;
  /** Drittelpause — die Uhr steht. */
  pause: boolean;
  dauerSekunden: number | null;
  schuesseHeim: number | null;
  schuesseGast: number | null;
  /**
   * Wer gerade in Überzahl spielt („heim"/„gast"), solange eine Strafe läuft —
   * aus dem Spielverlauf der Spielseite. `null` heißt: 4 gegen 4, Pause oder
   * die Quelle liefert die Strafen nicht (NHL).
   */
  ueberzahl: 'heim' | 'gast' | null;
  /** Restsekunden der laufenden Überzahl. */
  ueberzahlSekunden: number | null;
  abgerufen: string;
};

export type SpielTor = {
  zeit: string;
  heim: number;
  gast: number;
  schuetzeNr: string | null;
  schuetze: string | null;
  assists: string[];
  situation: string | null;
};

export type SpielStrafe = {
  zeit: string;
  minuten: number | null;
  grund: string | null;
  spielerNr: string | null;
  spieler: string | null;
  art: string | null;
};

export type SpielDrittelWerte = {
  abschnitt: string;
  heimTore: number | null;
  gastTore: number | null;
  heimSchuesse: number | null;
  gastSchuesse: number | null;
  heimStrafen: number | null;
  gastStrafen: number | null;
};

/**
 * Eine Zeile der Spielerstats (Boxscore). Felder, die es für die Position
 * nicht gibt, sind `null` — Torhüter haben etwa keine Tore, Feldspieler keine
 * Fangquote.
 */
export type SpielerStatZeile = {
  nummer: string;
  name: string;
  slug: string | null;
  position: string | null;
  tore: number | null;
  assists: number | null;
  punkte: number | null;
  plusMinus: number | null;
  bullysGewonnen: number | null;
  bullysVerloren: number | null;
  schuesse: number | null;
  eiszeit: string | null;
  wechsel: number | null;
  strafminuten: number | null;
  gehalten: number | null;
  gegentore: number | null;
  fangquote: string | null;
  schuesseGegen: number | null;
};

export type SpielDetail = {
  id: string;
  datum: string | null;
  zeit: string | null;
  /** Statuszeile des Spielkopfs: „2. Drittel (30:57)", „Spiel beendet". */
  status: string | null;
  heim: string;
  gast: string;
  heimKurz: string | null;
  gastKurz: string | null;
  heimTore: number | null;
  gastTore: number | null;
  beendet: boolean;
  live: boolean;
  spieltag: number | null;
  arena: string | null;
  zuschauer: number | null;
  drittel: Array<{ heim: number | null; gast: number | null }>;
  tore: SpielTor[];
  strafen: SpielStrafe[];
  topSpieler: Array<{ nummer: string; name: string; tore: number; assists: number; punkte: number }>;
  drittelWerte: SpielDrittelWerte[];
  teamStats: Array<{ label: string; heim: string; gast: string }>;
  berichtTitel: string | null;
  berichtText: string | null;
  bilder: string[];
  /** Videos zum Spiel (DEL-2.TV: Highlights und Pressekonferenz). */
  videos: Array<{ id: string; titel: string; bild: string }>;
  /** Aufstellung (leer, solange der Verein sie nicht veröffentlicht hat). */
  lineup?: Array<{
    team: string;
    reihen: Array<{ label: string; spieler: Array<{ nummer: string; name: string; position: string }> }>;
  }>;
  /** Spielerstatistiken aus dem Boxscore, je Team getrennt. */
  spielerstats?: Array<{
    team: 'heim' | 'gast';
    feld: SpielerStatZeile[];
    torhueter: SpielerStatZeile[];
  }>;
  /**
   * Vollständiger Spielverlauf mit Teamzuordnung, jüngstes Ereignis zuerst.
   * Kommt aus der Timeline-Seite — dort steht auch, welches Team betroffen ist.
   */
  verlauf?: Array<{
    art: 'tor' | 'strafe';
    zeit: string;
    team: 'heim' | 'gast';
    teamKurz: string | null;
    heim: number | null;
    gast: number | null;
    spielerNr: string | null;
    spieler: string | null;
    assists: string[];
    situation: string | null;
    minuten: number | null;
    grund: string | null;
  }>;
};

export type News = { titel: string; url: string; datum: string | null; bild?: string; anreisser?: string };

export type KaderSpieler = {
  nummer: string;
  name: string;
  position: string;
  nationalitaet: string;
  alter: number | null;
  groesse: number | null;
  gewicht: number | null;
  marker?: string;
  slug?: string;
  /** Porträtfoto, absolute URL. */
  bild?: string;
};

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
  spiele: Array<{ datum: string; gegner: string; heim: boolean; werte: string[] }>;
  spalten: string[];
  saisonen: Array<{ saison: string; runde?: string; club: string; werte: string[] }>;
  saisonSpalten: string[];
  /** Kompletter Werdegang: Stationen mit Liga und Werten. */
  karriere: { spalten: string[]; zeilen: string[][] };
  news: News[];
};

export type Offizieller = {
  name: string;
  /** Rolle im Verein, z. B. „Headcoach". */
  rolle: string;
  nation: string | null;
  bild: string | null;
};

export type TrainerInfo = {
  name: string;
  titel: string | null;
  /** Einleitung des Wikipedia-Artikels: Werdegang und aktuelle Station. */
  text: string | null;
  url: string | null;
  bild: string | null;
  quelle: string;
};

export type ClubInfo = {
  name: string;
  arena: string | null;
  adresse: string | null;
  gegruendet: string | null;
  kader: { torhueter: KaderSpieler[]; verteidiger: KaderSpieler[]; stuermer: KaderSpieler[] };
  /** Trainer, Geschäftsführung, Betreuer — aus dem Abschnitt „Offizielle". */
  offizielle?: Offizieller[];
  platz: number | null;
  punkte: number | null;
  spiele: number | null;
  diff: number | null;
};

export type Artikel = {
  titel: string;
  url: string;
  datum: string | null;
  bild?: string;
  absaetze: string[];
  anreisser: string;
};

export type Konto = {
  id: number;
  email: string;
  name: string;
  liga: Liga;
  verein_name: string;
  verein_id: number | null;
  push_aktiv: boolean;
  kalender_heimspiele_nur: boolean;
  kalender_ergebnis_im_titel: boolean;
  kalender_erinnerung_minuten: number;
};

/**
 * Kalender-Abo des Kontos.
 *
 * `url` ist die Adresse, die im Handy-Kalender als „Kalender abonnieren"
 * eingetragen wird; `webcal` dieselbe Adresse im Schema, das iOS und Android
 * direkt an den Kalender weiterreichen.
 */
export type KalenderAbo = {
  verein: string;
  liga: string;
  token: string;
  url: string;
  webcal: string;
  optionen: {
    heimspieleNur: boolean;
    ergebnisImTitel: boolean;
    erinnerungMinuten: number;
  };
};

const TOKEN_KEY = 'icehockey.token';

export function holeToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setzeToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

/*
 * Fehler mit Statuscode. Der Status ist die einzige verlässliche Auskunft
 * darüber, *warum* eine Anfrage scheitert — der Text daneben ist Anzeige.
 * Vorher riet die App am deutschen Satz ("Bitte anmelden.") herum und hielt
 * eine abgelehnte Sitzung für einen Serverausfall.
 */
export class ApiFehler extends Error {
  readonly status: number;

  constructor(nachricht: string, status: number) {
    super(nachricht);
    this.name = 'ApiFehler';
    this.status = status;
  }

  /** Sitzung abgelehnt: Token weg, Anmeldemaske zeigen. */
  get istAbmeldung(): boolean {
    return this.status === 401;
  }
}

async function anfrage<T>(pfad: string, opts: RequestInit = {}): Promise<T> {
  const token = holeToken();
  let res: Response;
  try {
    res = await fetch(pfad, {
      ...opts,
      headers: {
        Accept: 'application/json',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers ?? {}),
      },
    });
  } catch {
    throw new ApiFehler('Server nicht erreichbar. Verbindung prüfen.', 0);
  }
  const text = await res.text();
  let daten: unknown = null;
  try {
    daten = text ? JSON.parse(text) : null;
  } catch {
    daten = null;
  }
  if (!res.ok) {
    const fehler =
      daten && typeof daten === 'object' && 'fehler' in daten
        ? String((daten as { fehler: string }).fehler)
        : `HTTP ${res.status}`;
    throw new ApiFehler(fehler, res.status);
  }
  return daten as T;
}

export const api = {
  tabelle: (liga: Liga, live = false) =>
    anfrage<{
      zeilen: TabellenZeile[];
      stand: number;
      /** Zeitpunkt dieser Rechnung (Serverzeit) — der Live-Fuß zählt damit sichtbar mit. */
      berechnet?: number;
      liveBerechnet: boolean;
      ligaLive?: boolean;
      ligaFenster?: boolean;
      /** Partien des heutigen Spieltags — nur im Spieltag-Fenster gefüllt. */
      spieltag?: SpieltagBlock | null;
    }>(`/api/${liga}/tabelle${live ? '?live=1' : ''}`),
  spiele: (liga: Liga, nurLive = false, verein?: string, seit?: number) => {
    const p = new URLSearchParams();
    if (nurLive) p.set('live', '1');
    if (verein) p.set('verein', verein);
    /*
     * `seit` ist der zuletzt gesehene Stand. Der Server antwortet dann nur mit
     * `unveraendert: true`, solange er nichts Neues hat — bei 364 Spielen im
     * Saisonplan spart das bei jedem Takt den kompletten Datensatz.
     */
    if (seit) p.set('seit', String(seit));
    const qs = p.toString();
    return anfrage<{ spiele: Spiel[]; stand: number; unveraendert?: boolean }>(
      `/api/${liga}/spiele${qs ? `?${qs}` : ''}`,
    );
  },
  /**
   * Live-Stand einer laufenden Partie: Drittel, Uhr, Torschüsse.
   * Antwortet mit `stand: null`, wenn das Spiel nicht (mehr) läuft.
   */
  liveStand: (liga: Liga, id: string) =>
    anfrage<{ live: boolean; stand: LiveStand | null }>(
      `/api/${liga}/live/${encodeURIComponent(id)}`,
    ),
  /**
   * Spiel-Detail. `liga` bestimmt die Route: DEL2 hat eine eigene Unterseite mit
   * Aufstellung und Toren, DEL und NHL werden aus dem Spielplan bedient.
   */
  spielDetail: (id: string, heim: string, gast: string, live = false, liga: Liga = 'del2') => {
    const p = new URLSearchParams({ heim, gast });
    if (live) p.set('live', '1');
    return anfrage<SpielDetail>(`/api/${liga}/spiel/${encodeURIComponent(id)}?${p.toString()}`);
  },
  /**
   * Großes Spielerfoto (200 × 266 statt 100 × 133). Das Bild vom Spielerbogen
   * ist in der Kaderansicht unscharf.
   */
  spielerFoto: (slug: string) =>
    anfrage<{ url: string | null }>(`/api/del2/spielerfoto/${encodeURIComponent(slug)}`),
  /**
   * Meldungen. Mit `clubId` nur Nachrichten des Vereins (nur DEL2 — die anderen
   * Quellen liefern keine Vereinsfilterung), sonst der Liga-Mix.
   */
  news: (liga: Liga, clubId?: number) =>
    anfrage<{ news: News[]; stand: number; gefiltert?: boolean }>(
      `/api/${liga}/news${clubId ? `?club=${clubId}` : ''}`,
    ),
  artikel: (liga: Liga, url: string) =>
    anfrage<Artikel>(`/api/${liga}/artikel?url=${encodeURIComponent(url)}`),
  health: () => anfrage<{ ok: boolean }>('/api/health'),
  club: (liga: Liga, clubId: number) => anfrage<ClubInfo | null>(`/api/${liga}/club/${clubId}`),
  spieler: (slug: string) => anfrage<SpielerInfo | null>(`/api/del2/spieler/${encodeURIComponent(slug)}`),
  /** Werdegang eines Trainers (Wikipedia). `null`, wenn kein Artikel existiert. */
  trainer: (name: string) => anfrage<TrainerInfo | null>(`/api/trainer?name=${encodeURIComponent(name)}`),

  registrieren: (email: string, passwort: string, name: string) =>
    anfrage<{ token: string; konto: Konto }>('/api/konto/registrieren', {
      method: 'POST',
      body: JSON.stringify({ email, passwort, name }),
    }),
  anmelden: (email: string, passwort: string) =>
    anfrage<{ token: string; konto: Konto }>('/api/konto/anmelden', {
      method: 'POST',
      body: JSON.stringify({ email, passwort }),
    }),
  /** Reset-Link anfordern. Die Antwort verrät bewusst nicht, ob es das Konto gibt. */
  passwortVergessen: (email: string) =>
    anfrage<{ ok: boolean; meldung: string }>('/api/konto/passwort-vergessen', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  /** Ist der Link aus der Mail noch gültig? */
  passwortResetPruefen: (token: string) =>
    anfrage<{ gueltig: boolean }>(
      `/api/konto/passwort-reset/pruefen?token=${encodeURIComponent(token)}`,
    ),
  /** Neues Passwort setzen; der Link gilt einmal. */
  passwortReset: (token: string, passwort: string) =>
    anfrage<{ ok: boolean }>('/api/konto/passwort-reset', {
      method: 'POST',
      body: JSON.stringify({ token, passwort }),
    }),
  ich: () => anfrage<{ konto: Konto }>('/api/konto/ich'),
  speichern: (teil: Partial<Record<string, unknown>>) =>
    anfrage<{ konto: Konto }>('/api/konto/ich', {
      method: 'PATCH',
      body: JSON.stringify(teil),
    }),
  /** Kalender-Abo lesen (legt beim ersten Aufruf das Geheimnis an). */
  kalender: () => anfrage<{ kalender: KalenderAbo }>('/api/kalender/ich'),
  /** Abo-Adresse erneuern — der alte Link wird damit ungültig. */
  kalenderNeu: () => anfrage<{ url: string; webcal: string }>('/api/kalender/ich/neu', { method: 'POST' }),

  /** Kopplungscode für ein Android-Widget (zehn Minuten gültig). */
  widgetKopplung: () =>
    anfrage<{ code: string; gueltigBis: string }>('/api/widget/kopplung', { method: 'POST' }),
  /** Gekoppelte Geräte — Token selbst sind nicht abrufbar, nur Namen. */
  widgetGeraete: () =>
    anfrage<{ geraete: Array<{ id: number; geraet: string; zuletzt: string }> }>('/api/widget/geraete'),
  widgetTrennen: (id: number) =>
    anfrage<{ ok: boolean }>(`/api/widget/geraete/${id}`, { method: 'DELETE' }),
};

/* ---------------------------------------------------------- Liga-Auswahl */

export const LIGA_LABEL: Record<Liga, string> = {
  del2: 'DEL2',
  del: 'PENNY DEL',
  nhl: 'NHL',
};

/** Vereine je Liga für das Dropdown. */
export const VEREINE: Record<Liga, Array<{ name: string; id?: number }>> = {
  del2: [
    { name: 'Starbulls Rosenheim', id: 16 },
    { name: 'Eisbären Regensburg', id: 38 },
    { name: 'Dresdner Eislöwen', id: 44 },
    { name: 'Blue Devils Weiden', id: 73 },
    { name: 'Düsseldorfer EG', id: 7 },
    { name: 'Bietigheim Steelers', id: 36 },
    { name: 'EC Kassel Huskies', id: 17 },
    { name: 'EV Landshut', id: 27 },
    { name: 'Lausitzer Füchse', id: 30 },
    { name: 'Eispiraten Crimmitschau', id: 37 },
    { name: 'EHC Freiburg', id: 24 },
    { name: 'Ravensburg Towerstars', id: 39 },
    { name: 'ECDC Memmingen Indians', id: 95 },
    { name: 'EC Bad Nauheim', id: 45 },
  ],
  del: [
    { name: 'Eisbären Berlin' },
    { name: 'EHC Red Bull München' },
    { name: 'Nürnberg Ice Tigers' },
    { name: 'Adler Mannheim' },
    { name: 'Kölner Haie' },
    { name: 'Straubing Tigers' },
    { name: 'Pinguins Bremerhaven' },
    { name: 'ERC Ingolstadt' },
    { name: 'Augsburger Panther' },
    { name: 'Grizzlys Wolfsburg' },
    { name: 'Iserlohn Roosters' },
    { name: 'Schwenninger Wild Wings' },
    { name: 'Löwen Frankfurt' },
    { name: 'Krefeld Pinguine' },
  ],
  nhl: [
    { name: 'Carolina Hurricanes' },
    { name: 'Minnesota Wild' },
    { name: 'Edmonton Oilers' },
    { name: 'Colorado Avalanche' },
    { name: 'Dallas Stars' },
    { name: 'Vegas Golden Knights' },
    { name: 'Toronto Maple Leafs' },
    { name: 'New York Rangers' },
    { name: 'Boston Bruins' },
    { name: 'Florida Panthers' },
    { name: 'Tampa Bay Lightning' },
    { name: 'Detroit Red Wings' },
    { name: 'Pittsburgh Penguins' },
    { name: 'Washington Capitals' },
  ],
};

/**
 * Club-ID zu einem Vereinsnamen.
 *
 * Die News-Abfrage filtert auf del-2.org über die Club-ID. Konten speichern den
 * Namen (und nicht immer eine ID), deshalb dieser Abgleich über den Namen.
 */
export function clubIdFuer(liga: Liga, verein: string): number | undefined {
  const gesucht = verein.toLowerCase().replace(/\s+[a-z]{2,4}$/i, '').trim();
  if (!gesucht) return undefined;
  return (VEREINE[liga] ?? []).find((v) => {
    const n = v.name.toLowerCase();
    return n.includes(gesucht) || gesucht.includes(n);
  })?.id;
}
