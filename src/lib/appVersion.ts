/**
 * Fassung der installierten Android-App.
 *
 * Die Trusted Web Activity hängt beim Start `?apk=2.4.0&apkc=20400` an die
 * Adresse. Das Web-Bundle allein weiß nicht, welche APK daneben liegt — ohne
 * diesen Parameter könnte das Profil weder „installiert" noch „Update da"
 * schreiben. Der Wert wird gemerkt, weil die Parameter bei der nächsten
 * Navigation verschwinden.
 */

const SCHLUESSEL = 'icehockey.apk';

export type AppFassung = { version: string; code: number };

let gelesen = false;

export function appFassung(): AppFassung | null {
  if (gelesen) {
    return ausSpeicher();
  }
  gelesen = true;

  const p = new URLSearchParams(window.location.search);
  const version = p.get('apk');
  if (version) {
    const code = Number(p.get('apkc') ?? 0) || 0;
    const wert = JSON.stringify({ version, code });
    try {
      localStorage.setItem(SCHLUESSEL, wert);
    } catch {
      /* Privater Modus: dann eben nur für diese Seite. */
    }
    /* Parameter aus der Adresse nehmen, damit ein geteilter Link sauber bleibt. */
    p.delete('apk');
    p.delete('apkc');
    const rest = p.toString();
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash,
    );
    return { version, code };
  }
  return ausSpeicher();
}

function ausSpeicher(): AppFassung | null {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    if (!roh) return null;
    const d = JSON.parse(roh) as AppFassung;
    return d && d.version ? d : null;
  } catch {
    return null;
  }
}

/** Versionen als Zahl vergleichen — dieselbe Regel wie in der CI. */
export function codeAus(version: string): number {
  const [a = 0, b = 0, c = 0] = version.split('.').map((x) => Number(x) || 0);
  return a * 10000 + b * 100 + c;
}

/** Öffnet das native Update-Fenster; im Browser bleibt es beim Release-Link. */
export function updateOeffnen(): void {
  const ziel = 'icehockey://update';
  const vorher = Date.now();
  window.location.href = ziel;
  /* Ohne installierte App passiert nichts — dann nach 1,2 s die Release-Seite. */
  window.setTimeout(() => {
    if (Date.now() - vorher < 2500 && document.visibilityState === 'visible') {
      window.open('https://github.com/Sarkei/icehockey/releases/latest', '_blank', 'noopener');
    }
  }, 1200);
}
