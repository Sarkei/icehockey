/** Zugriff auf die Server-Endpunkte und lokale Einstellungen. */

export type TabellenZeile = {
  rang: number;
  team: string;
  kurz: string;
  spiele: number;
  tore: number;
  gegentore: number;
  punkte: number;
  diff: number;
  form: string;
  livePunkte?: number;
  liveRang?: number;
};

export type Team = { name: string; kurz: string };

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
};

export type News = { titel: string; url: string; datum: string | null };

export type SpielDetail = {
  id: string;
  heim: Team;
  gast: Team;
  heimTore: number | null;
  gastTore: number | null;
  beendet: boolean;
  arena: string | null;
  zuschauer: number | null;
  spieltag: number | null;
  drittel: Array<{ nummer: number; heim: number; gast: number }>;
  tore: Array<{ zeit: string; spieler: string; assist: string | null }>;
  stats: Array<{ label: string; heim: string }>;
};

async function hole<T>(pfad: string): Promise<T> {
  const res = await fetch(pfad, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export const api = {
  tabelle: (live = false) => hole<{ zeilen: TabellenZeile[]; stand: number; liveBerechnet: boolean }>(
    `/api/tabelle${live ? '?live=1' : ''}`,
  ),
  spiele: (nurLive = false, verein?: string) => {
    const p = new URLSearchParams();
    if (nurLive) p.set('live', '1');
    if (verein) p.set('verein', verein);
    const qs = p.toString();
    return hole<{ spiele: Spiel[]; stand: number }>(`/api/spiele${qs ? `?${qs}` : ''}`);
  },
  news: (club?: number) =>
    hole<{ news: News[] }>(`/api/news${club ? `?club=${club}` : ''}`),
  spiel: (id: string) => hole<SpielDetail>(`/api/spiel/${encodeURIComponent(id)}`),
  spielplan: (club?: number) =>
    hole<{ spiele: Spiel[] }>(`/api/spielplan${club ? `?club=${club}` : ''}`),
  health: () => hole<{ ok: boolean; tabelle: number; spiele: number; news: number; push: boolean }>('/api/health'),
  pushTest: (userKey: string, appToken: string) =>
    fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userKey, appToken }),
    }).then((r) => r.json() as Promise<{ ok: boolean }>),
};

/* ------------------------------------------------------------ Einstellungen */

export type Liga = 'del2' | 'del' | 'nhl';

export type Einstellungen = {
  liga: Liga;
  /** DEL2-Club-ID des Lieblingsvereins (44 = Starbulls Rosenheim). */
  vereinId: number | null;
  vereinName: string;
  /** Pushover-Zugang, bleibt lokal im Browser. */
  pushoverUser: string;
  pushoverToken: string;
  /** Tore und Spielende als Push melden. */
  pushAktiv: boolean;
};

const SPEICHER = 'icehockey.einstellungen';

/** Starbulls Rosenheim als Startwert — Tim ist Fan. */
export const STANDARD: Einstellungen = {
  liga: 'del2',
  vereinId: 44,
  vereinName: 'Starbulls Rosenheim',
  pushoverUser: '',
  pushoverToken: '',
  pushAktiv: false,
};

export function ladeEinstellungen(): Einstellungen {
  try {
    const roh = localStorage.getItem(SPEICHER);
    if (!roh) return STANDARD;
    return { ...STANDARD, ...(JSON.parse(roh) as Partial<Einstellungen>) };
  } catch {
    return STANDARD;
  }
}

export function speichereEinstellungen(e: Einstellungen): void {
  localStorage.setItem(SPEICHER, JSON.stringify(e));
}
