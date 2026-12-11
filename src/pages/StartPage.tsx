/**
 * Startseite: der eigene Verein auf einen Blick.
 *
 * Reihenfolge folgt dem, was man beim Öffnen wissen will:
 *   Zustand (Hero mit Platz, Punkten, Bilanz) → was jetzt läuft → nächstes
 *   Spiel → Nachbarschaft in der Tabelle → letzte Ergebnisse → Meldungen →
 *   Kader.
 *
 * Die drei Kennzahlenkacheln von 2.1 sind im Hero aufgegangen: sie zeigten
 * dieselben Zahlen noch einmal, nur größer. Dafür steht jetzt die Tabelle um
 * den eigenen Platz — Punkte allein sagen nicht, ob man oben dran ist.
 */

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Radio, Shield, Users } from 'lucide-react';
import { Countdown } from '../components/Countdown';
import {
  api, LIGA_LABEL, type ClubInfo, type Konto, type News, type Spiel, type TabellenZeile,
} from '../lib/api';
import { clubIdFuer } from '../lib/api';
import { letzteSpiele } from '../lib/spiele';

export default function StartPage({ konto }: { konto: Konto }) {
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
    setNews((n.news ?? []).slice(0, 4));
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
     * Ein Takt, drei Abfragen: Tabelle, Spielplan und Live-Liste. Der Server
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

    /* Zurück aus dem Hintergrund sofort nachsehen (installierte App). */
    const beiSichtbar = () => {
      if (document.visibilityState === 'visible') void laden().catch(() => {});
    };
    document.addEventListener('visibilitychange', beiSichtbar);

    return () => {
      ab = true;
      window.clearInterval(takt);
      document.removeEventListener('visibilitychange', beiSichtbar);
    };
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
    .sort((a, b) => String(a.datum).localeCompare(String(b.datum)) || String(a.zeit ?? '').localeCompare(String(b.zeit ?? '')))[0];
  const letzte = letzteSpiele(spiele, 5);

  /* „Zuletzt 7:2 bei …" — der Hero sagt damit etwas, was sonst nirgends steht. */
  const zuletzt = letzte[0];
  const zuletztText = (() => {
    if (!zuletzt || zuletzt.heimTore == null || zuletzt.gastTore == null) return null;
    const heim = zuletzt.heim.name.toLowerCase().includes(verein);
    const mein = heim ? zuletzt.heimTore : zuletzt.gastTore;
    const gegnerTore = heim ? zuletzt.gastTore : zuletzt.heimTore;
    const gegner = heim ? zuletzt.gast.name : zuletzt.heim.name;
    return `Zuletzt ${mein}:${gegnerTore} ${heim ? 'gegen' : 'bei'} ${gegner}`;
  })();

  // Quelle liefert die Form-Zellen bereits neuestes zuerst — nicht umdrehen.
  const form = zeile?.form ? zeile.form.split('').slice(0, 5) : [];

  const fertig = spiele.filter((s) => s.beendet && s.heimTore != null && s.gastTore != null);
  let siege = 0;
  let niederlagen = 0;
  for (const s of fertig) {
    const heim = s.heim.name.toLowerCase().includes(verein);
    const eigen = heim ? s.heimTore! : s.gastTore!;
    const gegner = heim ? s.gastTore! : s.heimTore!;
    if (eigen > gegner) siege += 1;
    else if (eigen < gegner) niederlagen += 1;
  }
  const unentschieden = fertig.length - siege - niederlagen;
  const tore = fertig.reduce((a, s) => {
    const heim = s.heim.name.toLowerCase().includes(verein);
    return a + (heim ? s.heimTore! : s.gastTore!);
  }, 0);
  const gegentore = fertig.reduce((a, s) => {
    const heim = s.heim.name.toLowerCase().includes(verein);
    return a + (heim ? s.gastTore! : s.heimTore!);
  }, 0);

  /* Tabelle um den eigenen Platz: zwei davor, zwei dahinter. */
  const naehe = zeile
    ? tabelle.filter((z) => z.rang >= zeile.rang - 2 && z.rang <= zeile.rang + 2)
    : [];

  const gegnerRang = naechstes
    ? tabelle.find((z) => {
        const name = (n: string) => n.toLowerCase().replace(/\s+[a-z]{2,4}$/i, '').trim();
        const g = name(naechstes.gast.name.toLowerCase().includes(verein) ? naechstes.heim.name : naechstes.gast.name);
        return name(z.team.toLowerCase()).includes(g) || g.includes(name(z.team.toLowerCase()));
      })
    : undefined;

  const kader = club?.kader;
  const kaderZahl = {
    torhueter: kader?.torhueter.length ?? 0,
    verteidiger: kader?.verteidiger.length ?? 0,
    stuermer: kader?.stuermer.length ?? 0,
  };
  const anzahlSpieler = kaderZahl.torhueter + kaderZahl.verteidiger + kaderZahl.stuermer;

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
        <div className="skelett" style={{ height: 210 }} />
        <div className="skelett" style={{ height: 132 }} />
        <div className="skelett" style={{ height: 168 }} />
        <span className="leise klein">Daten werden geladen …</span>
      </div>
    );
  }

  return (
    <div className="seite">
      {/* Held: Verein, Platz, Punkte, Bilanz */}
      <header className="held">
        <div className="held__kopf">
          {zeile?.logo ? (
            <img src={zeile.logo} alt="" className="held__wappen" loading="lazy" />
          ) : (
            <span className="held__wappen" style={{ display: 'grid', placeItems: 'center', color: 'var(--verein)' }}>
              <Shield size={38} strokeWidth={1.3} />
            </span>
          )}
          <div style={{ minWidth: 0 }}>
            <p className="app-eyebrow" style={{ marginBottom: 8 }}>
              {LIGA_LABEL[konto.liga]} · Saison 2026/27
            </p>
            <h1 className="held__name">{konto.verein_name}</h1>
            <p className="held__bei">
              {zuletztText ?? (zeile ? `${zeile.spiele} Spiele gespielt` : 'Tabellenstand noch nicht gemeldet')}
            </p>
          </div>
        </div>

        <div className="held__zahl">
          <span className="held__zahlblock">
            <span className="held__label">Platz</span>
            <span className="held__zahlwert">{zeile ? zeile.rang : '–'}</span>
          </span>
          <span className="held__zahlbei">
            {zeile ? `von ${tabelle.length} Vereinen` : 'Tabellenstand fehlt'}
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

        <div className="held__daten">
          <div>
            <span className="held__label">Punkte</span>
            <span className="held__wert">{zeile?.punkte ?? '–'}</span>
          </div>
          <div>
            <span className="held__label">Bilanz</span>
            <span className="held__wert">
              {siege}<span className="held__klein">S</span> {niederlagen}<span className="held__klein">N</span>
              {unentschieden > 0 && <> {unentschieden}<span className="held__klein">U</span></>}
            </span>
          </div>
          <div>
            <span className="held__label">Tore</span>
            <span className="held__wert">
              {tore}:{gegentore}
              <span
                className="held__klein"
                style={{ color: tore - gegentore > 0 ? 'var(--success)' : tore - gegentore < 0 ? 'var(--danger)' : 'var(--muted)' }}
              >
                {tore - gegentore > 0 ? '+' : ''}{tore - gegentore}
              </span>
            </span>
          </div>
        </div>
      </header>

      {eigeneLive.length > 0 && (
        <section className="app-section" aria-label="Laufendes Spiel">
          <div className="live-band">
            <p className="live-band__label"><span className="punkt" /> Läuft gerade</p>
            {eigeneLive.map((s) => (
              <Link
                key={s.id}
                to={`/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`}
                className="duell"
                style={{ textDecoration: 'none' }}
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
              </Link>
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
                {gegnerRang ? ` · Gegner ${gegnerRang.rang}.` : ''}
              </span>
              <ArrowRight size={16} className="leise" aria-hidden="true" />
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

      {/* Tabelle um den eigenen Platz */}
      {naehe.length > 0 && (
        <section className="app-section">
          <div className="app-section__head">
            <h2 className="app-section__title">Tabelle</h2>
            <Link to="/tabelle" className="app-section__note" style={{ textDecoration: 'none' }}>Ganze Tabelle →</Link>
          </div>
          <div className="naehe">
            {naehe.map((z) => {
              const ich = z.rang === zeile?.rang;
              const name = z.team.replace(/\s+[A-Z]{2,4}$/, '');
              return (
                <Link
                  key={z.team}
                  to={`/verein/${encodeURIComponent(z.team)}`}
                  className={`naehe__zeile${ich ? ' naehe__ich' : ''}`}
                  aria-current={ich ? 'true' : undefined}
                >
                  <span className="naehe__rang">{z.rang}</span>
                  {z.logo
                    ? <img src={z.logo} alt="" className="naehe__wappen" loading="lazy" />
                    : <span className="naehe__wappen" />}
                  <span className="naehe__name">{name}</span>
                  <span className="naehe__punkte">{z.punkte}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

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
              const mein = heim ? s.heimTore : s.gastTore;
              const gegner = heim ? s.gastTore : s.heimTore;
              const art = mein == null || gegner == null ? null : mein > gegner ? 'S' : mein < gegner ? 'N' : 'U';
              return (
                <Link
                  key={s.id}
                  to={`/spiel/${s.id}?heim=${encodeURIComponent(s.heim.name)}&gast=${encodeURIComponent(s.gast.name)}`}
                  className="app-list__row"
                >
                  <span className={`app-badge app-badge--${art === 'S' ? 'ok' : art === 'N' ? 'danger' : 'warn'}`} style={{ width: 26, justifyContent: 'center' }}>
                    {art ?? '–'}
                  </span>
                  <span className="app-list__main">
                    <span className="app-list__title">
                      {heim ? 'gegen' : 'bei'} {heim ? s.gast.name : s.heim.name}
                    </span>
                    <span className="app-list__hint">
                      {s.datum ? formatDatum(s.datum) : 'Datum fehlt'} · {heim ? 'Heimspiel' : 'Auswärts'}
                    </span>
                  </span>
                  {/* Ergebnis in eigener Richtung: „7:2 bei …" liest sich ohne
                      Nachdenken als Sieg. */}
                  <span className="spiel-ergebnis">
                    <span className="spiel-ergebnis__zahl">{mein ?? '–'}:{gegner ?? '–'}</span>
                  </span>
                </Link>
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

      {/* Kader: Zahlen statt 25 Zeilen. Wer Namen sucht, geht in den Verein. */}
      {kader && anzahlSpieler > 0 && (
        <section className="app-section">
          <div className="app-section__head">
            <h2 className="app-section__title"><Users size={17} /> Kader</h2>
            <Link
              to={`/verein/${encodeURIComponent(konto.verein_name)}`}
              className="app-section__note"
              style={{ textDecoration: 'none' }}
            >
              Kader ansehen →
            </Link>
          </div>
          <div className="kader-kurz">
            <span><b>{kaderZahl.torhueter}</b> Torhüter</span>
            <span><b>{kaderZahl.verteidiger}</b> Verteidiger</span>
            <span><b>{kaderZahl.stuermer}</b> Stürmer</span>
            <span><b>{anzahlSpieler}</b> Spieler</span>
          </div>
        </section>
      )}

      {eigeneLive.length > 0 && (
        <p className="leise klein" style={{ margin: 0 }}>
          <Radio size={12} /> Live-Stand aktualisiert sich alle 20 Sekunden.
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
