/**
 * Eismarkierungen als SVG — hochkant.
 *
 * Warum hochkant: Die Aufstellung stellt die Teams übereinander (Heim oben,
 * Gast unten), die Tore gehören also an das obere und untere Ende. Die frühere
 * Fassung zeichnete das Feld quer (Tore links und rechts) — dadurch standen die
 * Spieler quer zu den Toren, das Feld wirkte „falschrum".
 *
 * Maße: 30 m breit × 60 m lang, auf eine viewBox von 85 × 200 gebracht.
 *
 * Wichtig: Das Tor steht NICHT an der Bande — hinter dem Tor bleibt Eis
 * (Rundlauf). Die Torlinie liegt bei y = 8 bzw. y = 192, der Torraum wölbt sich
 * ins Feld hinein.
 */
export function Eislinien() {
  /** Bullykreise in den beiden Zonen (je zwei pro Seite). */
  const kreise: Array<[number, number]> = [
    [30, 38],
    [55, 38],
    [30, 162],
    [55, 162],
  ];

  /** Anspielpunkte außerhalb der Bullykreise. */
  const punkte: Array<[number, number]> = [
    [20, 22],
    [65, 22],
    [20, 178],
    [65, 178],
  ];

  return (
    <svg
      className="eis__linien"
      viewBox="0 0 85 200"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* Eis: fast weiß mit ganz leichtem Blaustich wie echtes Eis */}
        <linearGradient id="eisflaeche" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#f8fcfd" />
          <stop offset="100%" stopColor="#e9f3f9" />
        </linearGradient>
        {/* Dezenter Glanz, damit die Fläche nicht flach wirkt */}
        <radialGradient id="glanz" cx="48%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="60%" stopColor="#ffffff" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#d2e7f2" stopOpacity="0.28" />
        </radialGradient>
      </defs>

      {/* Eisfläche */}
      <rect x="0" y="0" width="85" height="200" rx="21" fill="url(#eisflaeche)" />
      <rect x="0" y="0" width="85" height="200" rx="21" fill="url(#glanz)" />

      {/* Bande */}
      <rect x="1" y="1" width="83" height="198" rx="20" fill="none" stroke="#8fa5b1" strokeWidth="1.6" />
      <rect x="4" y="4" width="77" height="192" rx="17" fill="none" stroke="#c6d8e1" strokeWidth="0.5" />

      <g fill="none" strokeLinecap="round">
        {/* Torlinien — deutlich vor der Bande, dahinter bleibt Eis */}
        <line x1="1" y1="14" x2="84" y2="14" stroke="#c9302c" strokeWidth="0.5" strokeOpacity="0.6" />
        <line x1="1" y1="186" x2="84" y2="186" stroke="#c9302c" strokeWidth="0.5" strokeOpacity="0.6" />

        {/* Blaue Linien */}
        <line x1="4" y1="64" x2="81" y2="64" stroke="#2f7fb5" strokeWidth="1.4" />
        <line x1="4" y1="136" x2="81" y2="136" stroke="#2f7fb5" strokeWidth="1.4" />

        {/* Mittellinie, rot */}
        <line x1="4" y1="100" x2="81" y2="100" stroke="#c9302c" strokeWidth="1.4" />

        {/* Bullykreis in der Mitte */}
        <circle cx="42.5" cy="100" r="12" stroke="#2f7fb5" strokeWidth="0.55" />
        <circle cx="42.5" cy="100" r="1.1" fill="#2f7fb5" stroke="none" />

        {/* Bullykreise in den Zonen */}
        {kreise.map(([cx, cy]) => (
          <g key={`k-${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="13" stroke="#c9302c" strokeWidth="0.55" />
            <circle cx={cx} cy={cy} r="1.1" fill="#c9302c" stroke="none" />
          </g>
        ))}

        {/* Anspielpunkte */}
        {punkte.map(([cx, cy]) => (
          <circle key={`p-${cx}-${cy}`} cx={cx} cy={cy} r="1.1" fill="#c9302c" stroke="none" />
        ))}

        {/* Torräume — wölben sich INS Feld, nicht nach außen */}
        <path
          d="M30 14 L30 25 Q42.5 28 55 25 L55 14"
          stroke="#c9302c"
          strokeWidth="0.5"
          fill="#a8d6ef"
          fillOpacity="0.4"
        />
        <path
          d="M30 186 L30 175 Q42.5 172 55 175 L55 186"
          stroke="#c9302c"
          strokeWidth="0.5"
          fill="#a8d6ef"
          fillOpacity="0.4"
        />
      </g>

      {/* Tore: stehen im Torraum vor der Bande, Öffnung zum Feld */}
      <g stroke="#566771" strokeWidth="1.1" fill="#eaf1f5">
        <path d="M33.5 10.5 L51.5 10.5 Q42.5 14 33.5 10.5 Z" />
        <path d="M33.5 189.5 L51.5 189.5 Q42.5 186 33.5 189.5 Z" />
      </g>
    </svg>
  );
}
