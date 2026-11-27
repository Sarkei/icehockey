/**
 * Duell-Seite — beide Teams eines Spiels gegenüber.
 *
 * Tims Wunsch: vom „Nächstes Spiel“-Block aus direkt in einen Vergleich
 * springen, in dem alles nebeneinander steht — Tabellenlage, Formkurve,
 * Tore, Serie, die letzten fünf Spiele und die bisherigen Direktduelle.
 *
 * Alle Zahlen kommen aus `/api/:liga/tabelle` und `/api/:liga/spiele`; es wird
 * nichts geschätzt. Was die Quelle nicht hergibt (z. B. Powerplay-Quote), fehlt
 * hier bewusst, statt mit Fantasiewerten zu glänzen.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, ClipboardList, Flame, Share2, Shirt, Swords, Users } from 'lucide-react';
import { api, VEREINE, type ClubInfo, type Konto, type Spiel, type TabellenZeile, type Tendenz } from '../lib/api';
import { Countdown } from '../components/Countdown';
import { UebertragungTabelle } from '../components/UebertragungTabelle';
import { bilanz, direktduelle, ergebnis, toreAusSicht, type FormZeichen, type TeamBilanz } from '../lib/duell';

function datumKurz(iso: string | null): string {
  if (!iso) return '—';
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`;
}

function datumLang(iso: string | null): string {
  if (!iso) return 'Termin offen';
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long', year: 'numeric' });
}

function zahl(n: number | null, einheit = ''): string {
  if (n == null) return '—';
  return `${n}${einheit}`;
}

/** Dezimalzahl mit Komma — deutsche Schreibweise. */
function komma(n: number | null, stellen = 2): string {
  if (n == null) return '—';
  return n.toLocaleString('de-DE', { maximumFractionDigits: stellen, minimumFractionDigits: 0 });
}

/** Ein Vergleichswert mit Angabe, welche Seite besser ist. */
type Vergleich = {
  label: string;
  a: string;
  b: string;
  besser: 'a' | 'b' | null;
};

function vergleiche(a: TeamBilanz, b: TeamBilanz): Vergleich[] {
  const klein = (x: number | null, y: number | null): 'a' | 'b' | null => {
    if (x == null || y == null || x === y) return null;
    return x < y ? 'a' : 'b';
  };
  const gross = (x: number | null, y: number | null): 'a' | 'b' | null => {
    if (x == null || y == null || x === y) return null;
    return x > y ? 'a' : 'b';
  };

  return [
    { label: 'Platz', a: zahl(a.rang, '.'), b: zahl(b.rang, '.'), besser: klein(a.rang, b.rang) },
    { label: 'Punkte', a: zahl(a.punkte), b: zahl(b.punkte), besser: gross(a.punkte, b.punkte) },
    { label: 'Spiele', a: zahl(a.spiele), b: zahl(b.spiele), besser: null },
    { label: 'Tore', a: zahl(a.tore), b: zahl(b.tore), besser: gross(a.tore, b.tore) },
    { label: 'Gegentore', a: zahl(a.gegentore), b: zahl(b.gegentore), besser: klein(a.gegentore, b.gegentore) },
    {
      label: 'Differenz',
      a: `${a.diff > 0 ? '+' : ''}${a.diff}`,
      b: `${b.diff > 0 ? '+' : ''}${b.diff}`,
      besser: gross(a.diff, b.diff),
    },
    { label: 'Siege', a: zahl(a.siege), b: zahl(b.siege), besser: gross(a.siege, b.siege) },
    {
      label: 'Siegquote',
      a: zahl(a.siegQuote, ' %'),
      b: zahl(b.siegQuote, ' %'),
      besser: gross(a.siegQuote, b.siegQuote),
    },
    {
      label: 'Heim',
      a: `${a.heim.siege}/${a.heim.spiele}`,
      b: `${b.heim.siege}/${b.heim.spiele}`,
      besser: gross(
        a.heim.spiele ? a.heim.siege / a.heim.spiele : null,
        b.heim.spiele ? b.heim.siege / b.heim.spiele : null,
      ),
    },
    {
      label: 'Auswärts',
      a: `${a.auswaerts.siege}/${a.auswaerts.spiele}`,
      b: `${b.auswaerts.siege}/${b.auswaerts.spiele}`,
      besser: gross(
        a.auswaerts.spiele ? a.auswaerts.siege / a.auswaerts.spiele : null,
        b.auswaerts.spiele ? b.auswaerts.siege / b.auswaerts.spiele : null,
      ),
    },
  ];
}

