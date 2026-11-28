/**
 * Eismarkierungen als SVG — hochkant, nach dem Vorbild eines klassischen
 * Rink-Schemas.
 *
 * Hochkant, weil die Teams übereinander stehen (Auswärts oben, Heim unten) und
 * die Tore damit am oberen und unteren Ende liegen.
 *
 * Markierungen wie auf dem Schema: blauer Rand mit runden Ecken, rote
 * Mittellinie, zwei blaue Linien, blauer Mittelkreis, vier rote Bullykreise mit
 * Mittelpunkt, vier rote Anspielpunkte im neutralen Bereich, rote Torlinien und
 * blaue Halbkreise als Torräume.
 *
 * Maße: 30 m breit × 60 m lang, viewBox 60 × 120 (1 Einheit = 0,5 m).
 */
export function Eislinien() {
  /*
   * Bullykreise: in jeder Zone zwei, versetzt zur Längsachse.
   * x = 20 / 40 bei einer Feldbreite von 60, y = 26 (oben) und 94 (unten).
   */
  const kreise: Array<[number, number]> = [
    [20, 30],
    [40, 30],
    [20, 90],
    [40, 90],
  ];

  /** Anspielpunkte im neutralen Bereich (zwischen den blauen Linien). */
  const punkte: Array<[number, number]> = [
    [13, 50],
    [47, 50],
    [13, 70],
    [47, 70],
  ];

  return (
    <svg
      className="eis__linien"
      viewBox="0 0 60 120"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {/* Eis: fast weiß mit ganz leichtem Blaustich */}
        <linearGradient id="eisflaeche" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="55%" stopColor="#f7fbfd" />
          <stop offset="100%" stopColor="#edf6fa" />
        </linearGradient>
      </defs>

      {/* Eisfläche */}
      <rect x="0" y="0" width="60" height="120" rx="13" fill="url(#eisflaeche)" />

      {/* Blauer Rand mit runden Ecken — wie auf dem Schema */}
      <rect
        x="0.7"
        y="0.7"
        width="58.6"
        height="118.6"
        rx="12.5"
        fill="none"
        stroke="#2f7fb5"
        strokeWidth="1.4"
      />

      <g strokeLinecap="round">
        {/* Torlinien, rot (etwas vor der Bande — dahinter bleibt Eis) */}
        <line x1="1" y1="12" x2="59" y2="12" stroke="#c9302c" strokeWidth="0.45" />
        <line x1="1" y1="108" x2="59" y2="108" stroke="#c9302c" strokeWidth="0.45" />

        {/* Blaue Linien */}
        <line x1="1" y1="38" x2="59" y2="38" stroke="#2f7fb5" strokeWidth="0.9" />
        <line x1="1" y1="82" x2="59" y2="82" stroke="#2f7fb5" strokeWidth="0.9" />

        {/* Mittellinie, rot */}
        <line x1="1" y1="60" x2="59" y2="60" stroke="#c9302c" strokeWidth="0.9" />

        {/* Blauer Mittelkreis mit Punkt */}
        <circle cx="30" cy="60" r="7" stroke="#2f7fb5" strokeWidth="0.45" fill="none" />
        <circle cx="30" cy="60" r="0.8" fill="#2f7fb5" stroke="none" />

        {/* Rote Bullykreise mit Mittelpunkt */}
        {kreise.map(([cx, cy]) => (
          <g key={`k-${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="7" stroke="#c9302c" strokeWidth="0.45" fill="none" />
            <circle cx={cx} cy={cy} r="0.8" fill="#c9302c" stroke="none" />
            {/* Hash-Marks an den Kreisen */}
            <line x1={cx - 8.4} y1={cy} x2={cx - 7} y2={cy} stroke="#c9302c" strokeWidth="0.45" />
            <line x1={cx + 7} y1={cy} x2={cx + 8.4} y2={cy} stroke="#c9302c" strokeWidth="0.45" />
          </g>
        ))}

        {/* Anspielpunkte im neutralen Bereich */}
        {punkte.map(([cx, cy]) => (
          <circle key={`p-${cx}-${cy}`} cx={cx} cy={cy} r="0.8" fill="#c9302c" stroke="none" />
        ))}

        {/*
         * Torräume: Halbkreis mit flachem Rücken an der Torlinie, Öffnung zum
         * Tor. Vorher lagen sie an der Bande — dahinter muss Eis bleiben.
         */}
        <path
          d="M23 12 L23 9.5 A7 7 0 0 0 37 9.5 L37 12"
          fill="#8ec9ea"
          fillOpacity="0.6"
          stroke="#2f7fb5"
          strokeWidth="0.45"
        />
        <path
          d="M23 108 L23 110.5 A7 7 0 0 1 37 110.5 L37 108"
          fill="#8ec9ea"
          fillOpacity="0.6"
          stroke="#2f7fb5"
          strokeWidth="0.45"
        />
      </g>
    </svg>
  );
}
