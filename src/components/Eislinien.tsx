/**
 * Eismarkierungen als SVG.
 *
 * Reines CSS kann kein Hockeyeis abbilden — mit einem SVG bekommt die Fläche
 * die echten Linien: Mittellinie, zwei blaue Linien, fünf Bullykreise,
 * Torräume und die Tore. Die Maße folgen dem Standard-Eisfeld (60 × 30 m), auf
 * eine viewBox von 200 × 85 gebracht.
 *
 * `viewBox="0 0 200 85"` — Heimteam spielt nach unten, Gast nach oben.
 */
export function Eislinien() {
  // Bullykreise: je zwei pro Zone plus der Anspielpunkt an der Mittellinie
  const kreise: Array<[number, number]> = [
    [32, 22],
    [32, 63],
    [168, 22],
    [168, 63],
  ];

  return (
    <svg
      className="eis__linien"
      viewBox="0 0 200 85"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="eisflaeche" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1d4657" />
          <stop offset="45%" stopColor="#215468" />
          <stop offset="100%" stopColor="#183c4b" />
        </linearGradient>
        {/* Weiche Lichtreflexe wie auf poliertem Eis */}
        <radialGradient id="glanz" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="70%" stopColor="#ffffff" stopOpacity="0.02" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Eisfläche */}
      <rect x="0" y="0" width="200" height="85" rx="21" fill="url(#eisflaeche)" />
      <rect x="0" y="0" width="200" height="85" rx="21" fill="url(#glanz)" />

      {/* Umrandung */}
      <rect
        x="2"
        y="2"
        width="196"
        height="81"
        rx="19"
        fill="none"
        stroke="#dbe9ef"
        strokeOpacity="0.42"
        strokeWidth="0.8"
      />

      <g stroke="#dbe9ef" strokeOpacity="0.75" strokeWidth="0.5" fill="none">
        {/* Mittellinie, rot — bewusst dünn, damit sie die Eisfläche nicht zerteilt */}
        <line x1="100" y1="3" x2="100" y2="82" stroke="#d9534f" strokeOpacity="0.55" strokeWidth="0.5" />

        {/* Blaue Linien */}
        <line x1="66" y1="3" x2="66" y2="82" stroke="#5aa9d6" strokeOpacity="0.85" strokeWidth="0.9" />
        <line x1="134" y1="3" x2="134" y2="82" stroke="#5aa9d6" strokeOpacity="0.85" strokeWidth="0.9" />

        {/* Anspielpunkt an der Mittellinie */}
        <circle cx="100" cy="42.5" r="2" fill="#dbe9ef" fillOpacity="0.55" stroke="none" />

        {/* Bullykreise mit Mittelpunkt */}
        {kreise.map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            <circle cx={cx} cy={cy} r="9" />
            <circle cx={cx} cy={cy} r="0.9" fill="#dbe9ef" fillOpacity="0.7" stroke="none" />
          </g>
        ))}

        {/* Torräume */}
        <path d="M2 31 L12 33.5 L12 51.5 L2 54" />
        <path d="M198 31 L188 33.5 L188 51.5 L198 54" />
      </g>

      {/* Tore */}
      <g stroke="#eef5f8" strokeWidth="0.9" fill="none" strokeOpacity="0.9">
        <path d="M2 35.5 Q-1 42.5 2 49.5" />
        <path d="M198 35.5 Q201 42.5 198 49.5" />
      </g>
    </svg>
  );
}
