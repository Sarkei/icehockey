/**
 * Startseite: der eigene Verein auf einen Blick.
 *
 * Reihenfolge: Zustand (Hero mit Tabellenplatz) → was jetzt passiert (Live oder
 * nächstes Spiel) → Kennzahlen → letzte Spiele → Kader → Meldungen.
 * Datenwege und Takte sind unverändert; geändert ist nur, wie es aussieht.
 */

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, Radio, Shield, Users } from 'lucide-react';
import { Countdown } from '../components/Countdown';
import {
  api, LIGA_LABEL, type ClubInfo, type KaderSpieler, type Konto, type News, type Spiel, type TabellenZeile,
} from '../lib/api';
import { clubIdFuer } from '../lib/api';
import { letzteSpiele } from '../lib/spiele';

export default function StartPage({ konto }: { konto: Konto }) {
  const navigate = useNavigate();
  const [spiele, setSpiele] = useState<Spiel[]>([]);
  const [live, setLive] = useState<Spiel[]>([]);
  const [news, setNews] = useState<News[]>([]);
  const [tabelle, setTabelle] = useState<TabellenZeile[]>([]);
  const [club, setClub] = useState<ClubInfo | null>(null);
  const [laedt, setLaedt] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [versuch, setVersuch] = useState(0);

  const verein = konto.verein_name.toLowerCase();
  const clubId = konto.verein_id ?? clubIdFuer(konto.liga, konto.verein_name);

  const laden = useCallback(async () => {
    const [s, l, n, t, c] = await Promise.all([
      api.spiele(konto.liga, false, verein),
      api.spiele(konto.liga, true),
      api.news(konto.liga, clubId),
      api.tabelle(konto.liga),
      api.club(konto.liga, clubId ?? 16),
    ]);
    setSpiele(s.spiele ?? []);
    setLive(l.spiele ?? []);
    setNews((n.news ?? []).slice(0, 5));
    setTabelle(t.zeilen ?? []);
    setClub(c);
  }, [konto.liga, verein, clubId]);

  useEffect(() => {
    let ab = false;
    setLaedt(true);
    laden()
      .then(() => {
        if (ab) return;
        setFehler(null);
        setLaedt(false);
      })
      .catch((e: unknown) => {
        if (ab) return;
        setFehler(e instanceof Error ? e.message : 'Unbekannter Fehler');
        setLaedt(false);
      });

    /*
     * Ein Takt, drei Abfragen: Tabelle, Spieleliste und Live-Liste. Der Server
     * hält die Daten im Cache und holt bei laufendem Spiel alle 15 s nach.
     */
    const takt = window.setInterval(() => {
      void Promise.all([
        api.spiele(konto.liga, false, verein).catch(() => null),
        api.spiele(konto.liga, true).catch(() => null),
        api.tabelle(konto.liga).catch(() => null),
      ]).then(([s2, l2, t2]) => {
        if (ab) return;
        if (s2) setSpiele(s2.spiele ?? []);
        if (l2) setLive(l2.spiele ?? []);
        if (t2) setTabelle(t2.zeilen ?? []);
      });
    }, 20_000);

    return () => { ab = true; window.clearInterval(takt); };
  }, [konto.liga, verein, laden, versuch]);

  const heute = new Date().toISOString().slice(0, 10);
  const zeile = tabelle.find((z) => {
    const n = z.team.toLowerCase();
    return n.includes(verein) || verein.includes(n.replace(/\s+[a-z]{2,4}$/i, '').trim());
  });
  const eigeneLive = live.filter(
    (s) => s.heim.name.toLowerCase().includes(verein) || s.gast.name.toLowerCase().includes(verein),
  );
  const naechstes = spiele
    .filter((s) => !s.beendet && (!s.datum || s.datum >= heute))
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)))[0];
  const letzte = letzteSpiele(spiele, 5);

  // Quelle liefert die Form-Zellen bereits neuestes zuerst — nicht umdrehen.
  const form = zeile?.form ? zeile.form.split('').slice(0, 5) : [];

  const fertig = spiele.filter((s) => s.beendet && s.heimTore != null);
  const siege = fertig.filter((s) => {
    const heim = s.heim.name.toLowerCase().includes(verein);
    return heim ? s.heimTore! > s.gastTore! : s.gastTore! > s.heimTore!;
  }).length;
  const tore = fertig.reduce((a, s) => {
    const heim = s.heim.name.toLowerCase().includes(verein);
    return a + (heim ? s.heimTore! : s.gastTore!);
  }, 0);
  const gegentore = fertig.reduce((a, s) => {
    const heim = s.heim.name.toLowerCase().includes(verein);
    return a + (heim ? s.gastTore! : s.heimTore!);
  }, 0);

  const kader = club?.kader;
  const anzahlSpieler = kader
    ? kader.torhueter.length + kader.verteidiger.length + kader.stuermer.length
    : 0;
  const durchschnittsalter = kader
    ? (() => {
        const alle = [...kader.torhueter, ...kader.verteidiger, ...kader.stuermer].filter((s) => s.alter);
        if (!alle.length) return null;
        return Math.round((alle.reduce((a, s) => a + (s.alter ?? 0), 0) / alle.length) * 10) / 10;
      })()
    : null;

  if (fehler && !laedt) {
    return (
      <div className="seite">
        <header className="seite__kopf">
          <span className="app-eyebrow">{LIGA_LABEL[konto.liga]} · Saison 2026/27</span>
          <h1 className="app-title">{konto.verein_name}</h1>
        </header>
        <div className="fehler" role="alert">
          <strong>Die Liga antwortet gerade nicht</strong>
          <span>{fehler}</span>
          <button
            type="button"
            className="app-btn app-btn--klein"
            onClick={() => { setFehler(null); setVersuch((v) => v + 1); }}
          >
            Erneut versuchen
          </button>
        </div>
      </div>
    );
  }

  if (laedt) {
    return (
      <div className="seite" aria-busy="true" aria-live="polite">
        <div className="skelett" style={{ height: 172 }} />
        <div className="skelett" style={{ height: 140 }} />
        <div className="stat-row">
          {[0, 1, 2, 3].map((i) => <div key={i} className="skelett" style={{ height: 78 }} />)}
        </div>
        <span className="leise klein">Daten werden geladen …</span>
      </div>
    );
  }

  return (
    <div className="seite">
      {/* Held: Verein, Platz, Punkte */}
      <header className="held">
        <div className="held__kopf">
          {zeile?.logo ? (
            <img src={zeile.logo} alt="" className="held__wappen" loading="lazy" />
          ) : (
            <span className="held__wappen" style={{ display: 'grid', placeItems: 'center', color: 'var(--verein)' }}>
              <Shield size={40} strokeWidth={1.4} />
            </span>
          )}
          <div style={{ minWidth: 0 }}>
            <p className="app-eyebrow" style={{ marginBottom: 8 }}>
              {LIGA_LABEL[konto.liga]} · Saison 2026/27
            </p>
            <h1 className="held__name">{konto.verein_name}</h1>
            <p className="held__bei">
              {zeile ? `${siege} Siege · ${fertig.length} Spiele gewertet` : 'Tabellenstand noch nicht gemeldet'}
            </p>
          </div>
        </div>

        <div className="held__zahl">
          <span className="held__zahlwert">{zeile ? zeile.rang : '–'}</span>
          <span className="held__zahlbei">
            {zeile ? `von ${tabelle.length} · ${zeile.punkte} Punkte` : 'Platz'}
          </span>
          {form.length > 0 && (
            <span className="form-pillen" style={{ marginLeft: 'auto', paddingBottom: 8 }} aria-label="Form der letzten fünf Spiele">
              {form.map((b, i) => (
                <span
                  key={i}
                  className={b === 'S' ? 'fk fk--s' : b === 'N' ? 'fk fk--n' : 'fk fk--u'}
                  title={b === 'S' ? 'Sieg' : b === 'N' ? 'Niederlage' : 'Unentschieden'}
                >
                  {b === 'U' ? 'U' : b}
                </span>
              ))}
            </span>
          )}
        </div>
      </header>

      {eigeneLive.length > 0 && (
        <section className="app-section" aria-label="Laufendes Spiel">
          <div className="live-band">
            <p className="live-band__label"><span className="punkt" /> Läuft gerade</p>
            {eigeneLive.map((s) => (
              <button
                key={s.id}
                type="button"
                className="duell"
                style={{ background: 'none', border: 0, color: 'inherit', cursor: 'pointer', padding: 0 }}
                onClick={() => navigate(`/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`)}
              >
                <span className="duell__team">
                  {s.heim.logo && <img src={s.heim.logo} alt="" className="duell__wappen" />}
                  <span className="duell__name">{s.heim.name}</span>
                </span>
                <span className="duell__stand">
                  {s.heimTore ?? 0}<span style={{ color: 'var(--muted)', fontSize: '0.6em' }}> : </span>{s.gastTore ?? 0}
                </span>
                <span className="duell__team">
                  {s.gast.logo && <img src={s.gast.logo} alt="" className="duell__wappen" />}
                  <span className="duell__name">{s.gast.name}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Nächstes Spiel */}
      <section className="app-section">
        <div className="app-section__head">
          <h2 className="app-section__title"><CalendarDays size={17} /> Nächstes Spiel</h2>
          {naechstes?.spieltag ? <span className="app-section__note">{naechstes.spieltag}. Spieltag</span> : null}
        </div>
        {naechstes ? (
          <Link
            to={`/duell/${encodeURIComponent(naechstes.heim.name)}/${encodeURIComponent(naechstes.gast.name)}`}
            className="app-card app-card--link"
          >
            <div className="duell">
              <span className="duell__team">
                {naechstes.heim.logo && <img src={naechstes.heim.logo} alt="" className="duell__wappen" loading="lazy" />}
                <span className="duell__name" style={{ color: 'var(--ink)' }}>{naechstes.heim.name}</span>
              </span>
              <span className="duell__vs">VS</span>
              <span className="duell__team">
                {naechstes.gast.logo && <img src={naechstes.gast.logo} alt="" className="duell__wappen" loading="lazy" />}
                <span className="duell__name" style={{ color: 'var(--ink)' }}>{naechstes.gast.name}</span>
              </span>
            </div>
            <div className="zeile zeile--zwischen" style={{ marginTop: 14 }}>
              <span className="leise klein">
                {naechstes.datum ? formatDatum(naechstes.datum) : 'Termin offen'}
                {naechstes.zeit ? ` · ${naechstes.zeit} Uhr` : ''}
              </span>
              <ArrowRight size={16} className="leise" />
            </div>
            <Countdown datum={naechstes.datum} zeit={naechstes.zeit} />
          </Link>
        ) : (
          <div className="leer">
            <strong>Kein Spiel angesetzt</strong>
            <span>Sobald der Spielplan steht, taucht die nächste Partie hier auf.</span>
          </div>
        )}
      </section>

      {/* Kennzahlen */}
      <section className="app-section" aria-label="Kennzahlen">
        <div className="stat-row">
          <div className="stat">
            <p className="stat__value">{zeile?.punkte ?? '–'}</p>
            <p className="stat__label">Punkte</p>
          </div>
          <div className="stat">
            <p className="stat__value">
              {zeile ? (
                <>
                  {zeile.tore}:{zeile.gegentore}
                  <span
                    className="klein"
                    style={{ marginLeft: 6, color: zeile.diff > 0 ? 'var(--success)' : zeile.diff < 0 ? 'var(--danger)' : 'var(--muted)' }}
                  >
                    {zeile.diff > 0 ? '+' : ''}{zeile.diff}
                  </span>
                </>
              ) : '–'}
            </p>
            <p className="stat__label">Tore : Gegentore</p>
          </div>
          <div className="stat">
            <p className="stat__value">{siege}</p>
            <p className="stat__label">Siege</p>
          </div>
          <div className="stat">
            <p className="stat__value">{durchschnittsalter ?? '–'}</p>
            <p className="stat__label">Ø Alter Kader</p>
          </div>
        </div>
      </section>

      {/* Letzte Spiele */}
      <section className="app-section">
        <div className="app-section__head">
          <h2 className="app-section__title">Letzte Spiele</h2>
          <Link to="/spiele" className="app-section__note" style={{ textDecoration: 'none' }}>Alle ansehen →</Link>
        </div>
        {letzte.length > 0 ? (
          <div className="app-list">
            {letzte.map((s) => {
              const heim = s.heim.name.toLowerCase().includes(verein);
              const eigTore = heim ? s.heimTore : s.gastTore;
              const gegTore = heim ? s.gastTore : s.heimTore;
              const gewonnen = eigTore != null && gegTore != null && eigTore > gegTore;
              return (
                <button
                  key={s.id}
                  type="button"
                  className="app-list__row"
                  onClick={() => navigate(`/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`)}
                >
                  <span className="app-list__value" style={{ width: 44 }}>
                    {s.datum ? `${s.datum.slice(8, 10)}.${s.datum.slice(5, 7)}.` : '–'}
                  </span>
                  <span className="app-list__main">
                    <span className="app-list__title">
                      {heim ? 'gegen' : 'bei'} {heim ? s.gast.name : s.heim.name}
                    </span>
                    <span className="app-list__hint">{heim ? 'Heimspiel' : 'Auswärts'}</span>
                  </span>
                  <span className="mono-zahl" style={{ fontWeight: 620 }}>
                    {eigTore}:{gegTore}
                  </span>
                  <span className={gewonnen ? 'app-badge app-badge--ok' : 'app-badge app-badge--danger'}>
                    {gewonnen ? 'S' : 'N'}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="leer">
            <strong>Noch keine Ergebnisse</strong>
            <span>Sobald gespielt wird, stehen die Partien hier.</span>
          </div>
        )}
      </section>

      {/* Kader */}
      {kader && anzahlSpieler > 0 && (
        <section className="app-section">
          <div className="app-section__head">
            <h2 className="app-section__title"><Users size={17} /> Kader</h2>
            <span className="app-section__note">{anzahlSpieler} Spieler</span>
          </div>
          <div className="app-grid app-grid--3">
            <KaderBlock titel="Torhüter" spieler={kader.torhueter} von="/" />
            <KaderBlock titel="Verteidiger" spieler={kader.verteidiger} von="/" />
            <KaderBlock titel="Stürmer" spieler={kader.stuermer} von="/" />
          </div>
        </section>
      )}

      {/* Meldungen */}
      <section className="app-section">
        <div className="app-section__head">
          <h2 className="app-section__title">Zuletzt gemeldet</h2>
          <span className="app-section__note">nur {konto.verein_name}</span>
        </div>
        {news.length > 0 ? (
          <div className="app-list">
            {news.map((n) => (
              <Link
                key={n.url}
                to={`/artikel?url=${encodeURIComponent(n.url)}`}
                className="app-list__row"
                style={{ alignItems: 'flex-start' }}
              >
                {n.bild && (
                  <img
                    src={n.bild}
                    alt=""
                    loading="lazy"
                    style={{ width: 88, height: 58, borderRadius: 'var(--radius-xs)', objectFit: 'cover', flex: 'none' }}
                  />
                )}
                <span className="app-list__main">
                  <span className="app-list__title" style={{ fontWeight: 520 }}>{n.titel}</span>
                  {n.anreisser && <span className="app-list__hint">{n.anreisser}</span>}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="leer">
            <strong>Keine eigenen Meldungen</strong>
            <span>
              Der Verein hat nichts veröffentlicht. <Link to="/news" className="marke">Liga-News ansehen</Link>
            </span>
          </div>
        )}
      </section>
    </div>
  );
}

/** Eine Kadergruppe als Karte. */
function KaderBlock({ titel, spieler, von }: { titel: string; spieler: KaderSpieler[]; von: string }) {
  if (!spieler.length) return null;
  return (
    <div className="app-card">
      <div className="app-card__head" style={{ marginBottom: 8 }}>
        <span className="app-card__title">{titel}</span>
        <span className="app-badge" style={{ marginLeft: 'auto' }}>{spieler.length}</span>
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {[...spieler].sort((a, b) => Number(a.nummer) - Number(b.nummer)).map((s) => {
          const inhalt = (
            <>
              {s.bild ? (
                <img
                  src={s.bild}
                  alt=""
                  loading="lazy"
                  style={{
                    width: 26, height: 26, borderRadius: '50%', objectFit: 'cover', objectPosition: 'top',
                    background: 'var(--surface-2)', flex: 'none',
                  }}
                />
              ) : (
                <span
                  style={{
                    display: 'grid', placeItems: 'center', width: 26, height: 26, borderRadius: '50%',
                    background: 'var(--surface-2)', color: 'var(--muted)', fontSize: 9, fontWeight: 600, flex: 'none',
                  }}
                >
                  {s.name.split(/\s+/).slice(0, 2).map((t) => t[0]).join('')}
                </span>
              )}
              <span className="mono-zahl leise" style={{ width: 18, flex: 'none', fontSize: 12 }}>{s.nummer}</span>
              <span style={{ minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }}>
                {s.name}
              </span>
              {s.alter ? <span className="leise klein mono-zahl">{s.alter}</span> : null}
            </>
          );

          return (
            <li key={`${s.nummer}-${s.name}`} style={{ borderTop: '1px solid var(--line)' }}>
              {s.slug ? (
                <Link
                  to={`/spieler/${s.slug}`}
                  state={{ von }}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', color: 'inherit', textDecoration: 'none' }}
                >
                  {inhalt}
                </Link>
              ) : (
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0' }}>{inhalt}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function formatDatum(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: 'long' });
}