function FormReihe({ form, serie }: { form: FormZeichen[]; serie: TeamBilanz['serie'] }) {
  return (
    <>
      <span className="duell-form">
        {form.length ? (
          form.map((b, i) => (
            <span
              key={i}
              className={`fk ${b === 'S' ? 'fk--s' : b === 'N' ? 'fk--n' : 'fk--u'}`}
              title={b === 'S' ? 'Sieg' : b === 'N' ? 'Niederlage' : 'Unentschieden'}
            />
          ))
        ) : (
          <span className="text-muted text-[11px]">—</span>
        )}
      </span>
      <p className="duell-serie">
        {serie ? `${serie.laenge} × ${serie.art === 'S' ? 'Sieg' : 'Niederlage'} in Folge` : 'keine Serie'}
      </p>
    </>
  );
}

function Balken({
  titel,
  a,
  b,
  besserKleiner = false,
}: {
  titel: string;
  a: number | null;
  b: number | null;
  besserKleiner?: boolean;
}) {
  const max = Math.max(a ?? 0, b ?? 0, 0.001);
  const breite = (x: number | null) => `${Math.min(100, Math.round(((x ?? 0) / max) * 100))}%`;
  const besser: 'a' | 'b' | null =
    a == null || b == null || a === b ? null : besserKleiner ? (a < b ? 'a' : 'b') : a > b ? 'a' : 'b';

  return (
    <div className="duell-balken">
      <p className="duell-balken__titel">
        {titel} · <span className="tabular-nums">{komma(a)}</span> :{' '}
        <span className="tabular-nums">{komma(b)}</span>
      </p>
      <div className="duell-balken__paar">
        <div className="duell-balken__spur duell-balken__spur--links">
          <span className={`duell-balken__fuellung ${besser === 'a' ? 'duell-balken__fuellung--besser' : ''}`} style={{ width: breite(a) }} />
        </div>
        <div className="duell-balken__spur">
          <span className={`duell-balken__fuellung ${besser === 'b' ? 'duell-balken__fuellung--besser' : ''}`} style={{ width: breite(b) }} />
        </div>
      </div>
    </div>
  );
}

/**
 * Voraussichtliche Aufstellung.
 *
 * Wird nur gezeigt, solange die echte Aufstellung noch nicht veröffentlicht
 * ist. Grundlage sind die letzten Spiele des jeweiligen Vereins: je Spieler
 * steht dabei, in wie vielen davon er auf dem Bogen stand.
 */
