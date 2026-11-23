/**
 * Spiele: eine Box je Spieltag, darüber der Spieltag als Überschrift.
 *
 * Tim wollte die Kategorien (nächster/zukünftig/vergangen) nicht mehr — stattdessen
 * sieht man beim Scrollen direkt, welcher Spieltag kommt und wo man steht.
 * Zeigt standardmäßig beim aktuellen Spieltag, ältere Tage sind aufklappbar.
 */

import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Radio } from 'lucide-react';
import { api, LIGA_LABEL, type Konto, type Spiel } from '../lib/api';

export default function SpielePage({ konto }: { konto: Konto }) {
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [heimFilter, setHeimFilter] = useState('');
  const [gastFilter, setGastFilter] = useState('');
  const [offen, setOffen] = useState<Set<number>>(new Set());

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

  const teams = useMemo(() => {
    const s = new Set<string>();
    for (const x of spiele) { s.add(x.heim.name); s.add(x.gast.name); }
    return [...s].sort((a, b) => a.localeCompare(b, 'de'));
  }, [spiele]);

  /** Spieltage in Reihenfolge, gefiltert. */
  const tage = useMemo(() => {
    const gefiltert = spiele.filter((s) => {
      if (heimFilter && s.heim.name !== heimFilter) return false;
      if (gastFilter && s.gast.name !== gastFilter) return false;
      return true;
    });
    const karte = new Map<number, Spiel[]>();
    for (const s of gefiltert) {
      if (s.spieltag == null) continue;
      if (!karte.has(s.spieltag)) karte.set(s.spieltag, []);
      karte.get(s.spieltag)!.push(s);
    }
    return [...karte.entries()]
      .map(([tag, liste]) => ({
        tag,
        liste: liste.sort((a, b) => String(a.datum).localeCompare(String(b.datum))),
        datum: liste.find((s) => s.datum)?.datum ?? null,
        // Aktuell = der erste Tag mit einem nicht beendeten Spiel
        aktuell: liste.some((s) => !s.beendet),
        gespielt: liste.every((s) => s.beendet),
      }))
      .sort((a, b) => a.tag - b.tag);
  }, [spiele, heimFilter, gastFilter]);

  /** Der Spieltag, der als nächstes ansteht. */
  const naechsterTag = tage.find((t) => t.aktuell)?.tag ?? null;
  const letzterGespielter = [...tage].reverse().find((t) => t.gespielt)?.tag ?? null;

  if (laedt) {
    return (
      <>
        <SpieleKopf konto={konto} />
        <p className="app-container pb-12 text-sm text-muted">Spiele werden geladen …</p>
      </>
    );
  }

  return (
    <>
      <SpieleKopf konto={konto} />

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

      {/* Spieltags-Boxen */}
      <section className="app-container space-y-5 pb-12">
        {tage.length === 0 && (
          <p className="app-card text-sm text-muted">Keine Spiele für diese Auswahl.</p>
        )}

        {tage.map(({ tag, liste, datum, aktuell, gespielt }) => {
          const istNaechster = tag === naechsterTag;
          const istLetzter = tag === letzterGespielter;
          // Standardmäßig offen: der nächste und der zuletzt gespielte Spieltag.
          const aufgeklappt = offen.has(tag) || istNaechster || istLetzter;

          return (
            <div key={tag}>
              {/* Überschrift über der Box */}
              <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
                <h2 className="text-[13px] font-bold uppercase tracking-[0.12em]">
                  {tag}. Spieltag
                  {istNaechster && (
                    <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[9.5px] font-semibold normal-case tracking-normal text-accent-ink">
                      als Nächstes
                    </span>
                  )}
                </h2>
                <span className="text-[11px] tabular-nums text-muted">
                  {datum ? formatKurz(datum) : ''} · {liste.length} Spiele
                </span>
              </div>

              <div className="app-card overflow-hidden p-0">
                <button
                  type="button"
                  onClick={() => setOffen((alt) => {
                    const neu = new Set(alt);
                    if (neu.has(tag)) neu.delete(tag);
                    else neu.add(tag);
                    return neu;
                  })}
                  className="flex w-full items-center justify-between gap-2 px-4 py-2 text-[11.5px] font-semibold text-muted transition hover:bg-surface-2"
                >
                  <span>{aufgeklappt ? 'Ausblenden' : 'Alle anzeigen'}</span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform ${aufgeklappt ? 'rotate-180' : ''}`}
                  />
                </button>

                {aufgeklappt && (
                  <ul className="divide-y divide-line border-t border-line">
                    {liste.map((s) => <Zeile key={s.id} s={s} />)}
                  </ul>
                )}

                {!aufgeklappt && (
                  <p className="border-t border-line px-4 py-2 text-[11.5px] text-muted">
                    {gespielt ? 'Gespielt' : 'Angesetzt'} — zum Anzeigen aufklappen.
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </>
  );
}

function SpieleKopf({ konto }: { konto: Konto }) {
  return (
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
