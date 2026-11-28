/**
 * Spielerprofil.
 *
 * del-2.org liefert zu einem Spieler deutlich mehr als die Zahlen einer
 * Tabelle. Gezeigt wird deshalb:
 *
 *   - Kopf mit Foto, Nummer, Verein, Position, Nationalität sowie Alter mit
 *     Geburtsdatum, Geburtsort, Größe, Gewicht und Fanghand.
 *   - Kacheln der laufenden Saison (bei Torhütern GAA, SV%, Shutouts, Minuten,
 *     bei Feldspielern Tore, Assists, Punkte, Strafen).
 *   - Die letzten fünf Einsätze mit Ergebnis, Einzelwerten und Link zum Spiel.
 *   - Game Logs Spiel für Spiel, DEL2-Karriere und der komplette Werdegang
 *     (Stationen von eliteprospects, wie sie del-2.org einbindet).
 *   - Meldungen, in denen der Spieler vorkommt.
 */

import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, ExternalLink, Newspaper, User, X } from 'lucide-react';
import { api, type Konto, type SpielerInfo } from '../lib/api';

function datumKurz(iso: string | null): string {
  if (!iso) return '—';
  return `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
}

export default function SpielerPage({ konto }: { konto: Konto }) {
  const { slug } = useParams<{ slug: string }>();
  const ort = useLocation();
  const [p, setP] = useState<SpielerInfo | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [bildGross, setBildGross] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let ab = false;
    setP(null);
    api
      .spieler(slug)
      .then((r) => { if (!ab) setP(r); })
      .catch((e) => { if (!ab) setFehler(e instanceof Error ? e.message : 'Spieler nicht ladbar.'); });
    return () => { ab = true; };
  }, [slug]);

  if (fehler) {
    return (
      <section className="app-container py-10">
        <p className="app-card text-sm text-danger">{fehler}</p>
      </section>
    );
  }

  if (!p) return <p className="app-container py-10 text-sm text-muted">Spieler wird geladen …</p>;

  const verein = p.club || konto.verein_name;

  /*
   * Zurück dorthin, wo der Spieler angeklickt wurde: von der Startseite zurück
   * zur Startseite, von der Vereinsseite zurück zum Verein. Die Herkunft reist
   * als `state.von` mit dem Link; fehlt sie (z. B. geteilter Link), landet man
   * auf der Vereinsseite.
   */
  const von = (ort.state as { von?: string } | null)?.von;
  const zurueckZiel = von ?? `/verein/${encodeURIComponent(verein)}`;
  /*
   * Beschriftung passend zum Ziel: von der Spielseite kommt man zur
   * Aufstellung zurück, nicht zum Verein. Vorher stand dort immer „Zurück zu
   * <Verein>", obwohl der Link auf das Spiel führte.
   */
  const zurueckText = !von
    ? `Zurück zu ${verein}`
    : von === '/'
      ? 'Zurück zur Startseite'
      : von.startsWith('/spiel/')
        ? 'Zurück zum Spiel'
        : von.startsWith('/duell/')
          ? 'Zurück zum Vergleich'
          : `Zurück zu ${verein}`;

  /**
   * Persönliche Angaben — nur was wirklich gefüllt ist und zur Position passt.
   *
   * Früher standen hier sechs feste Kacheln; fehlte ein Wert, blieb eine graue
   * Fläche stehen. Die Fanghand ist bei Feldspielern ohne Aussage, ein
   * „0 kg" oder „—" ist kein Füllwert. Solche Felder fallen jetzt weg.
   */
  const sinnvoll = (wert: string | null | undefined): boolean => {
    if (!wert) return false;
    const sauber = wert.trim();
    return sauber !== '' && sauber !== '—' && sauber !== '-' && sauber !== '0' && sauber !== 'k. A.';
  };
  const istTorwart = /torh|goalie|^g$/i.test((p.position ?? '').trim());
  const fakten: Array<{ label: string; wert: string; zusatz: string }> = [];

  if (p.alter) {
    fakten.push({ label: 'Alter', wert: `${p.alter}`, zusatz: p.geburtstag ? `(${datumKurz(p.geburtstag)})` : '' });
  }
  if (sinnvoll(p.geburtsort)) {
    fakten.push({ label: 'Geburtsort', wert: p.geburtsort as string, zusatz: '' });
  }
  if (p.groesse) {
    fakten.push({ label: 'Größe', wert: `${p.groesse} cm`, zusatz: '' });
  }
  if (p.gewicht) {
    fakten.push({ label: 'Gewicht', wert: `${p.gewicht} kg`, zusatz: '' });
  }
  /* Fanghand gibt es nur bei Torhütern — bei Feldspielern wäre die Kachel leer. */
  if (istTorwart && sinnvoll(p.fanghand)) {
    fakten.push({ label: 'Fanghand', wert: p.fanghand as string, zusatz: '' });
  }
  if (sinnvoll(p.vertrag)) {
    fakten.push({ label: 'Vertrag bis', wert: p.vertrag as string, zusatz: '' });
  }

  return (
    <>
      <section className="app-container pt-6 pb-4">
        <Link
          to={zurueckZiel}
          className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent"
        >
          <ArrowLeft size={14} /> {zurueckText}
        </Link>
      </section>

      {/* Kopf */}
      <section className="app-container pb-4">
        <div className="spieler-hero">
          {p.foto ? (
            <button
              type="button"
              onClick={() => setBildGross(true)}
              className="spieler-hero__foto"
              aria-label="Spielerbild groß anzeigen"
            >
              <img src={p.foto} alt={p.name} loading="lazy" />
              <span className="spieler-hero__nr">#{p.nummer || '–'}</span>
            </button>
          ) : (
            <span className="spieler-hero__foto spieler-hero__foto--leer">
              <User size={30} />
              {p.nummer && <span className="spieler-hero__nr">#{p.nummer}</span>}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="spieler-hero__name">{p.name}</h1>
            <p className="spieler-hero__rolle">{p.position || 'Spieler'}</p>
            {p.club && (
              <Link to={`/verein/${encodeURIComponent(p.club)}`} className="spieler-hero__club">
                {p.clubLogo && <img src={p.clubLogo} alt="" />}
                {p.club}
                <ChevronRight size={12} />
              </Link>
            )}
            <div className="spieler-badges">
              {p.nation && (
                <span className="spieler-badge">
                  {p.nationFlagge && <img src={p.nationFlagge} alt="" />}
                  {p.nation}
                </span>
              )}
              {p.saisonLabel && <span className="spieler-badge">{p.saisonLabel}</span>}
            </div>
          </div>
        </div>

        {fakten.length > 0 && (
          <div className="spieler-fakten">
            {fakten.map((f) => (
              <div key={f.label} className="spieler-fakt">
                <p className="spieler-fakt__label">{f.label}</p>
                <p className="spieler-fakt__wert">
                  {f.wert}
                  {f.zusatz && <span className="spieler-fakt__zusatz"> {f.zusatz}</span>}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bild groß */}
      {bildGross && p.foto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setBildGross(false)}
          role="presentation"
        >
          <button
            type="button"
            onClick={() => setBildGross(false)}
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white"
            aria-label="Schließen"
          >
            <X size={20} />
          </button>
          <img
            src={p.foto}
            alt={p.name}
            className="max-h-[85vh] max-w-full rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Saisonkacheln */}
      {p.saisonWerte.length > 0 && (
        <section className="app-container pb-7">
          <h2 className="app-section-title">Diese Saison</h2>
          <div className="spieler-kacheln mt-3">
            {p.saisonWerte.map((w) => (
              <div key={w.label} className="spieler-kachel">
                <p className="spieler-kachel__wert">{w.wert}</p>
                <p className="spieler-kachel__label">{w.label}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Letzte fünf Spiele */}
      {p.letzte.length > 0 && (
        <section className="app-container pb-7">
          <h2 className="app-section-title">Letzte Einsätze</h2>
          <div className="spieler-tabelle mt-3">
            {p.letzte.map((s) => {
              const inhalt = (
                <>
                  <span className={`spieler-spiel__art spieler-spiel__art--${s.art.toLowerCase()}`}>{s.art}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{s.gegner}</span>
                    <span className="block text-[10px] text-muted">{datumKurz(s.datum)}</span>
                  </span>
                  <span className="spieler-spiel__ergebnis">{s.ergebnis}</span>
                  <span className="spieler-spiel__werte">
                    {s.werte.map((w) => (
                      <span key={w.label} className="spieler-spiel__wert">
                        <b>{w.wert}</b>
                        <span>{w.label}</span>
                      </span>
                    ))}
                  </span>
                </>
              );
              return s.spielId ? (
                <Link
                  key={`${s.datum}-${s.spielId}`}
                  to={`/spiel/${s.spielId}?heim=${encodeURIComponent(p.club ?? '')}&gast=${encodeURIComponent(s.gegner.replace(/^[@vs.\s]+/i, ''))}`}
                  className="spieler-spiel"
                >
                  {inhalt}
                </Link>
              ) : (
                <div key={`${s.datum}-${s.ergebnis}`} className="spieler-spiel">{inhalt}</div>
              );
            })}
          </div>
        </section>
      )}

      {/* Game Logs */}
      {p.spiele.length > 0 && (
        <section className="app-container pb-7">
          <h2 className="app-section-title">Alle Spiele</h2>
          <div className="spieler-tabelle mt-3">
            <table>
              <thead>
                <tr>
                  <th className="text-left">Datum</th>
                  <th className="text-left">Gegner</th>
                  {p.spalten.map((s) => (
                    <th key={s} className="text-right">{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.spiele.map((s, i) => (
                  <tr key={`${s.datum}-${i}`}>
                    <td className="text-muted">{s.datum.slice(8, 10)}.{s.datum.slice(5, 7)}.</td>
                    <td>
                      <span className="text-[9px] uppercase tracking-wide text-muted">{s.heim ? 'vs' : '@'}</span>{' '}
                      {s.gegner}
                    </td>
                    {s.werte.map((w, j) => (
                      <td key={j} className="text-right">{w}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* DEL2-Karriere */}
      {p.saisonen.length > 0 && (
        <section className="app-container pb-7">
          <h2 className="app-section-title">DEL2-Karriere</h2>
          <div className="spieler-tabelle mt-3">
            <table>
              <thead>
                <tr>
                  <th className="text-left">Saison</th>
                  <th className="text-left">Club</th>
                  {p.saisonSpalten.map((s) => (
                    <th key={s} className="text-right">{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.saisonen.map((s, i) => (
                  <tr key={`${s.saison}-${i}`}>
                    <td className="tabular-nums text-muted">{s.saison}</td>
                    <td>
                      {s.club}
                      {s.runde && <span className="block text-[9.5px] text-muted">{s.runde}</span>}
                    </td>
                    {s.werte.map((w, j) => (
                      <td key={j} className="text-right">{w}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Kompletter Werdegang — leere Spalten fliegen raus, sonst muss man auf dem
          Handy seitlich schieben, um an die Playoff-Werte zu kommen. */}
      {p.karriere.zeilen.length > 0 && (() => {
        const zeilen = p.karriere.zeilen.map((z) => z.map((w) => w.replace(/&nbsp;/g, '').trim()));
        const kopf = p.karriere.spalten.map((s) => s.replace(/&nbsp;/g, '').trim());
        const behalten = kopf
          .map((_, i) => i)
          .filter((i) => zeilen.some((z) => (z[i] ?? '') !== '' && z[i] !== '|'));
        return (
          <section className="app-container pb-7">
            <h2 className="app-section-title">Werdegang</h2>
            <div className="spieler-tabelle mt-3">
              <table>
                <thead>
                  <tr>
                    {behalten.map((i) => (
                      <th key={`k-${i}`} className={i <= 2 ? 'text-left' : 'text-right'}>
                        {kopf[i] || '·'}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {zeilen.map((z, r) => (
                    <tr key={r}>
                      {behalten.map((i) => (
                        <td key={`${r}-${i}`} className={i <= 2 ? 'text-left' : 'text-right'}>
                          {z[i]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 flex items-center gap-1 text-[10px] text-muted">
              Stationen und Werte von eliteprospects.com, eingebunden über del-2.org
              <a href="https://www.eliteprospects.com" target="_blank" rel="noopener" className="text-accent">
                <ExternalLink size={10} />
              </a>
            </p>
          </section>
        );
      })()}

      {/* News zum Spieler */}
      {p.news.length > 0 && (
        <section className="app-container pb-10">
          <h2 className="app-section-title flex items-center gap-2">
            <Newspaper size={16} className="text-accent" /> Meldungen
          </h2>
          <div className="app-card mt-3 p-0">
            {p.news.map((n) => (
              <Link key={n.url} to={`/artikel?url=${encodeURIComponent(n.url)}`} className="spieler-news">
                {n.bild && <img src={n.bild} alt="" loading="lazy" />}
                <span className="min-w-0">
                  <span className="block leading-snug">{n.titel}</span>
                  {n.datum && <span className="mt-0.5 block text-[10px] text-muted">{datumKurz(n.datum)}</span>}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
