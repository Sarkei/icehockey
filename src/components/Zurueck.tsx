/**
 * Zurück-Pfeil für Detailseiten.
 *
 * Mit Verlauf: ein Knopf, der einen Schritt zurückgeht („Zurück"). Ohne
 * Verlauf — also bei einem geteilten Link — ein Link auf das feste Ziel, dann
 * steht das Ziel auch in der Beschriftung.
 */

import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useZurueck } from '../lib/navigation';

export function Zurueck({ ziel, text }: { ziel: string; text: string }) {
  const { kannZurueck, zurueck } = useZurueck(ziel);

  if (kannZurueck) {
    return (
      <button type="button" className="zurueck" onClick={zurueck}>
        <ArrowLeft size={14} aria-hidden="true" /> Zurück
      </button>
    );
  }

  return (
    <Link to={ziel} className="zurueck">
      <ArrowLeft size={14} aria-hidden="true" /> {text}
    </Link>
  );
}
