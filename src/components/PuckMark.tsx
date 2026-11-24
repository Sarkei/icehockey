/**
 * Marke der App: Eishockeyschläger mit Puck.
 *
 * Bewusst als SVG und nicht als Bild: die Marke steht im Header und auf der
 * Anmeldeseite in verschiedenen Größen und muss auf hell wie dunkel sitzen.
 * `currentColor` übernimmt die Farbe vom umgebenden Element.
 *
 * Aufbau wie im App-Icon: Schaft von oben rechts nach unten links, am Knick ein
 * breites Blatt nach links, davor ein Puck in 3D-Perspektive. Alle Linien haben
 * runde Enden (`strokeLinecap`), damit an Blatt und Griff nichts eckig absteht.
 */
export function PuckMark({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* Schaft: lang, von oben rechts zur Ferse */}
      <path
        d="M17.9 2.8 L11.8 14.3"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      {/* Blatt: breit und flach, nach links auslaufend */}
      <path
        d="M11.8 14.3 L4.2 16.0"
        stroke="currentColor"
        strokeWidth="2.7"
        strokeLinecap="round"
      />
      {/* Puck: flacher Zylinder mit Deckel und sichtbarer Wand */}
      <ellipse cx="9.2" cy="20.7" rx="3.6" ry="1.35" fill="currentColor" opacity="0.75" />
      <ellipse cx="9.2" cy="19.7" rx="3.6" ry="1.35" fill="currentColor" />
    </svg>
  );
}
