import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import type { SpielerStatZeile } from '../lib/api';

/**
 * Spielerstats je Team aus der Boxscore-Seite.
 *
 * Warum das eine eigene Karte ist: die Zahlen (Tore, Assists, +/−, Bullys,
 * Schüsse, Eiszeit, Strafen) stehen schon in jeder Antwort der Spielseite,
 * wurden aber nie angezeigt. Torhüter haben eigene Spalten, deshalb zwei
 * Tabellen je Team.
 */

type TeamBlock = {
  team: 'heim' | 'gast';
  feld: SpielerStatZeile[];
  torhueter: SpielerStatZeile[];
};

type Props = {
  stats: TeamBlock[];
  heim: string;
  gast: string;
  heimKurz: string | null;
  gastKurz: string | null;
};

const leer = (v: number | null | undefined) => (v == null ? '–' : String(v));

export function SpielerStats({ stats, heim, gast, heimKurz, gastKurz }: Props) {
  const [seite, setSeite] = useState<'heim' | 'gast'>('heim');
  const block = stats.find((s) => s.team === seite) ?? stats[0];
  if (!block) return null;

  const name = block.team === 'heim' ? heim : gast;
  const kurz = (block.team === 'heim' ? heimKurz : gastKurz) ?? name;

  /*
   * Die Quelle liefert für Feldspieler keine Eiszeit (immer „00:00"); eine
   * Spalte voller Nullen sieht nach Fehler aus. Sie erscheint deshalb nur,
   * wenn wirklich Zeiten da sind. Die Torhüter haben immer welche (MIP).
   */
  const zeigeZeit = block.feld.some((s) => s.eiszeit != null && s.eiszeit !== '00:00');
  const hinweis = [
    'Schüsse',
    zeigeZeit ? 'Eiszeit' : null,
    'Strafen',
    'Bullys',
  ].filter(Boolean).join(', ');

  return (
    <section className="app-card">
      <div className="app-card__head">
        <span className="app-card__icon"><Users size={16} /></span>
        <h2 className="app-card__title">Spielerstats</h2>
      </div>

      {stats.length > 1 && (
        <div className="chip-reihe" role="group" aria-label="Mannschaft wählen" style={{ marginBottom: 12 }}>
          {(['heim', 'gast'] as const).map((wahl) => (
            <button
              key={wahl}
              type="button"
              className={`chip${block.team === wahl ? ' is-active' : ''}`}
              onClick={() => setSeite(wahl)}
              aria-pressed={block.team === wahl}
            >
              {wahl === 'heim' ? heim : gast}
            </button>
          ))}
        </div>
      )}

      {block.feld.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table className="app-tabelle spieler-stats">
            <thead>
              <tr>
                <th>#</th>
                <th>Spieler</th>
                <th title="Tore">T</th>
                <th title="Assists">A</th>
                <th title="Punkte">P</th>
                <th title="Plus/Minus">+/−</th>
                <th title="Schüsse aufs Tor">SOG</th>
                {zeigeZeit && <th title="Eiszeit">TOI</th>}
                <th title="Strafminuten">PIM</th>
                <th title="Bullys gewonnen/verloren">BUL</th>
              </tr>
            </thead>
            <tbody>
              {block.feld.map((s) => (
                <tr key={`${s.nummer}-${s.name}`}>
                  <td className="leise">{s.nummer}</td>
                  <td className="spieler-stats__name">
                    {s.slug ? <Link to={`/spieler/${encodeURIComponent(s.slug)}`}>{s.name}</Link> : s.name}
                  </td>
                  <td>{leer(s.tore)}</td>
                  <td>{leer(s.assists)}</td>
                  <td style={{ fontWeight: 650 }}>{leer(s.punkte)}</td>
                  <td>{s.plusMinus == null ? '–' : s.plusMinus > 0 ? `+${s.plusMinus}` : String(s.plusMinus)}</td>
                  <td>{leer(s.schuesse)}</td>
                  {zeigeZeit && <td className="leise">{s.eiszeit ?? '–'}</td>}
                  <td>{leer(s.strafminuten)}</td>
                  <td className="leise">
                    {s.bullysGewonnen == null && s.bullysVerloren == null
                      ? '–'
                      : `${s.bullysGewonnen ?? 0}/${s.bullysVerloren ?? 0}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="app-label spieler-stats__hinweis" style={{ marginTop: 8 }}>
        Wischen zeigt {hinweis}
      </p>

      {block.torhueter.length > 0 && (
        <>
          <p className="app-label" style={{ margin: '16px 0 4px' }}>Torhüter · {kurz}</p>
          <div style={{ overflowX: 'auto' }}>
            <table className="app-tabelle spieler-stats">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Torhüter</th>
                  <th title="Eiszeit">MIP</th>
                  <th title="Schüsse gegen">SOG</th>
                  <th title="gehalten">SV</th>
                  <th title="Gegentore">GA</th>
                  <th title="Fangquote">SV%</th>
                </tr>
              </thead>
              <tbody>
                {block.torhueter.map((s) => (
                  <tr key={`${s.nummer}-${s.name}`}>
                    <td className="leise">{s.nummer}</td>
                    <td className="spieler-stats__name">
                      {s.slug ? <Link to={`/spieler/${encodeURIComponent(s.slug)}`}>{s.name}</Link> : s.name}
                    </td>
                    <td className="leise">{s.eiszeit ?? '–'}</td>
                    <td>{leer(s.schuesseGegen)}</td>
                    <td>{leer(s.gehalten)}</td>
                    <td>{leer(s.gegentore)}</td>
                    <td style={{ fontWeight: 650 }}>{s.fangquote ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
