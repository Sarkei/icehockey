/**
 * Trainer-Seite — Werdegang und Bilanz eines Trainers.
 *
 * Tims Wunsch: in der Kaderliste sollen Trainer und Offizielle ganz unten
 * stehen und antippbar sein, mit Werdegang und Statistik.
 *
 * Datenlage, ehrlich: del-2.org führt zu den Offiziellen nur Name, Rolle,
 * Nationalität und Foto — keinen Lebenslauf, keine Trainerkarriere. Der
 * Werdegang kommt deshalb aus der deutschsprachigen Wikipedia (mit Quellenlink).
 * Die Bilanz unten ist die des aktuellen Teams in dieser Saison, nicht die
 * Lebensbilanz des Trainers — das steht auch so auf der Seite.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, ChevronRight, ExternalLink, Users } from 'lucide-react';
import { api, VEREINE, type ClubInfo, type Konto, type Spiel, type TabellenZeile, type TrainerInfo } from '../lib/api';
import { bilanz, type TeamBilanz } from '../lib/duell';

function initialen(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((t) => t[0]?.toUpperCase() ?? '')
    .join('');
}

export default function TrainerPage({ konto }: { konto?: Konto }) {
  const { name } = useParams<{ name: string }>();
  const [params] = useSearchParams();
  const trainerName = decodeURIComponent(name ?? '');
  const rolle = params.get('rolle') ?? '';
  const verein = params.get('verein') ?? '';
  const bildVomVerein = params.get('bild') ?? '';
  const nation = params.get('nation') ?? '';
  const liga = konto?.liga ?? 'del2';

  const [wiki, setWiki] = useState<TrainerInfo | null>(null);
  const [wikiGeprueft, setWikiGeprueft] = useState(false);
  const [tabelle, setTabelle] = useState<TabellenZeile[]>([]);
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [club, setClub] = useState<ClubInfo | null>(null);

  useEffect(() => {
    let ab = false;
    setWikiGeprueft(false);

    const clubId = (VEREINE[liga] ?? []).find(
      (v) => verein && (verein.toLowerCase().includes(v.name.toLowerCase()) || v.name.toLowerCase().includes(verein.toLowerCase())),
    )?.id;

    Promise.all([
      api.trainer(trainerName).catch(() => null),
      verein ? api.tabelle(liga).catch(() => ({ zeilen: [], stand: 0, liveBerechnet: false })) : Promise.resolve({ zeilen: [], stand: 0, liveBerechnet: false }),
      verein ? api.spiele(liga, false, verein).catch(() => ({ spiele: [], stand: 0 })) : Promise.resolve({ spiele: [], stand: 0 }),
      clubId ? api.club(liga, clubId).catch(() => null) : Promise.resolve(null),
    ])
      .then(([w, t, s, c]) => {
        if (ab) return;
        setWiki(w);
        setTabelle(t.zeilen ?? []);
        setSpiele(s.spiele ?? []);
        setClub(c);
      })
      .finally(() => { if (!ab) setWikiGeprueft(true); });

    return () => { ab = true; };
  }, [trainerName, verein, liga]);

  const zeile = useMemo(
    () => tabelle.find((z) => verein && z.team.toLowerCase().includes(verein.toLowerCase().replace(/\s+[a-z]{2,4}$/i, ''))),
    [tabelle, verein],
  );
  const team: TeamBilanz | null = useMemo(
    () => (verein ? bilanz(verein, zeile, spiele) : null),
    [verein, zeile, spiele],
  );

  const bild = wiki?.bild ?? (bildVomVerein || null);

  return (
    <>
      <section className="app-container pt-6 pb-4">
        <Link
          to={verein ? `/verein/${encodeURIComponent(verein)}` : '/'}
          className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent"
        >
          <ArrowLeft size={14} /> {verein ? `Zurück zu ${verein}` : 'Zurück'}
        </Link>
      </section>

      {/* Kopf */}
      <section className="app-container pb-6">
        <div className="trainer-kopf">
          {bild ? (
            <img src={bild} alt="" className="trainer-kopf__bild" />
          ) : (
            <span className="trainer-kopf__initialen">{initialen(trainerName)}</span>
          )}
          <div className="min-w-0">
            <h1 className="trainer-kopf__name">{trainerName}</h1>
            <p className="trainer-kopf__rolle">
              {rolle || 'Offizieller'}
              {nation ? ` · ${nation}` : ''}
            </p>
            {verein && (
              <Link to={`/verein/${encodeURIComponent(verein)}`} className="trainer-kopf__verein">
                {verein} <ChevronRight size={12} />
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Werdegang */}
      <section className="app-container pb-6">
        <h2 className="app-section-title flex items-center gap-2">
          <BookOpen size={16} className="text-accent" /> Werdegang
        </h2>
        <div className="app-card mt-3">
          {!wikiGeprueft && <p className="text-[12px] text-muted">Wird geladen …</p>}
          {wikiGeprueft && wiki?.text && (
            <>
              <p className="text-[13px] leading-relaxed">{wiki.text}</p>
              {wiki.url && (
                <a
                  href={wiki.url}
                  target="_blank"
                  rel="noopener"
                  className="mt-3 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent"
                >
                  Ganzer Artikel bei {wiki.quelle} <ExternalLink size={12} />
                </a>
              )}
            </>
          )}
          {wikiGeprueft && !wiki?.text && (
            <p className="text-[12px] leading-relaxed text-muted">
              Für {trainerName} gibt es keinen Wikipedia-Artikel, und del-2.org führt keinen Werdegang. Damit hier nichts
              Erfundenes steht, bleibt der Abschnitt leer.
            </p>
          )}
        </div>
      </section>

      {/* Bilanz des Teams */}
      {team && team.spiele > 0 && (
        <section className="app-container pb-6">
          <h2 className="app-section-title">Sein Team diese Saison</h2>
          <div className="duell-vergleich mt-3">
            {[
              { label: 'Platz', wert: zeile?.rang != null ? `${zeile.rang}.` : '—' },
              { label: 'Punkte', wert: zeile?.punkte ?? '—' },
              { label: 'Spiele', wert: String(team.spiele) },
              { label: 'Siege', wert: String(team.siege) },
              { label: 'Siegquote', wert: team.siegQuote != null ? `${team.siegQuote} %` : '—' },
              { label: 'Tore', wert: `${team.tore}:${team.gegentore}` },
              {
                label: 'Serie',
                wert: team.serie ? `${team.serie.laenge} × ${team.serie.art === 'S' ? 'Sieg' : 'Niederlage'}` : '—',
              },
            ].map((z) => (
              <div key={z.label} className="trainer-zeile">
                <span className="trainer-zeile__label">{z.label}</span>
                <span className="trainer-zeile__wert">{z.wert}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
            Das ist die Bilanz seines aktuellen Teams in dieser Saison — nicht seine Trainerkarriere. Eine
            Trainerstatistik über mehrere Stationen veröffentlicht del-2.org nicht.
          </p>
        </section>
      )}

      {/* Weitere Offizielle des Vereins */}
      {club?.offizielle?.length ? (
        <section className="app-container pb-9">
          <h2 className="app-section-title flex items-center gap-2">
            <Users size={16} className="text-accent" /> Weitere Offizielle
          </h2>
          <div className="app-card mt-3 p-0">
            {club.offizielle
              .filter((o) => o.name !== trainerName)
              .map((o) => (
                <Link
                  key={`${o.name}-${o.rolle}`}
                  to={`/trainer/${encodeURIComponent(o.name)}?rolle=${encodeURIComponent(o.rolle)}&verein=${encodeURIComponent(verein)}&bild=${encodeURIComponent(o.bild ?? '')}&nation=${encodeURIComponent(o.nation ?? '')}`}
                  className="flex items-center gap-3 border-t border-line px-3 py-2.5 transition first:border-t-0 hover:bg-surface-2"
                >
                  {o.bild ? (
                    <img src={o.bild} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover object-top" loading="lazy" />
                  ) : (
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-[10px] text-muted">
                      {initialen(o.name)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-medium">{o.name}</span>
                    <span className="block truncate text-[10.5px] text-muted">{o.rolle}</span>
                  </span>
                  <ChevronRight size={14} className="shrink-0 text-muted" />
                </Link>
              ))}
          </div>
        </section>
      ) : null}

      <p className="app-container pb-10 text-[10.5px] leading-relaxed text-muted">
        Offizielle und Kader: del-2.org. Werdegang: Wikipedia (de), CC BY-SA.
      </p>
    </>
  );
}
