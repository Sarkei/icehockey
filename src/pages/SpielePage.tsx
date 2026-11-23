/**
 * Spiele in drei Kategorien, gruppiert nach Spieltag, mit Team-Filtern.
 */

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Radio } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type Spiel } from '../lib/api';

type Kategorie = 'naechste' | 'zukuenftig' | 'vergangen';

export default function SpielePage({ konto }: { konto: Konto }) {
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [kat, setKat] = useState<Kategorie>('naechste');
  const [heimFilter, setHeimFilter] = useState('');
  const [gastFilter, setGastFilter] = useState('');

  useEffect(() => {
    let ab = false;
    setLaedt(true);
    api
      .spiele(konto.liga)
      .then((r) => { if (!ab) setSpiele(r.spiele ?? []); })
      .catch(() => {})
      .finally(() => { if (!ab) setLaedt(false); });
    const t = window.setInterval(() => {
      void api.spiele(konto.liga).then((r) => { if (!ab) setSpiele(r.spiele ?? []); }).catch(() => {});
    }, 30_000);
    return () => { ab = true; window.clearInterval(t); };
  }, [konto.liga]);

  /** Alle Teamnamen für die Auswahllisten. */
  const teams = useMemo(() => {
    const s = new Set<string>();
    for (const x of spiele) {
      s.add(x.heim.name);
      s.add(x.gast.name);
    }
    return [...s].sort((a, b) => a.localeCompare(b, 'de'));
  }, [spiele]);

  /** Spiele nach Filter, Kategorie und Spieltag gruppieren. */
  const gruppen = useMemo(() => {
    const gefiltert = spiele.filter((s) => {
      if (heimFilter && s.heim.name !== heimFilter) return false;
      if (gastFilter && s.gast.name !== gastFilter) return false;
      return true;
    });

    const mitDatum = gefiltert.filter((s) => s.datum);
    const sortiert = [...mitDatum].sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
    const offen = sortiert.filter((s) => !s.beendet && !s.live);
    const gespielt = sortiert.filter((s) => s.beendet || s.live).reverse();

    // „Nächste": nur der nächste anstehende Spieltag
    let auswahl: Spiel[] = [];
    if (kat === 'naechste') {
      const naechsterTag = offen[0]?.spieltag ?? null;
      auswahl = naechsterTag != null ? offen.filter((s) => s.spieltag === naechsterTag) : offen.slice(0, 9);
      // Läuft gerade etwas, das zuerst zeigen
      const live = sortiert.filter((s) => s.live);
      if (live.length) auswahl = [...live, ...auswahl];
    } else if (kat === 'zukuenftig') {
      auswahl = offen;
    } else {
      auswahl = gespielt;
    }

    // Nach Spieltag gruppieren
    const karte = new Map<string, Spiel[]>();
    for (const s of auswahl) {
      const key = s.spieltag != null ? `Spieltag ${s.spieltag}` : 'Ohne Spieltag';
      if (!karte.has(key)) karte.set(key, []);
      karte.get(key)!.push(s);
    }

    const eintraege = [...karte.entries()];
    if (kat === 'vergangen') eintraege.reverse();
    return eintraege;
  }, [spiele, kat, heimFilter, gastFilter]);

  return (
    <>
      <header className="app-hero">
        <div className="app-container">
          <p className="app-badge">
            <span className="app-badge__dot" />
            {LIGA_LABEL[konto.liga]}
          </p>
          <h1 className="app-title">Spiele</h1>
          <p className="app-lede">
            Spieltag für Spieltag — filterbar nach Heim- und Auswärtsmannschaft.
          </p>
        </div>
      </header>

      {/* Kategorien */}
      <section className="app-container pb-3">
        <div className="flex flex-wrap gap-1.5">
          {([
            ['naechste', 'Nächste Spiele'],
            ['zukuenftig', 'Zukünftig'],
            ['vergangen', 'Vergangen'],
          ] as Array<[Kategorie, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setKat(id)}
              className={`app-tab${kat === id ? ' is-active' : ''}`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Filter */}
      <section className="app-container pb-5">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block">
            <span className="app-label">Heimmannschaft</span>
            <select
              value={heimFilter}
              onChange={(e) => setHeimFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[12.5px] outline-none focus:border-accent"
            >
              <option value="">Alle</option>
              {teams.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="app-label">Auswärtsmannschaft</span>
            <select
              value={gastFilter}
              onChange={(e) => setGastFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 text-[12.5px] outline-none focus:border-accent"
            >
              <option value="">Alle</option>
              {teams.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
        {(heimFilter || gastFilter) && (
          <button
            type="button"
            onClick={() => { setHeimFilter(''); setGastFilter(''); }}
            className="mt-2 text-[11.5px] font-semibold text-accent"
          >
            Filter zurücksetzen
          </button>
        )}
      </section>

      {/* Liste */}
      <section className="app-container space-y-4 pb-12">
        {laedt ? (
          <p className="app-card text-sm text-muted">Spiele werden geladen …</p>
        ) : gruppen.length === 0 ? (
          <p className="app-card text-sm text-muted">Keine Spiele für diese Auswahl.</p>
        ) : (
          gruppen.map(([titel, liste]) => (
            <details key={titel} className="app-card p-0" open={kat !== 'zukuenftig' || gruppen.length < 4}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3">
                <span className="text-[12.5px] font-bold uppercase tracking-[0.12em] text-muted">
                  {titel}
                </span>
                <span className="flex items-center gap-2 text-[11px] text-muted">
                  {liste[0]?.datum ? formatKurz(liste[0].datum) : ''}
                  <span className="rounded-full bg-surface-2 px-2 py-0.5">{liste.length}</span>
                  <ChevronDown size={13} />
                </span>
              </summary>
              <ul className="divide-y divide-line border-t border-line">
                {liste.map((s) => <Zeile key={s.id} s={s} />)}
              </ul>
            </details>
          ))
        )}
      </section>
    </>
  );
}

function Zeile({ s }: { s: Spiel }) {
  const hatErgebnis = s.heimTore != null && s.gastTore != null;
  return (
    <li className="flex items-center gap-2.5 px-4 py-2.5 text-[12.5px]">
      <span className="w-11 shrink-0 text-[10px] tabular-nums text-muted">
        {s.datum ? `${s.datum.slice(8, 10)}.${s.datum.slice(5, 7)}.` : '—'}
      </span>
      <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
        <span className="truncate">{s.heim.name}</span>
        {s.heim.logo && <img src={s.heim.logo} alt="" className="h-5 w-5 shrink-0 object-contain" loading="lazy" />}
      </span>
      <span className={`shrink-0 rounded px-2 py-0.5 font-semibold tabular-nums ${s.live ? 'bg-danger-soft text-danger' : 'bg-surface-2'}`}>
        {hatErgebnis ? `${s.heimTore}:${s.gastTore}` : s.zeit ?? '–'}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {s.gast.logo && <img src={s.gast.logo} alt="" className="h-5 w-5 shrink-0 object-contain" loading="lazy" />}
        <span className="truncate">{s.gast.name}</span>
      </span>
      {s.live && <Radio size={11} className="shrink-0 animate-pulse text-danger" />}
    </li>
  );
}

function formatKurz(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: 'short' });
}