function TendenzAufstellung({ tendenz, heimName, gastName }: { tendenz: Tendenz | null; heimName: string; gastName: string }) {
  /*
   * Sobald die echte Aufstellung veröffentlicht ist, wird sie gezeigt — dann
   * ohne Anteilsbalken, denn sie ist eine Zusage und keine Wahrscheinlichkeit.
   */
  const echt = tendenz?.echt ?? null;
  const echteSpalte = (teamName: string) => {
    const block = (echt ?? []).find((t) => t.team.trim().toLowerCase() === teamName.trim().toLowerCase());
    if (!block?.reihen?.length) return null;
    return (
      <div className="aufstellung-team">
        <div className="aufstellung-team__kopf">
          <span className="aufstellung-team__name">{teamName}</span>
          <span className="aufstellung-team__basis">feststehend</span>
        </div>
        {block.reihen.map((r) => (
          <div key={r.label} className="aufstellung-gruppe">
            <p className="aufstellung-gruppe__titel">
              {r.label} · {r.spieler.length}
            </p>
            {r.spieler.map((s) => (
              <div key={`${r.label}-${s.nummer}`} className="aufstellung-spieler aufstellung-spieler--stamm">
                <span className="aufstellung-spieler__nummer">{s.nummer}</span>
                <span className="aufstellung-spieler__name">{s.name}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  };

  const hatEcht = (echt ?? []).length > 0;
  if (hatEcht) {
    return (
      <section className="app-container pb-6">
        <h2 className="app-section-title flex items-center gap-2">
          <Shirt size={16} className="text-accent" /> Aufstellung
        </h2>
        <div className="aufstellung-tendenz mt-3">
          {echteSpalte(heimName)}
          {echteSpalte(gastName)}
        </div>
        <p className="aufstellung-hinweis">Veröffentlicht von del-2.org. Kurzfristige Änderungen sind bis zum Anpfiff möglich.</p>
      </section>
    );
  }

  if (!tendenz?.heim && !tendenz?.gast) return null;

  const spalte = (team: Tendenz['heim'], name: string) => (
    <div className="aufstellung-team">
      <div className="aufstellung-team__kopf">
        <span className="aufstellung-team__name">{name}</span>
        {team && <span className="aufstellung-team__basis">aus {team.grundlage} Spielen</span>}
      </div>
      {team?.reihen?.length ? (
        team.reihen.map((r) => (
          <div key={r.label} className="aufstellung-gruppe">
            <p className="aufstellung-gruppe__titel">
              {r.label} · {r.spieler.length}
            </p>
            {r.spieler.map((s) => {
              const anteil = s.geprueft ? s.dabei / s.geprueft : 0;
              // Ab 7 von 8 als Stammspieler hervorheben
              const stamm = anteil >= 0.85;
              return (
                <div key={s.nummer} className={`aufstellung-spieler ${stamm ? 'aufstellung-spieler--stamm' : ''}`}>
                  <span className="aufstellung-spieler__nummer">{s.nummer}</span>
                  <span className="aufstellung-spieler__name">{s.name}</span>
                  <span className="aufstellung-spieler__anteil">
                    <span className="aufstellung-spieler__balken">
                      <span style={{ width: `${Math.round(anteil * 100)}%` }} />
                    </span>
                    <span className="aufstellung-spieler__zahl">
                      {s.dabei}/{s.geprueft}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        ))
      ) : (
        <p className="aufstellung-leer">Keine Aufstellungen aus den letzten Spielen gefunden.</p>
      )}
    </div>
  );

  return (
    <section className="app-container pb-6">
      <h2 className="app-section-title flex items-center gap-2">
        <Shirt size={16} className="text-accent" /> Voraussichtliche Aufstellung
      </h2>
      <div className="aufstellung-tendenz mt-3">
        {spalte(tendenz.heim, heimName)}
        {spalte(tendenz.gast, gastName)}
      </div>
      <p className="aufstellung-hinweis">
        Die endgültige Aufstellung veröffentlicht del-2.org erst kurz vor dem Anpfiff. Bis dahin zeigt diese Liste, wer
        in den letzten Spielen auf dem Bogen stand — die Zahl nennt, in wie vielen der geprüften Spiele. Ein Wechsel
        unter den Torhütern ist üblich.
      </p>
    </section>
  );
}

export default function DuellPage({ konto }: { konto?: Konto }) {
  const { heim, gast } = useParams<{ heim: string; gast: string }>();
  const heimName = decodeURIComponent(heim ?? '');
  const gastName = decodeURIComponent(gast ?? '');
  const liga = konto?.liga ?? 'del2';

  const [tabelle, setTabelle] = useState<TabellenZeile[]>([]);
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [clubs, setClubs] = useState<Array<ClubInfo | null>>([null, null]);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [tendenz, setTendenz] = useState<Tendenz | null>(null);

  useEffect(() => {
    let ab = false;
    setLaedt(true);
    setFehler(null);

    const ids = VEREINE[liga] ?? [];
    const idFuer = (name: string) => ids.find((v) => name.toLowerCase().includes(v.name.toLowerCase()) || v.name.toLowerCase().includes(name.toLowerCase()))?.id;

    Promise.all([
      api.tabelle(liga).catch(() => ({ zeilen: [], stand: 0, liveBerechnet: false })),
      api.spiele(liga).catch(() => ({ spiele: [], stand: 0 })),
      idFuer(heimName) ? api.club(liga, idFuer(heimName)!).catch(() => null) : Promise.resolve(null),
      idFuer(gastName) ? api.club(liga, idFuer(gastName)!).catch(() => null) : Promise.resolve(null),
    ])
      .then(([t, s, c1, c2]) => {
        if (ab) return;
        setTabelle(t.zeilen ?? []);
        setSpiele(s.spiele ?? []);
        setClubs([c1, c2]);
      })
      .catch(() => { if (!ab) setFehler('Die Daten ließen sich nicht laden.'); })
      .finally(() => { if (!ab) setLaedt(false); });

    return () => { ab = true; };
  }, [heimName, gastName, liga]);

  const zeileA = useMemo(
    () => tabelle.find((z) => z.team.toLowerCase().includes(heimName.toLowerCase().replace(/\s+[a-z]{2,4}$/i, ''))),
    [tabelle, heimName],
  );
  const zeileB = useMemo(
    () => tabelle.find((z) => z.team.toLowerCase().includes(gastName.toLowerCase().replace(/\s+[a-z]{2,4}$/i, ''))),
    [tabelle, gastName],
  );

  const a = useMemo(() => bilanz(heimName, zeileA, spiele), [heimName, zeileA, spiele]);
  const b = useMemo(() => bilanz(gastName, zeileB, spiele), [gastName, zeileB, spiele]);
  const duelle = useMemo(() => direktduelle(spiele, heimName, gastName), [spiele, heimName, gastName]);

  /** Das anstehende Spiel zwischen beiden, falls es im Spielplan steht. */
  const anstehend = useMemo(() => {
    const h = heimName.toLowerCase();
    const g = gastName.toLowerCase();
    return spiele
      .filter(
        (s) =>
          !s.beendet &&
          ((s.heim.name.toLowerCase().includes(h) && s.gast.name.toLowerCase().includes(g)) ||
            (s.heim.name.toLowerCase().includes(g) && s.gast.name.toLowerCase().includes(h))),
      )
      .sort((x, y) => String(x.datum ?? '').localeCompare(String(y.datum ?? '')))[0];
  }, [spiele, heimName, gastName]);

  /*
   * Voraussichtliche Aufstellung laden — nur für das anstehende Spiel und nur
   * solange die echte Aufstellung fehlt. Der Aufruf kostet auf dem Server
   * mehrere Seitenabrufe (acht Spiele je Verein), deshalb wird er nicht bei
   * jedem Neuladen ausgelöst.
   */
  const anstehendId = anstehend?.id;
  useEffect(() => {
    if (!anstehendId) return;
    let ab = false;
    api
      .tendenz(String(anstehendId))
      .then((t) => {
        if (ab) return;
        setTendenz('heim' in t ? t : null);
      })
      .catch(() => { if (!ab) setTendenz(null); });
    return () => { ab = true; };
  }, [anstehendId]);

  const bilanzDuell = useMemo(() => {
    let siegeA = 0;
    let siegeB = 0;
    for (const s of duelle) {
      if (!s.beendet) continue;
      const eA = ergebnis(s, heimName);
      if (eA === 'S') siegeA += 1;
      else if (eA === 'N') siegeB += 1;
    }
    return { siegeA, siegeB, gesamt: duelle.filter((s) => s.beendet).length };
  }, [duelle, heimName]);

  const punkteProSpiel = (x: TeamBilanz) => (x.spiele ? (x.punkte ?? 0) / x.spiele : 0);
  const favorit =
    a.punkte != null && b.punkte != null && a.spiele && b.spiele
      ? punkteProSpiel(a) === punkteProSpiel(b)
        ? null
        : punkteProSpiel(a) > punkteProSpiel(b)
          ? a
          : b
      : null;

  const kader = (c: ClubInfo | null) => {
    if (!c?.kader) return null;
    const alle = [...c.kader.torhueter, ...c.kader.verteidiger, ...c.kader.stuermer];
    const mitAlter = alle.filter((s) => s.alter);
    return {
      anzahl: alle.length,
      torhueter: c.kader.torhueter.length,
      alter: mitAlter.length
        ? Math.round((mitAlter.reduce((sum, s) => sum + (s.alter ?? 0), 0) / mitAlter.length) * 10) / 10
        : null,
    };
  };
  const kaderA = kader(clubs[0]);
  const kaderB = kader(clubs[1]);

  const istEigener = (name: string) => !!konto?.verein_name && name.toLowerCase().includes(konto.verein_name.toLowerCase().replace(/\s+[a-z]{2,4}$/i, ''));

  if (laedt) {
    return (
      <>
        <section className="app-container pt-6">
          <Link to="/" className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent">
            <ArrowLeft size={14} /> Zurück
          </Link>
        </section>
        <p className="app-container pb-12 text-sm text-muted">Duell wird geladen …</p>
      </>
    );
  }

  return (
    <>
      <section className="app-container pt-6 pb-4">
        <Link to="/" className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent">
          <ArrowLeft size={14} /> Zurück zur Startseite
        </Link>
      </section>

      {/* Kopf: beide Teams nebeneinander */}
      <section className="app-container pb-6">
        <div className="duell-kopf">
          <p className="duell-kopf__label">
            <Swords size={12} /> Duell
            {anstehend?.spieltag ? ` · ${anstehend.spieltag}. Spieltag` : ''}
          </p>
          <div className="duell-teams">
            <Link to={`/verein/${encodeURIComponent(a.name)}`} className="duell-team">
              {a.logo ? (
                <img src={a.logo} alt="" className="duell-team__logo" />
              ) : (
                <span className="duell-team__logo--leer" />
              )}
              <span className="duell-team__name">{a.name}</span>
              {a.rang != null && <span className="duell-team__rang">Platz {a.rang}</span>}
              {istEigener(a.name) && <span className="duell-team__ich">Dein Verein</span>}
            </Link>
            <span className="duell-vs">VS</span>
            <Link to={`/verein/${encodeURIComponent(b.name)}`} className="duell-team">
              {b.logo ? (
                <img src={b.logo} alt="" className="duell-team__logo" />
              ) : (
                <span className="duell-team__logo--leer" />
              )}
              <span className="duell-team__name">{b.name}</span>
              {b.rang != null && <span className="duell-team__rang">Platz {b.rang}</span>}
              {istEigener(b.name) && <span className="duell-team__ich">Dein Verein</span>}
            </Link>
          </div>
          <p className="duell-kopf__meta">
            {anstehend ? (
              <>
                <CalendarDays size={11} className="mr-1 inline" />
                {datumLang(anstehend.datum)}
                {anstehend.zeit ? ` · ${anstehend.zeit} Uhr` : ''}
              </>
            ) : (
              'Kein weiteres Duell angesetzt'
            )}
          </p>
          {anstehend && <Countdown datum={anstehend.datum} zeit={anstehend.zeit} />}
          {favorit && (
            <p className="duell-kopf__hinweis">
              Leicht favorisiert: {favorit.name} ({komma(punkteProSpiel(favorit))} Punkte pro Spiel)
            </p>
          )}
        </div>
      </section>

      {fehler && <p className="app-container pb-6 text-sm text-danger">{fehler}</p>}

      {/* Kennzahlen nebeneinander */}
      <section className="app-container pb-6">
        <h2 className="app-section-title flex items-center gap-2">
          <Share2 size={16} className="text-accent" /> Auf einen Blick
        </h2>
        <div className="duell-vergleich mt-3">
          {vergleiche(a, b).map((v) => (
            <div key={v.label} className="duell-zeile">
              <span className={`duell-zeile__wert duell-zeile__wert--links ${v.besser === 'a' ? 'duell-zeile__wert--besser' : ''}`}>
                {v.a}
              </span>
              <span className="duell-zeile__label">{v.label}</span>
              <span className={`duell-zeile__wert duell-zeile__wert--rechts ${v.besser === 'b' ? 'duell-zeile__wert--besser' : ''}`}>
                {v.b}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Formkurve */}
      <section className="app-container pb-6">
        <h2 className="app-section-title flex items-center gap-2">
          <Flame size={16} className="text-accent" /> Formkurve
        </h2>
        <div className="duell-vergleich mt-3">
          <div className="duell-zeile items-start pt-3 pb-3">
            <div className="flex flex-col items-end gap-1">
              <FormReihe form={a.form} serie={a.serie} />
            </div>
            <span className="duell-zeile__label self-center">letzte 5</span>
            <div className="flex flex-col items-start gap-1">
              <FormReihe form={b.form} serie={b.serie} />
            </div>
          </div>
          <Balken titel="Tore pro Spiel" a={a.toreProSpiel} b={b.toreProSpiel} />
          <Balken titel="Gegentore pro Spiel" a={a.gegentoreProSpiel} b={b.gegentoreProSpiel} besserKleiner />
          <Balken titel="Siegquote in %" a={a.siegQuote} b={b.siegQuote} />
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-muted">
          Form links jeweils das jüngste Spiel. Die Balken sind auf den besseren Wert der beiden skaliert.
        </p>
      </section>

      {/* Letzte Spiele */}
      <section className="app-container pb-6">
        <h2 className="app-section-title">Letzte Spiele</h2>
        <div className="duell-listen mt-3">
          {[a, b].map((team) => (
            <div key={team.name} className="duell-spalte">
              <p className="duell-spalte__kopf">{team.kurz || team.name}</p>
              {team.letzte.length ? (
                team.letzte.map((s) => {
                  const gegner = s.heim.name.toLowerCase().includes(team.name.toLowerCase()) ? s.gast : s.heim;
                  const { eigene, fremde } = toreAusSicht(s, team.name);
                  const art = ergebnis(s, team.name);
                  return (
                    <div key={s.id} className="duell-spalte__zeile">
                      <span className="duell-spalte__datum">{datumKurz(s.datum)}</span>
                      <span className="duell-spalte__gegner">{gegner.kurz || gegner.name}</span>
                      <span className="duell-spalte__ergebnis">
                        {eigene}:{fremde}
                      </span>
                      <span
                        className={`duell-spalte__art ${
                          art === 'S' ? 'duell-spalte__art--s' : art === 'N' ? 'duell-spalte__art--n' : 'duell-spalte__art--u'
                        }`}
                      >
                        {art ?? '—'}
                      </span>
                    </div>
                  );
                })
              ) : (
                <p className="px-2 py-2 text-[11px] text-muted">Noch keine Spiele</p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Wo läuft das Spiel — direkt vor dem Anpfiff die wichtigste Frage */}
      {anstehend && (
        <section className="app-container pb-6">
          <UebertragungTabelle liga={liga} datum={anstehend.datum} zustand="geplant" />
        </section>
      )}

      {/* Direktduelle */}
      <section className="app-container pb-6">
        <h2 className="app-section-title">Direktduelle</h2>
        <div className="duell-vergleich mt-3">
          {duelle.filter((s) => s.beendet).length ? (
            <>
              {duelle.filter((s) => s.beendet).slice(0, 6).map((s) => (
                <div key={s.id} className="duell-duell">
                  <span className="duell-duell__datum">{datumKurz(s.datum)}</span>
                  <span className="duell-duell__paarung">
                    {s.heim.kurz || s.heim.name} – {s.gast.kurz || s.gast.name}
                  </span>
                  <span className="duell-duell__ergebnis">
                    {s.beendet ? `${s.heimTore}:${s.gastTore}` : 'offen'}
                  </span>
                </div>
              ))}
              <div className="duell-bilanz">
                <span>
                  Siege <strong>{a.kurz || 'A'}</strong>: <strong>{bilanzDuell.siegeA}</strong>
                </span>
                <span>
                  Siege <strong>{b.kurz || 'B'}</strong>: <strong>{bilanzDuell.siegeB}</strong>
                </span>
                <span>
                  Duelle: <strong>{bilanzDuell.gesamt}</strong>
                </span>
              </div>
            </>
          ) : (
            <p className="px-3 py-3 text-[12px] text-muted">Noch kein Duell gespielt.</p>
          )}
        </div>
      </section>

      {/* Voraussichtliche Aufstellung, solange die echte noch fehlt */}
      <TendenzAufstellung tendenz={tendenz} heimName={a.name} gastName={b.name} />

      {/* Kader, wenn verfügbar */}
      {(kaderA || kaderB) && (
        <section className="app-container pb-9">
          <h2 className="app-section-title flex items-center gap-2">
            <Users size={16} className="text-accent" /> Kader
          </h2>
          <div className="duell-vergleich mt-3">
            {[
              { label: 'Spieler', a: kaderA?.anzahl, b: kaderB?.anzahl },
              { label: 'Torhüter', a: kaderA?.torhueter, b: kaderB?.torhueter },
              { label: 'Ø Alter', a: kaderA?.alter, b: kaderB?.alter },
            ].map((z) => (
              <div key={z.label} className="duell-zeile">
                <span className="duell-zeile__wert duell-zeile__wert--links">{z.a != null ? komma(z.a, 1) : '—'}</span>
                <span className="duell-zeile__label">{z.label}</span>
                <span className="duell-zeile__wert duell-zeile__wert--rechts">{z.b != null ? komma(z.b, 1) : '—'}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Trainer beider Teams */}
      {(clubs[0]?.offizielle?.length || clubs[1]?.offizielle?.length) && (
        <section className="app-container pb-6">
          <h2 className="app-section-title flex items-center gap-2">
            <ClipboardList size={16} className="text-accent" /> Trainer
          </h2>
          <div className="duell-listen mt-3">
            {[a, b].map((team, i) => {
              const off = (clubs[i]?.offizielle ?? []).filter((o) => /trainer|coach/i.test(o.rolle));
              return (
                <div key={team.name} className="duell-spalte">
                  <p className="duell-spalte__kopf">{team.kurz || team.name}</p>
                  {off.length ? (
                    off.map((o) => (
                      <Link
                        key={`${o.name}-${o.rolle}`}
                        to={`/trainer/${encodeURIComponent(o.name)}?rolle=${encodeURIComponent(o.rolle)}&verein=${encodeURIComponent(team.name)}&bild=${encodeURIComponent(o.bild ?? '')}&nation=${encodeURIComponent(o.nation ?? '')}`}
                        className="duell-spalte__zeile hover:bg-surface-2"
                      >
                        <span className="duell-spalte__gegner">{o.name}</span>
                        <span className="text-[9.5px] uppercase tracking-[0.06em] text-muted">
                          {o.rolle.replace(/trainer/i, '').trim() || 'Trainer'}
                        </span>
                      </Link>
                    ))
                  ) : (
                    <p className="px-2 py-2 text-[11px] text-muted">Keine Angaben</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <p className="app-container pb-10 text-[10.5px] leading-relaxed text-muted">
        Grundlage: Tabelle und Spielplan von del-2.org. Die Tabelle wird alle 10 Minuten, der Spielplan alle 5 Minuten
        aktualisiert.
      </p>
    </>
  );
}
