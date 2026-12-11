import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Shirt } from 'lucide-react';
import { api } from '../lib/api';

type Spieler = {
  nummer: string;
  name: string;
  position: string;
  bild?: string;
  slug?: string;
};

type Reihe = {
  label: string;
  art?: 'start' | 'reihe' | 'torhueter';
  spieler: Spieler[];
};

export type LineupTeam = { team: string; reihen: Reihe[] };

/** Nachname für die Anzeige — der volle Name ist in der Zeile zu lang. */
function kurz(name: string): string {
  const teile = name.trim().split(/\s+/);
  return teile.length > 1 ? teile[teile.length - 1] : name;
}

/**
 * Ein Spieler als Kachel: Bild, Nummer, Nachname.
 *
 * Das Bild vom Spielerbogen ist nur 100 × 133 px und wirkt dadurch unscharf.
 * Deshalb wird über `/api/del2/spielerfoto/<slug>` die größere Variante
 * (200 × 266) nachgeladen; bis die da ist, steht das kleine Bild.
 */
function Kachel({ s, herkunft }: { s: Spieler; herkunft?: string }) {
  /**
   * `geprueft` unterscheidet „noch nicht geladen" von „kein brauchbares Foto".
   * Ohne diese Unterscheidung fiel die Anzeige auf das kleine Bogenbild
   * zurück, das bei manchen Spielern nur ein transparenter Platzhalter ist.
   */
  const [foto, setFoto] = useState<string | null>(null);
  const [geprueft, setGeprueft] = useState(!s.slug);

  useEffect(() => {
    if (!s.slug) return;
    let ab = false;
    api
      .spielerFoto(s.slug)
      .then((r) => {
        if (ab) return;
        if (r?.url) setFoto(r.url);
        setGeprueft(true);
      })
      .catch(() => {
        if (!ab) setGeprueft(true);
      });
    return () => {
      ab = true;
    };
  }, [s.slug]);

  /* Geprüft und kein Foto: Nummernkreis. Sonst das (große) Bild. */
  const bild = foto ?? (geprueft ? null : s.bild);

  const inhalt = (
    <>
      <span className="lineup-kachel__bild">
        {bild ? (
          /*
           * Kein loading="lazy": die Kacheln stehen unterhalb des ersten
           * Sichtbereichs, dadurch lud der Browser die Bilder nicht und die
           * Fläche blieb leer. Die Bilder sind klein (20-90 KB).
           */
          <img src={bild} alt={s.name} decoding="async" />
        ) : (
          <span className="lineup-kachel__placeholder">{s.nummer}</span>
        )}
      </span>
      <span className="lineup-kachel__name">
        <span className="lineup-kachel__nummer">{s.nummer}</span>
        <span className="lineup-kachel__kurz">{kurz(s.name)}</span>
      </span>
    </>
  );

  return s.slug ? (
    <Link
      to={`/spieler/${encodeURIComponent(s.slug)}`}
      state={herkunft ? { von: herkunft } : undefined}
      className="lineup-kachel lineup-kachel--link"
      title={s.name}
    >
      {inhalt}
    </Link>
  ) : (
    <div className="lineup-kachel" title={s.name}>
      {inhalt}
    </div>
  );
}

/**
 * Kader als LINE UP-Blatt.
 *
 * Aufbau wie auf einem Mannschaftsbogen:
 *
 *   Torhüter   eigener Abschnitt oben
 *   S1, S2 …   Sturmreihen
 *   V1, V2 …   Verteidigerpaare — eigener Abschnitt, optisch vom Sturm getrennt
 *
 * Die Starting Six erscheint hier **nicht**, die steht bereits als Grafik
 * darüber. Torhüter stehen nicht in den Reihen, weil sie nicht durchwechseln.
 *
 * Grundlage sind ausschließlich die Reihen von del-2.org. Innerhalb einer Reihe
 * werden Torhüter abgetrennt und die Feldspieler nach Position in Sturm und
 * Abwehr sortiert — beides steht so in der Quelle, es wird nichts ergänzt.
 */
