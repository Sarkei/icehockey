/**
 * Zurück-Navigation.
 *
 * Der Pfeil in den Detailseiten geht einen Schritt in der eigenen
 * Verlaufsliste zurück — so wie der Zurück-Knopf des Geräts. Vorher stand dort
 * immer ein festes Ziel: ein Spiel, das man von der Startseite geöffnet hatte,
 * landete beim Zurückgehen in „Spiele" statt wieder auf der Startseite, und aus
 * einem Spieler wurde man zum Verein geschickt statt dorthin, wo man herkam.
 *
 * `window.history.state.idx` schreibt React Router bei jeder Navigation mit.
 * Steht er auf 0, wurde die Seite direkt aufgerufen (geteilter Link,
 * Lesezeichen) — dann gibt es nichts, wohin zurück, und das feste Ziel greift.
 */

import { useCallback, useEffect } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';

/** Wie viele Einträge liegen hinter dieser Seite? 0 = direkt aufgerufen. */
export function verlaufsTiefe(): number {
  const zustand = window.history.state as { idx?: number } | null;
  return typeof zustand?.idx === 'number' ? zustand.idx : 0;
}

/**
 * Zurück einen Schritt, sonst auf das feste Ziel.
 *
 * `ziel` ist der Ausweg für geteilte Links und frisch geöffnete Tabs, wo es
 * keinen Verlauf gibt.
 */
export function useZurueck(ziel: string): { kannZurueck: boolean; zurueck: () => void } {
  const navigate = useNavigate();
  const kannZurueck = verlaufsTiefe() > 0;

  const zurueck = useCallback(() => {
    if (verlaufsTiefe() > 0) navigate(-1);
    else navigate(ziel);
  }, [navigate, ziel]);

  return { kannZurueck, zurueck };
}

/**
 * Neue Seiten beginnen oben. Bei „zurück" (POP) nicht — dann stellt der Browser
 * die alte Position wieder her, und ein Sprung an den Anfang sähe aus, als wäre
 * man in einem anderen Bereich gelandet.
 */
export function useSeitenanfang(): void {
  const { pathname, search } = useLocation();
  const art = useNavigationType();

  useEffect(() => {
    if (art !== 'POP') window.scrollTo({ top: 0 });
  }, [pathname, search, art]);
}
