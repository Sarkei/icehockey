/**
 * Ein einzelnes Spiel in voller Tiefe.
 *
 * Alles, was del-2.org zur Partie hergibt: Ergebnis, Drittel, Torschützen mit
 * Assists und Spielsituation, Strafzeiten, Top-Spieler, Drittelstatistik,
 * Mannschaftsvergleich, Zuschauer, Arena und Spielbericht.
 *
 * Aufbau: Ergebnis als Held, darunter Ticker und Kennzahlen, dann Aufstellung,
 * Spielbericht, Videos, Fotos — und ganz unten, wo das Spiel übertragen wird.
 */

import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  CalendarPlus, ChevronLeft, ChevronRight, MapPin, Play, Shield, Ticket, Timer, Users, X,
} from 'lucide-react';
import { api, type Konto, type LiveStand, type SpielDetail } from '../lib/api';
import { drittelZeile, ueberzahlText } from '../lib/spielzustand';
import { UebertragungTabelle } from '../components/UebertragungTabelle';
import { Zurueck } from '../components/Zurueck';
import { Aufstellung } from '../components/Aufstellung';
import { SpielverlaufTicker } from '../components/SpielverlaufTicker';
import { SpielerStats } from '../components/SpielerStats';
import type { Liga } from '../lib/uebertragung';

/** Erste Zahl eines Statistikwerts — „56 %" → 56, „12:30" → 12. */
function wertZahl(text: string): number | null {
  const treffer = text.replace(',', '.').match(/-?\d+(\.\d+)?/);
  return treffer ? Number(treffer[0]) : null;
}