export function LineupBlatt({
  heim,
  gast,
  herkunft,
}: {
  heim: LineupTeam | null;
  gast: LineupTeam | null;
  herkunft?: string;
}) {
  // 0 = Heim, 1 = Gast. Start beim Heimteam.
  const [seite, setSeite] = useState<0 | 1>(0);

  const teams = [heim, gast];
  const aktiv = teams[seite];
  const gibtBeide = !!heim?.reihen?.length && !!gast?.reihen?.length;

  if (!heim?.reihen?.length && !gast?.reihen?.length) return null;

  /*
   * Die Starting Six fällt weg (steht schon als Grafik oben). Aus dem Rest
   * werden Torhüter gesammelt und die Feldspieler je Reihe nach Sturm und
   * Abwehr getrennt.
   */
  const reihen = (aktiv?.reihen ?? []).filter((r) => !/starting/i.test(r.label));

  const torhueter: Spieler[] = [];
  const sturmBloecke: Spieler[][] = [];
  const abwehrBloecke: Spieler[][] = [];

  for (const r of reihen) {
    for (const s of r.spieler ?? []) {
      if (/^G$/i.test(s.position) && !torhueter.some((x) => x.nummer === s.nummer)) {
        torhueter.push(s);
      }
    }

    const feld = (r.spieler ?? []).filter((s) => !/^G$/i.test(s.position));
    /*
     * Eine Zeile der Quelle enthält beides: das Verteidigerpaar und die
     * Sturmreihe (gespiegelte Eisaufstellung). Deshalb entstehen daraus zwei
     * Blöcke — erst Sturm, dann Abwehr.
     */
    const sturm = feld.filter((s) => !/^D$/i.test(s.position));
    const abwehr = feld.filter((s) => /^D$/i.test(s.position));

    if (sturm.length) sturmBloecke.push(sturm);
    if (abwehr.length) abwehrBloecke.push(abwehr);
  }

  /*
   * Formationen: je Quelle-Zeile ein Paar aus Sturm und Abwehr.
   *
   * Die Quelle liefert pro Reihe beides zusammen (gespiegelte Eisaufstellung):
   *   [G, D, D, F, F, F]
   * Der Torwart wird vorher aussortiert, danach bleiben 3 Stürmer und 2
   * Verteidiger — genau eine Reihe. Fehlt in einer Zeile eine Seite (die
   * 4. Reihe hat oft nur Angreifer), wird sie trotzdem gezeigt; die Lücken
   * füllt die Darstellung mit Platzhaltern, damit die Spalten bündig bleiben.
   */
  const formationen = Array.from({ length: Math.max(sturmBloecke.length, abwehrBloecke.length) }).map(
    (_, i) => ({ sturm: sturmBloecke[i] ?? [], abwehr: abwehrBloecke[i] ?? [] }),
  );

  return (
    <section className="app-card">
      <div className="lineup-kopf">
        <h2 className="app-section__title flex items-center gap-2">
          <Shirt size={16} className="text-accent" /> Kader
        </h2>

        {gibtBeide && (
          <div className="lineup-schalter">
            <button
              type="button"
              className="lineup-schalter__pfeil"
              onClick={() => setSeite(0)}
              disabled={seite === 0}
              aria-label={`Kader von ${heim?.team ?? 'Heimteam'} anzeigen`}
              title={heim?.team ?? undefined}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="lineup-schalter__pfeil"
              onClick={() => setSeite(1)}
              disabled={seite === 1}
              aria-label={`Kader von ${gast?.team ?? 'Gastteam'} anzeigen`}
              title={gast?.team ?? undefined}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>

      <p className="lineup-teamname">{aktiv?.team ?? '—'}</p>

      {/* Torhüter zuerst, eigener Abschnitt */}
      {torhueter.length > 0 && (
        <div className="lineup-abschnitt">
          <p className="lineup-abschnitt__titel">Torhüter</p>
          <div className="lineup-reihe lineup-reihe--tor">
            {torhueter.map((s) => (
              <Kachel key={`tw-${s.nummer}`} s={s} herkunft={herkunft} />
            ))}
          </div>
        </div>
      )}

      {/*
       * Eine Formation = eine Zeile: 3 Stürmer, Trennstrich, 2 Verteidiger.
       *
       * Vorher standen Sturm und Abwehr in zwei getrennten Spalten mit eigener
       * Kopfzeile — man musste zwischen links und rechts springen und konnte
       * nicht sehen, wer zusammenspielt. Jetzt die Reihe als Ganzes, wie auf
       * einem Mannschaftsbogen: die drei Angreifer nebeneinander, ein senkrechter
       * Strich als Grenze, dahinter das Verteidigerpaar.
       */}
      {formationen.length > 0 && (
        <div className="ln">
          <div className="ln__kopf">
            <span className="ln__kopf-label">Reihe</span>
            <span className="ln__kopf-sturm">Sturm</span>
            <span className="ln__kopf-abwehr">Abwehr</span>
          </div>

          {formationen.map((f, i) => (
            <div key={`formation-${i}`} className="ln__zeile">
              <span className="ln__label">{i + 1}</span>

              <div className="ln__sturm">
                {f.sturm.map((s) => (
                  <Kachel key={`s${i}-${s.nummer}`} s={s} herkunft={herkunft} />
                ))}
                {/* Auffüllen, damit die Abwehr in jeder Zeile an derselben Stelle steht */}
                {Array.from({ length: Math.max(0, 3 - f.sturm.length) }).map((_, k) => (
                  <span key={`sl${k}`} className="ln__platz" aria-hidden />
                ))}
              </div>

              <span className="ln__trenner" aria-hidden />

              <div className="ln__abwehr">
                {f.abwehr.map((s) => (
                  <Kachel key={`v${i}-${s.nummer}`} s={s} herkunft={herkunft} />
                ))}
                {Array.from({ length: Math.max(0, 2 - f.abwehr.length) }).map((_, k) => (
                  <span key={`vl${k}`} className="ln__platz" aria-hidden />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {!torhueter.length && !sturmBloecke.length && !abwehrBloecke.length && (
        <p className="aufstellung-leer">Für dieses Team liegt keine Aufstellung vor.</p>
      )}

      <p className="lineup-fuss">
        {gibtBeide ? 'Mit den Pfeilen wechselst du zum anderen Team. ' : ''}
        Besetzung wie von del-2.org veröffentlicht. Spieler antippen öffnet das Profil.
      </p>
    </section>
  );
}
