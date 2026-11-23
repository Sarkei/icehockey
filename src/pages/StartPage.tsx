/**
 * Startseite: alles zum Lieblingsverein auf einen Blick.
 *
 * Nächstes Spiel, letzte Ergebnisse, Tabellenplatz und die neuesten News —
 * genau das, wofür Tim sonst zwei Apps öffnet.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, CalendarDays, Newspaper, Radio } from 'lucide-react';
import { api, ladeEinstellungen, type News, type Spiel } from '../lib/api';

export default function StartPage() {
  const [einst] = useState(() => ladeEinstellungen());
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [live, setLive] = useState<Spiel[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [rang, setRang] = useState<{ rang: number; punkte: number; team: string } | null>(null);
  const [laedt, setLaedt] = useState(true);

  useEffect(() => {
    let abgebrochen = false;

    const laden = async () => {
      const vereinKurz = einst.vereinName.toLowerCase();
      const [a, l, n, t] = await Promise.all([
        api.spiele(false, vereinKurz).catch(() => ({ spiele: [], stand: 0 })),
        api.spiele(true).catch(() => ({ spiele: [], stand: 0 })),
        api.news(einst.vereinId ?? undefined).catch(() => ({ news: [] })),
        api.tabelle().catch(() => ({ zeilen: [], stand: 0, liveBerechnet: false })),
      ]);
      if (abgebrochen) return;

      setSpiele(a.spiele ?? []);
      setLive(l.spiele ?? []);
      setNews((n.news ?? []).slice(0, 5));

      /*
       * Der Tabellenname enthält das Kürzel am Ende („Starbulls Rosenheim SBR").
       * Deshalb wird auf „enthält" geprüft, nicht auf Gleichheit — sonst bleibt
       * die Vereinskachel leer.
       */
      const eigener = (t.zeilen ?? []).find((z) => {
        const name = z.team.toLowerCase();
        return name.includes(vereinKurz) || vereinKurz.includes(name.replace(/\s+[a-z]{2,4}$/, '').trim());
      });
      if (eigener) setRang({ rang: eigener.rang, punkte: eigener.punkte, team: eigener.team });
      setLaedt(false);
    };

    void laden();
    // Live-Spiele alle 15 Sekunden nachladen
    const takt = window.setInterval(() => {
      void api.spiele(true).then((r) => {
        if (!abgebrochen) setLive(r.spiele ?? []);
      }).catch(() => {});
    }, 15_000);

    return () => {
      abgebrochen = true;
      window.clearInterval(takt);
    };
  }, [einst.vereinId, einst.vereinName]);

  const heute = new Date().toISOString().slice(0, 10);
  const eigeneLive = live.filter(
    (s) => s.heim.name.toLowerCase().includes(einst.vereinName.toLowerCase()) ||
           s.gast.name.toLowerCase().includes(einst.vereinName.toLowerCase()),
  );
  const naechstes = spiele
    .filter((s) => !s.beendet && (!s.datum || s.datum >= heute))
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)))[0];
  const letzte = spiele.filter((s) => s.beendet).slice(0, 3);

  if (laedt) {
    return <p className="py-16 text-center text-sm text-[var(--muted)]">Daten werden geladen …</p>;
  }

  return (
    <div className="space-y-3">
      {/* Live-Spiele zuerst — wenn etwas läuft, ist das die wichtigste Information */}
      {eigeneLive.length > 0 && (
        <section className="rounded-2xl border-2 border-[var(--danger)] bg-[var(--danger-soft)] p-4">
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--danger)]">
            <Radio size={12} className="animate-pulse" /> Läuft gerade
          </p>
          {eigeneLive.map((s) => (
            <Link key={s.id} to={`/spiel/${s.id}`} className="block">
              <div className="flex items-center justify-between gap-2 text-[15px] font-semibold">
                <span className="min-w-0 flex-1 truncate text-right">{s.heim.name}</span>
                <span className="shrink-0 rounded-lg bg-[var(--surface)] px-2.5 py-1 tabular-nums">
                  {s.heimTore} : {s.gastTore}
                </span>
                <span className="min-w-0 flex-1 truncate">{s.gast.name}</span>
              </div>
            </Link>
          ))}
        </section>
      )}

      {/* Vereinsübersicht: Platz und Punkte */}
      {rang && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            {rang.team}
          </p>
          <div className="mt-2 flex items-baseline gap-5">
            <div>
              <p className="text-[26px] font-semibold leading-none tabular-nums">{rang.rang}.</p>
              <p className="text-[10.5px] text-[var(--muted)]">Platz</p>
            </div>
            <div>
              <p className="text-[26px] font-semibold leading-none tabular-nums">{rang.punkte}</p>
              <p className="text-[10.5px] text-[var(--muted)]">Punkte</p>
            </div>
          </div>
        </section>
      )}

      {/* Nächstes Spiel */}
      {naechstes && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            <CalendarDays size={12} /> Nächstes Spiel
          </p>
          <p className="text-[15px] font-semibold">
            {naechstes.heim.name} – {naechstes.gast.name}
          </p>
          <p className="text-[12px] text-[var(--muted)]">
            {naechstes.datum ? formatDatum(naechstes.datum) : 'Termin offen'}
            {naechstes.zeit ? ` · ${naechstes.zeit} Uhr` : ''}
            {naechstes.spieltag ? ` · ${naechstes.spieltag}. Spieltag` : ''}
          </p>
        </section>
      )}

      {/* Letzte Ergebnisse */}
      {letzte.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            <Activity size={12} /> Letzte Spiele
          </p>
          <ul className="divide-y divide-[var(--line)]">
            {letzte.map((s) => (
              <li key={s.id}>
                <Link to={`/spiel/${s.id}`} className="flex items-center gap-2 py-2 text-[13px]">
                  <span className="min-w-0 flex-1 truncate">{s.heim.name}</span>
                  <span className="shrink-0 rounded bg-[var(--surface-2)] px-2 py-0.5 font-semibold tabular-nums">
                    {s.heimTore}:{s.gastTore}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{s.gast.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* News */}
      {news.length > 0 && (
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            <Newspaper size={12} /> News zum Verein
          </p>
          <ul className="space-y-2">
            {news.map((n) => (
              <li key={n.url}>
                <a
                  href={n.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-[13px] leading-snug hover:text-[var(--accent)]"
                >
                  {n.titel}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {spiele.length === 0 && (
        <p className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 text-[12.5px] text-[var(--muted)]">
          Für „{einst.vereinName}" wurden keine Spiele gefunden. Prüfe den Vereinsnamen in den
          Einstellungen.
        </p>
      )}
    </div>
  );
}

function formatDatum(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' });
}