export default function SpielPage({ konto }: { konto?: Konto }) {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const heim = params.get('heim') ?? '';
  const gast = params.get('gast') ?? '';

  const [d, setD] = useState<SpielDetail | null>(null);
  const liga: Liga = (konto?.liga as Liga) ?? 'del2';
  const [fehler, setFehler] = useState<string | null>(null);
  const [videoAktiv, setVideoAktiv] = useState<string | null>(null);
  const [bildAktiv, setBildAktiv] = useState<number | null>(null);
  const [stand, setStand] = useState<LiveStand | null>(null);
  const [jetzt, setJetzt] = useState(() => Date.now());

  const dRef = useRef(d);
  useEffect(() => {
    dRef.current = d;
  }, [d]);

  useEffect(() => {
    if (!id) {
      setFehler('Spiel konnte nicht geladen werden.');
      return;
    }
    let abbruch = false;

    const laden = () => {
      api
        .spielDetail(id, heim, gast, true, liga)
        .then((x) => {
          if (!abbruch) setD(x);
        })
        .catch(() => {
          if (!abbruch) setFehler('Spiel konnte nicht geladen werden.');
        });
    };

    laden();

    let takt: number | undefined;
    const starteTakt = () => {
      window.clearInterval(takt);
      takt = window.setInterval(async () => {
        await laden();
        if (abbruch) return;
        if (!dRef.current || dRef.current.beendet) window.clearInterval(takt);
      }, 20_000);
    };
    starteTakt();

    return () => {
      abbruch = true;
      window.clearInterval(takt);
    };
  }, [id, heim, gast, liga]);

  /*
   * Drittel und Spieluhr der laufenden Partie. Der Status-Text im Spielkopf
   * („2. Drittel (32:12)") friert die Sekunde des Abrufs ein; der Live-Stand
   * liefert Uhr und Lesezeitpunkt, damit die Anzeige sekündlich weiterzählt.
   */
  useEffect(() => {
    if (!d?.live || !id) {
      setStand(null);
      return;
    }
    let ab = false;
    const holen = () => {
      api
        .liveStand(liga, id)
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
  }, [d?.live, id, liga]);

  /* Sekundentakt nur, solange die Partie läuft — sonst läuft ein Timer ins Leere. */
  useEffect(() => {
    if (!d?.live) return;
    const takt = window.setInterval(() => setJetzt(Date.now()), 1000);
    return () => window.clearInterval(takt);
  }, [d?.live]);

  /*
   * Logos stehen nicht im Spiel-Datensatz — sie kommen aus der Tabelle.
   * Diese Hooks müssen vor den frühen Returns stehen.
   */
  const [logoMap, setLogoMap] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    api
      .tabelle(konto?.liga ?? 'del2')
      .then((t) => {
        const m = new Map<string, string>();
        for (const z of t.zeilen ?? []) {
          const lg = (z as { logo?: string | null }).logo;
          if (!lg) continue;
          m.set(z.team.toLowerCase(), lg);
          if (z.kurz) m.set(z.kurz.toLowerCase(), lg);
        }
        setLogoMap(m);
      })
      .catch(() => undefined);
  }, [konto?.liga]);

  if (fehler) {
    return (
      <div className="seite">
        <Zurueck ziel="/spiele" text="Zurück zu Spiele" />
        <div className="fehler" role="alert">
          <strong>Dieses Spiel ist nicht abrufbar</strong>
          <span>{fehler}</span>
          <button type="button" className="app-btn app-btn--klein" onClick={() => window.location.reload()}>
            Seite neu laden
          </button>
        </div>
      </div>
    );
  }

  if (!d) {
    return (
      <div className="seite" aria-busy="true" aria-live="polite">
        <div className="skelett" style={{ height: 240 }} />
        <div className="skelett" style={{ height: 180 }} />
        <span className="leise klein">Spiel wird geladen …</span>
      </div>
    );
  }

  const logoFuer = (name: string, kurz: string | null): string | null => {
    const n = (name ?? '').toLowerCase().trim();
    /*
     * Ohne Namen darf nichts gematcht werden: `k.startsWith('')` ist immer wahr
     * und lieferte das erste Wappen der Tabelle — dann stand bei beiden Teams
     * dasselbe Logo.
     */
    if (n.length < 3) return kurz ? logoMap.get(kurz.toLowerCase()) ?? null : null;
    if (logoMap.has(n)) return logoMap.get(n) ?? null;
    if (kurz && logoMap.has(kurz.toLowerCase())) return logoMap.get(kurz.toLowerCase()) ?? null;
    for (const [k, v] of logoMap) {
      if (k.length < 3) continue;
      if (k.startsWith(n) || n.startsWith(k)) return v;
    }
    return null;
  };

  const heimLogo = logoFuer(d.heim, d.heimKurz);
  const gastLogo = logoFuer(d.gast, d.gastKurz);
  const hatDetails = d.tore.length > 0 || d.strafen.length > 0 || d.teamStats.length > 0;
  const liveZeile = d.live ? drittelZeile(stand, jetzt, d.status) : null;
  /* Tim: „live mit reinschreiben ... ob einer grad powerplay hat". */
  const ueberzahl = d.live
    ? ueberzahlText(stand, jetzt, d.heimKurz ?? d.heim, d.gastKurz ?? d.gast)
    : null;

  return (
    <div className="seite">
      <Zurueck ziel="/spiele" text="Zurück zu Spiele" />

      {/* Ergebnis als Held */}
      <header className="held">
        <div className="zeile zeile--zwischen">
          <span className={d.live ? 'app-badge app-badge--live' : d.beendet ? 'app-badge' : 'app-badge app-badge--verein'}>
            {d.live && <span className="punkt" />}
            {d.live ? 'Läuft gerade' : d.beendet ? 'Beendet' : 'Anstehend'}
          </span>
          {d.spieltag != null && <span className="app-badge">Spieltag {d.spieltag}</span>}
        </div>

        <div className="duell" style={{ marginTop: 20 }}>
          <div className="duell__team">
            {heimLogo ? (
              <img src={heimLogo} alt="" className="duell__wappen" style={{ width: 48, height: 48 }} />
            ) : (
              <Shield size={44} strokeWidth={1.4} style={{ color: 'var(--muted)' }} />
            )}
            <span className="duell__name" style={{ color: 'var(--ink)', fontSize: 13 }}>{d.heim}</span>
            {d.heimKurz && <span className="leise" style={{ fontSize: 10, letterSpacing: '0.08em' }}>{d.heimKurz}</span>}
          </div>

          <div style={{ textAlign: 'center' }}>
            <p className="duell__stand" style={{ fontSize: 40 }}>
              {d.heimTore ?? '–'}<span style={{ color: 'var(--muted)', fontSize: '0.55em' }}> : </span>{d.gastTore ?? '–'}
            </p>
            {liveZeile && (
              <p className="leise klein" style={{ margin: '6px 0 0' }}>{liveZeile}</p>
            )}
            {ueberzahl && (
              <p style={{ margin: '6px 0 0' }}>
                <span className="app-badge app-badge--warn">{ueberzahl}</span>
              </p>
            )}
            {d.zeit && <p className="leise klein" style={{ margin: '6px 0 0' }}>{d.zeit} Uhr</p>}
          </div>

          <div className="duell__team">
            {gastLogo ? (
              <img src={gastLogo} alt="" className="duell__wappen" style={{ width: 48, height: 48 }} />
            ) : (
              <Shield size={44} strokeWidth={1.4} style={{ color: 'var(--muted)' }} />
            )}
            <span className="duell__name" style={{ color: 'var(--ink)', fontSize: 13 }}>{d.gast}</span>
            {d.gastKurz && <span className="leise" style={{ fontSize: 10, letterSpacing: '0.08em' }}>{d.gastKurz}</span>}
          </div>
        </div>

        {d.drittel.length > 0 && (
          <div className="zeile" style={{ justifyContent: 'center', gap: 22, marginTop: 16 }}>
            {d.drittel.map((x, i) => (
              <span key={i} style={{ textAlign: 'center' }}>
                <span className="app-label" style={{ display: 'block' }}>{i + 1}. Drittel</span>
                <span className="mono-zahl" style={{ fontSize: 13, fontWeight: 600 }}>{x.heim ?? '–'} : {x.gast ?? '–'}</span>
              </span>
            ))}
          </div>
        )}

        <div
          className="zeile leise klein"
          style={{ justifyContent: 'center', flexWrap: 'wrap', gap: '6px 16px', marginTop: 16 }}
        >
          {d.arena && <span className="zeile" style={{ gap: 5 }}><MapPin size={11} /> {d.arena}</span>}
          {d.zuschauer != null && (
            <span className="zeile" style={{ gap: 5 }}><Users size={11} /> {d.zuschauer.toLocaleString('de-DE')} Zuschauer</span>
          )}
          {d.datum && (
            <span>
              {new Date(`${d.datum}T12:00:00`).toLocaleDateString('de-DE', {
                weekday: 'short', day: '2-digit', month: 'long', year: 'numeric',
              })}
            </span>
          )}
        </div>

        {d.datum && !d.beendet && (
          <a
            href={`/api/kalender/einzel.ics?${new URLSearchParams({
              id: d.id,
              heim: d.heim,
              gast: d.gast,
              datum: d.datum,
              zeit: d.zeit ?? '',
              liga,
              arena: d.arena ?? '',
            }).toString()}`}
            className="app-btn app-btn--ghost app-btn--klein"
            style={{ marginTop: 16 }}
          >
            <CalendarPlus size={13} /> In den Kalender
          </a>
        )}
      </header>

      <div className="app-grid app-grid--2">
        {(d.verlauf?.length ?? 0) > 0 && (
          <SpielverlaufTicker ereignisse={d.verlauf ?? []} heimKurz={d.heimKurz} gastKurz={d.gastKurz} />
        )}

        <div className="stapel">
          {d.topSpieler.length > 0 && (
            <section className="app-card">
              <div className="app-card__head">
                <span className="app-card__icon"><Shield size={16} /></span>
                <h2 className="app-card__title">Top-Spieler</h2>
              </div>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {d.topSpieler.map((s) => (
                  <li
                    key={s.nummer}
                    className="zeile"
                    style={{ gap: 12, padding: '8px 0', borderTop: '1px solid var(--line)' }}
                  >
                    <span className="mono-zahl leise" style={{ width: 22, textAlign: 'right', fontSize: 12 }}>{s.nummer}</span>
                    <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }}>
                      {s.name}
                    </span>
                    <span className="leise mono-zahl" style={{ fontSize: 11 }}>{s.tore} T · {s.assists} A</span>
                    <span className="mono-zahl" style={{ width: 26, textAlign: 'right', fontWeight: 700, color: 'var(--accent)' }}>
                      {s.punkte}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {d.teamStats.length > 0 && (
            <section className="app-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="spiel-stat-kopf">
                {heimLogo ? (
                  <img src={heimLogo} alt={d.heim} className="spiel-stat-kopf__logo spiel-stat-kopf__logo--links" />
                ) : (
                  <span className="spiel-stat-zeile__wert spiel-stat-zeile__wert--links leise">{d.heimKurz ?? ''}</span>
                )}
                <span className="spiel-stat-kopf__titel">Mannschaften</span>
                {gastLogo ? (
                  <img src={gastLogo} alt={d.gast} className="spiel-stat-kopf__logo spiel-stat-kopf__logo--rechts" />
                ) : (
                  <span className="spiel-stat-zeile__wert spiel-stat-zeile__wert--rechts leise">{d.gastKurz ?? ''}</span>
                )}
              </div>
              {d.teamStats.map((s) => {
                const a = wertZahl(s.heim);
                const b = wertZahl(s.gast);
                const max = Math.max(a ?? 0, b ?? 0, 1);
                const strafen = /straf/i.test(s.label);
                const besserA = a != null && b != null && !strafen && a > b;
                const besserB = a != null && b != null && !strafen && b > a;
                return (
                  <div key={s.label} className="spiel-stat-zeile">
                    <span className="spiel-stat-zeile__wert spiel-stat-zeile__wert--links">{s.heim}</span>
                    <span className="spiel-stat-zeile__label">{s.label}</span>
                    <span className="spiel-stat-zeile__wert spiel-stat-zeile__wert--rechts">{s.gast}</span>
                    {a != null && b != null && (
                      <div className="spiel-stat-balken" aria-hidden="true">
                        <div className="spiel-stat-balken__spur spiel-stat-balken__spur--links">
                          <span
                            className={`spiel-stat-balken__fuellung ${besserA ? '' : 'spiel-stat-balken__fuellung--schwach'}`}
                            style={{ width: `${Math.round((a / max) * 100)}%` }}
                          />
                        </div>
                        <div className="spiel-stat-balken__spur">
                          <span
                            className={`spiel-stat-balken__fuellung ${besserB ? '' : 'spiel-stat-balken__fuellung--schwach'}`}
                            style={{ width: `${Math.round((b / max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {d.zuschauer != null && (
            <section className="app-card zeile" style={{ gap: 12 }}>
              <span className="app-card__icon"><Ticket size={17} /></span>
              <div>
                <p className="mono-zahl" style={{ margin: 0, fontSize: 17, fontWeight: 650 }}>
                  {d.zuschauer.toLocaleString('de-DE')}
                </p>
                <p className="app-label" style={{ marginTop: 2 }}>Zuschauer</p>
              </div>
            </section>
          )}
        </div>
      </div>

      {(d.spielerstats?.length ?? 0) > 0 && (
        <SpielerStats
          stats={d.spielerstats ?? []}
          heim={d.heim}
          gast={d.gast}
          heimKurz={d.heimKurz}
          gastKurz={d.gastKurz}
        />
      )}

      <Aufstellung
        lineup={d.lineup}
        heim={d.heim}
        gast={d.gast}
        zeit={d.zeit}
        datum={d.datum}
        herkunft={`/spiel/${encodeURIComponent(id ?? '')}${heim || gast ? `?heim=${encodeURIComponent(heim)}&gast=${encodeURIComponent(gast)}` : ''}`}
      />

      {d.drittelWerte.length > 0 && (
        <section className="app-card">
          <div className="app-card__head">
            <span className="app-card__icon"><Timer size={16} /></span>
            <h2 className="app-card__title">Drittel für Drittel</h2>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="app-tabelle">
              <thead>
                <tr>
                  <th>Abschnitt</th>
                  <th>Tore</th>
                  <th>Schüsse</th>
                  <th>Strafen</th>
                </tr>
              </thead>
              <tbody>
                {d.drittelWerte.map((x) => (
                  <tr key={x.abschnitt}>
                    <td>{x.abschnitt}</td>
                    <td>{x.heimTore ?? '–'}:{x.gastTore ?? '–'}</td>
                    <td>{x.heimSchuesse ?? '–'}:{x.gastSchuesse ?? '–'}</td>
                    <td>{x.heimStrafen ?? '–'}:{x.gastStrafen ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(d.berichtTitel || d.berichtText) && (
        <section className="app-card">
          <h2 className="app-card__title" style={{ marginBottom: 10 }}>Spielbericht</h2>
          {d.berichtTitel && <p style={{ margin: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.4 }}>{d.berichtTitel}</p>}
          {d.berichtText && (
            <p className="leise" style={{ margin: '8px 0 0', fontSize: 13.5, lineHeight: 1.65 }}>{d.berichtText}</p>
          )}
        </section>
      )}

      {d.videos.length > 0 && (
        <section className="app-card">
          <div className="app-card__head">
            <span className="app-card__icon"><Play size={16} /></span>
            <h2 className="app-card__title">Videos zum Spiel</h2>
          </div>
          <div className="spiel-videos">
            {d.videos.map((v) => {
              const art = /pressekonferenz|pk\b/i.test(v.titel) ? 'Pressekonferenz' : 'Highlights';
              return videoAktiv === v.id ? (
                <div key={v.id}>
                  <iframe
                    className="spiel-video__rahmen"
                    src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0`}
                    title={v.titel}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                </div>
              ) : (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setVideoAktiv(v.id)}
                  className="spiel-video"
                  aria-label={`${v.titel} abspielen`}
                >
                  <img src={v.bild} alt="" className="spiel-video__thumb" loading="lazy" />
                  <span className="spiel-video__schleier">
                    <span className="spiel-video__play">
                      <span><Play size={20} /></span>
                    </span>
                    <span className="spiel-video__text">
                      <span className="spiel-video__art">{art}</span>
                      <span style={{ display: 'block' }}>{v.titel}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className="leise" style={{ fontSize: 10.5, marginTop: 8 }}>
            Videos von DEL-2.TV (YouTube). Erst mit dem Klick wird geladen.
          </p>
        </section>
      )}

      {d.bilder.length > 0 && (
        <section className="app-card">
          <h2 className="app-card__title" style={{ marginBottom: 12 }}>Fotos</h2>
          <div className="spiel-galerie">
            {d.bilder.map((b, i) => (
              <button
                key={b}
                type="button"
                className="spiel-galerie__kachel"
                onClick={() => setBildAktiv(i)}
                aria-label={`Foto ${i + 1} groß anzeigen`}
              >
                <img src={b} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </section>
      )}

      <UebertragungTabelle
        liga={liga}
        datum={d.datum}
        zustand={d.beendet ? 'beendet' : d.live ? 'live' : 'geplant'}
      />

      {bildAktiv != null && d.bilder[bildAktiv] && (
        <div className="spiel-lightbox" onClick={() => setBildAktiv(null)} role="presentation">
          <button type="button" className="spiel-lightbox__zu" aria-label="Schließen" onClick={() => setBildAktiv(null)}>
            <X size={20} />
          </button>
          {d.bilder.length > 1 && (
            <>
              <button
                type="button"
                className="spiel-lightbox__nav spiel-lightbox__nav--links"
                aria-label="Vorheriges Bild"
                onClick={(e) => { e.stopPropagation(); setBildAktiv((bildAktiv - 1 + d.bilder.length) % d.bilder.length); }}
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                className="spiel-lightbox__nav spiel-lightbox__nav--rechts"
                aria-label="Nächstes Bild"
                onClick={(e) => { e.stopPropagation(); setBildAktiv((bildAktiv + 1) % d.bilder.length); }}
              >
                <ChevronRight size={22} />
              </button>
              <span className="spiel-lightbox__zaehler">{bildAktiv + 1} / {d.bilder.length}</span>
            </>
          )}
          <img src={d.bilder[bildAktiv]} alt="" onClick={(e) => e.stopPropagation()} />
        </div>
      )}

      {!hatDetails && (
        <div className="leer">
          <strong>Noch keine Details</strong>
          <span>Sie erscheinen, sobald del-2.org sie veröffentlicht.</span>
        </div>
      )}

      <p className="leise" style={{ textAlign: 'center', fontSize: 10.5 }}>
        Daten von{' '}
        <a href={`https://www.del-2.org/spiel/${d.id}`} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
          del-2.org
        </a>
      </p>
    </div>
  );
}
