/**
 * Die eigene Partie auf der Startseite — ein Block, drei Zustände.
 *
 * Vorher zeigte die Startseite „Läuft gerade" und darunter „Nächstes Spiel".
 * Während einer Partie war das dieselbe Begegnung zweimal, weil der
 * Spielplan-Eintrag erst nach dem Abpfiff auf „beendet" springt.
 *
 * Jetzt wächst dieselbe Karte mit:
 *   fern        Wappen, VS, Countdown
 *   vorbericht  60 Minuten vor dem Anpfiff mit Starting Six und Reihen,
 *               sobald del-2.org sie veröffentlicht
 *   live        Stand, Drittel, sekundengenaue Uhr, Torschüsse
 *
 * Die Aufstellung wird nur im Vorbericht geladen und — solange sie fehlt —
 * alle fünf Minuten nachgefragt. Der Server hält das Detail zehn Minuten im
 * Cache, der Abruf ist also billig.
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Radio, Timer } from 'lucide-react';
import { Countdown } from './Countdown';
import { api, type Liga, type LiveStand, type Spiel, type SpielDetail } from '../lib/api';
import { beginnAus } from '../lib/zeit';
import { spieluhrRest, spielzustand, ueberzahlText, uhrText } from '../lib/spielzustand';

type Spieler = { nummer: string; name: string; position: string };
type Reihe = { label: string; spieler: Spieler[] };

/** Positionen der Quelle auf Deutsch. Alles andere ist Sturm. */
function positionKurz(position: string): string {
  const p = position.trim().toUpperCase();
  if (p === 'G') return 'TW';
  if (p === 'D') return 'V';
  return 'S';
}

/** Nachname — der volle Name sprengt jede Zeile im Vorbericht. */
function kurz(name: string): string {
  const teile = name.trim().split(/\s+/);
  return teile.length > 1 ? teile[teile.length - 1] : name;
}

/** Reihen eines Teams aus dem Spiel-Detail, tolerant bei Schreibweisen. */
function reihenFuer(detail: SpielDetail | null, team: string): Reihe[] {
  if (!detail?.lineup?.length) return [];
  const gesucht = team.trim().toLowerCase();
  const treffer = detail.lineup.find((t) => {
    const n = t.team.trim().toLowerCase();
    return n === gesucht || n.includes(gesucht) || gesucht.includes(n);
  });
  return (treffer?.reihen ?? []) as Reihe[];
}

