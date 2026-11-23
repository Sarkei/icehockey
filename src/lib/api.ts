/** Zugriff auf die API und das Konto. */

export type Liga = 'del2' | 'del' | 'nhl';

export type Team = { name: string; kurz: string; logo?: string };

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

export type News = { titel: string; url: string; datum: string | null; bild?: string };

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
  pushover_user: string | null;
  pushover_token: string | null;
  push_aktiv: boolean;
};

const TOKEN_KEY = 'icehockey.token';

export function holeToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setzeToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function anfrage<T>(pfad: string, opts: RequestInit = {}): Promise<T> {
  const token = holeToken();
  const res = await fetch(pfad, {
    ...opts,
    headers: {
      Accept: 'application/json',
      ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opts.headers ?? {}),
    },
  });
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
    throw new Error(fehler);
  }
  return daten as T;
}

export const api = {
  tabelle: (liga: Liga, live = false) =>
    anfrage<{ zeilen: TabellenZeile[]; stand: number; liveBerechnet: boolean }>(
      `/api/${liga}/tabelle${live ? '?live=1' : ''}`,
    ),
  spiele: (liga: Liga, nurLive = false, verein?: string) => {
    const p = new URLSearchParams();
    if (nurLive) p.set('live', '1');
    if (verein) p.set('verein', verein);
    const qs = p.toString();
    return anfrage<{ spiele: Spiel[]; stand: number }>(`/api/${liga}/spiele${qs ? `?${qs}` : ''}`);
  },
  news: (liga: Liga) => anfrage<{ news: News[]; stand: number }>(`/api/${liga}/news`),
  artikel: (liga: Liga, url: string) =>
    anfrage<Artikel>(`/api/${liga}/artikel?url=${encodeURIComponent(url)}`),
  health: () => anfrage<{ ok: boolean }>('/api/health'),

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
  ich: () => anfrage<{ konto: Konto }>('/api/konto/ich'),
  speichern: (teil: Partial<Record<string, unknown>>) =>
    anfrage<{ konto: Konto }>('/api/konto/ich', {
      method: 'PATCH',
      body: JSON.stringify(teil),
    }),
  pushTest: (userKey: string, appToken: string) =>
    anfrage<{ ok: boolean }>('/api/push/test', {
      method: 'POST',
      body: JSON.stringify({ userKey, appToken }),
    }),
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
    { name: 'Starbulls Rosenheim', id: 44 },
    { name: 'Eisbären Regensburg', id: 16 },
    { name: 'Dresdner Eislöwen', id: 3 },
    { name: 'Blue Devils Weiden', id: 212 },
    { name: 'Düsseldorfer EG', id: 213 },
    { name: 'Bietigheim Steelers', id: 14 },
    { name: 'EC Kassel Huskies', id: 1 },
    { name: 'EV Landshut', id: 115 },
    { name: 'Lausitzer Füchse', id: 20 },
    { name: 'Eispiraten Crimmitschau' },
    { name: 'EHC Freiburg' },
    { name: 'Ravensburg Towerstars' },
    { name: 'ECDC Memmingen Indians' },
    { name: 'EC Bad Nauheim' },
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
