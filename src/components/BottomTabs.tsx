/**
 * Leiste am unteren Rand — einheitlich in allen Apps.
 *
 * **Warum:** Der Fitness-Tracker hatte von Anfang an eine Tab-Leiste unten, die
 * anderen Apps nur ein Ausklapp-Menü oben rechts. Dadurch scrollte die
 * Navigation weg, und man brauchte zwei Schritte für einen Bereichswechsel.
 *
 * Diese Komponente ist bewusst einfach: Sie bekommt die Einträge übergeben und
 * rendert sie. Alles Aussehen steckt in `.bt-bottom-tabs` (CSS), damit die
 * Leiste in jeder App gleich aussieht, unabhängig von Tailwind-Farbnamen.
 *
 * Auf Bildschirmen ab 1024 px wird die Leiste per CSS ausgeblendet — dort
 * übernimmt die Navigation in der Kopfzeile.
 */

import type { ComponentType } from 'react';

export type BottomTab = {
  /** Ziel: Pfad (bei Router-Apps) oder Bezeichner. */
  to: string;
  label: string;
  /** Lucide-Icon. */
  icon: ComponentType<{ size?: number; className?: string }>;
};

export default function BottomTabs({
  tabs,
  aktiv,
  onWechsel,
  maxFuenf = true,
}: {
  tabs: BottomTab[];
  /** Aktueller Pfad oder Bezeichner. */
  aktiv: string;
  /** Wenn gesetzt, wird geklickt statt verlinkt (Apps ohne Router). */
  onWechsel?: (ziel: string) => void;
  /** Mehr als fünf Einträge werden eng — dann lieber kürzen. */
  maxFuenf?: boolean;
}) {
  const sichtbar = maxFuenf ? tabs.slice(0, 5) : tabs;

  return (
    <nav className="bt-bottom-tabs" aria-label="Bereiche">
      <div className="bt-bottom-tabs__inner">
        {sichtbar.map(({ to, label, icon: Icon }) => {
          const istAktiv = aktiv === to;
          const inhalt = (
            <>
              <Icon size={19} />
              <span>{label}</span>
            </>
          );

          return onWechsel ? (
            <button
              key={to}
              type="button"
              className={istAktiv ? 'is-active' : ''}
              onClick={() => onWechsel(to)}
              aria-current={istAktiv ? 'page' : undefined}
            >
              {inhalt}
            </button>
          ) : (
            <a
              key={to}
              href={to}
              className={istAktiv ? 'is-active' : ''}
              aria-current={istAktiv ? 'page' : undefined}
            >
              {inhalt}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