function Aufstellung({
  team,
  reihen,
}: {
  team: string;
  reihen: Reihe[];
}) {
  if (!reihen.length) return null;

  const start = reihen.find((r) => /starting/i.test(r.label)) ?? reihen[0];
  const weitere = reihen.filter((r) => r !== start);

  return (
    <div className="vorbericht__team">
      <p className="vorbericht__teamname">{team}</p>

      <p className="vorbericht__abschnitt">Starting Six</p>
      <ul className="vorbericht__start">
        {(start?.spieler ?? []).map((s) => (
          <li key={`${s.nummer}-${s.name}`} className="vorbericht__spieler">
            <span className="vorbericht__nummer">{s.nummer}</span>
            <span className="vorbericht__name">{kurz(s.name)}</span>
            <span className="vorbericht__position">{positionKurz(s.position)}</span>
          </li>
        ))}
      </ul>

      {weitere.length > 0 && (
        <>
          <p className="vorbericht__abschnitt">Reihen</p>
          <ul className="vorbericht__reihen">
            {weitere.map((r) => (
              <li key={r.label} className="vorbericht__reihe">
                <span className="vorbericht__reihe-label">{r.label}</span>
                <span className="vorbericht__reihe-namen">
                  {r.spieler.map((s) => `${s.nummer} ${kurz(s.name)}`).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function EigenesSpiel({
  spiel,
  liga,
  gegnerRang,
  arena,
}: {
  spiel: Spiel;
  liga: Liga;
  gegnerRang?: number | null;
  arena?: string | null;
}) {
  const [jetzt, setJetzt] = useState(() => Date.now());
  const [stand, setStand] = useState<LiveStand | null>(null);
  const [detail, setDetail] = useState<SpielDetail | null>(null);

  const zustand = spielzustand(spiel, jetzt);
  const beginn = beginnAus(spiel.datum, spiel.zeit);
  const restMinuten = beginn == null ? null : Math.round((beginn - jetzt) / 60_000);
  const uhr = spieluhrRest(stand, jetzt);

  /* Countdown und Spieluhr brauchen einen Sekundentakt; fern reicht ohne. */
  useEffect(() => {
    if (zustand === 'fern') return;
    const takt = window.setInterval(() => setJetzt(Date.now()), 1000);
    return () => window.clearInterval(takt);
  }, [zustand]);

  /* Live-Stand alle 15 Sekunden — nur solange die Partie läuft. */
  useEffect(() => {
    if (zustand !== 'live') {
      setStand(null);
      return;
    }
    let ab = false;
    const holen = () => {
      api
        .liveStand(liga, spiel.id)
        .then((r) => {
          if (!ab) setStand(r.stand);
        })
        .catch(() => undefined);
    };
    void holen();
    const takt = window.setInterval(holen, 15_000);
    return () => {
      ab = true;
      window.clearInterval(takt);
    };
  }, [liga, spiel.id, zustand]);

  /*
   * Aufstellung im Vorbericht. Die Quelle füllt die Reihen erst kurz vor dem
   * Anpfiff, deshalb wird alle fünf Minuten nachgesehen, bis sie da sind.
   */
  useEffect(() => {
    if (zustand !== 'vorbericht') return;
    let ab = false;
    const holen = () => {
      api
        .spielDetail(spiel.id, spiel.heim.name, spiel.gast.name, false, liga)
        .then((d) => {
          if (!ab) setDetail(d);
        })
        .catch(() => undefined);
    };
    void holen();
    const takt = window.setInterval(holen, 5 * 60_000);
    return () => {
      ab = true;
      window.clearInterval(takt);
    };
  }, [liga, spiel.id, spiel.heim.name, spiel.gast.name, zustand]);

  const live = zustand === 'live';
  const vorbericht = zustand === 'vorbericht';
  const drittel = stand?.drittel ?? (live ? spiel.drittel?.length ?? null : null);
  const schuesse =
    stand?.schuesseHeim != null && stand?.schuesseGast != null
      ? { heim: stand.schuesseHeim, gast: stand.schuesseGast }
      : null;
  /* Tim: „live mit reinschreiben ... ob einer grad powerplay hat". */
  const ueberzahl = live
    ? ueberzahlText(stand, jetzt, spiel.heim.kurz || spiel.heim.name, spiel.gast.kurz || spiel.gast.name)
    : null;
  const heimReihen = vorbericht ? reihenFuer(detail, spiel.heim.name) : [];
  const gastReihen = vorbericht ? reihenFuer(detail, spiel.gast.name) : [];
  const hatAufstellung = heimReihen.length > 0 || gastReihen.length > 0;

  const ziel = `/spiel/${spiel.id}?heim=${encodeURIComponent(spiel.heim.name)}&gast=${encodeURIComponent(spiel.gast.name)}`;

  return (
    <section className="app-section" aria-label={live ? 'Laufendes Spiel' : 'Nächstes Spiel'}>
      <div className="app-section__head">
        <h2 className="app-section__title">
          {live ? <Radio size={17} /> : <CalendarDays size={17} />}
          {live ? 'Läuft gerade' : vorbericht ? 'Vor dem Anpfiff' : 'Nächstes Spiel'}
        </h2>
        {spiel.spieltag ? <span className="app-section__note">{spiel.spieltag}. Spieltag</span> : null}
      </div>

      <div className={`spielkarte${live ? ' spielkarte--live' : ''}`}>
        <div className="spielkarte__kopf">
          <p className={`spielkarte__label${live ? ' spielkarte__label--live' : ''}`}>
            {live && <span className="punkt" aria-hidden="true" />}
            {live ? 'Live' : vorbericht ? 'Aufstellung' : 'Anpfiff'}
          </p>
          <span className="spielkarte__uhr">
            {live ? (
              <>
                {drittel ? `${drittel}. Drittel` : 'Läuft'}
                {stand?.pause ? ' · Drittelpause' : uhr != null && <> · {uhrText(uhr)}</>}
              </>
            ) : vorbericht ? (
              restMinuten != null && restMinuten > 0 ? (
                <>in {restMinuten} Min.</>
              ) : (
                'Anpfiff steht aus'
              )
            ) : spiel.datum ? (
              <>{new Date(`${spiel.datum}T12:00:00`).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' })}</>
            ) : null}
          </span>
        </div>

        <Link to={ziel} className="duell" aria-label="Zum Spiel">
          <span className="duell__team">
            {spiel.heim.logo && <img src={spiel.heim.logo} alt="" className="duell__wappen" />}
            <span className="duell__name" style={{ color: 'var(--ink)' }}>{spiel.heim.name}</span>
          </span>
          {live ? (
            <span className="duell__stand">
              {spiel.heimTore ?? 0}
              <span style={{ color: 'var(--muted)', fontSize: '0.6em' }}> : </span>
              {spiel.gastTore ?? 0}
            </span>
          ) : (
            <span className="duell__vs">VS</span>
          )}
          <span className="duell__team">
            {spiel.gast.logo && <img src={spiel.gast.logo} alt="" className="duell__wappen" />}
            <span className="duell__name" style={{ color: 'var(--ink)' }}>{spiel.gast.name}</span>
          </span>
        </Link>

        {live && schuesse && (
          <div className="spielkarte__zeile">
            <span className="spielkarte__zahl spielkarte__zahl--links">{schuesse.heim}</span>
            <span className="spielkarte__zeile-label">Torschüsse</span>
            <span className="spielkarte__zahl">{schuesse.gast}</span>
          </div>
        )}

        {live && ueberzahl && (
          <p className="spielkarte__drittel">
            <span className="app-badge app-badge--warn">{ueberzahl}</span>
          </p>
        )}

        {live && spiel.drittel && spiel.drittel.length > 0 && (
          <p className="spielkarte__drittel">
            <span>Drittel</span>
            {spiel.drittel.map((d, i) => (
              <b key={i}>{d.heim}:{d.gast}</b>
            ))}
          </p>
        )}

        {!live && (
          <>
            <div className="spielkarte__meta">
              <span>
                <Timer size={13} aria-hidden="true" />
                {spiel.zeit ? `Anpfiff ${spiel.zeit}` : 'Anpfiff offen'}
              </span>
              {gegnerRang ? <span>Gegner {gegnerRang}.</span> : null}
              {arena ? <span>{arena}</span> : null}
            </div>

            <Countdown datum={spiel.datum} zeit={spiel.zeit} />

            {vorbericht &&
              (hatAufstellung ? (
                <div className="vorbericht">
                  <Aufstellung team={spiel.heim.name} reihen={heimReihen} />
                  <Aufstellung team={spiel.gast.name} reihen={gastReihen} />
                </div>
              ) : (
                <p className="spielkarte__hinweis">
                  Die Reihen veröffentlicht die Liga erst kurz vor dem Anpfiff — sie erscheinen hier von selbst.
                </p>
              ))}
          </>
        )}

        <div className="spielkarte__fuss">
          <Link to={ziel} className="spielkarte__mehr">
            Zum Spiel <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
