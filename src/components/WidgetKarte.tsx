/**
 * Widgets in den Einstellungen.
 *
 * Zwei Dinge, die nur hier zusammenkommen: der Kopplungscode für die Android-
 * Widgets (sie brauchen einen Zugang ohne Anmeldung) und die Fassung der
 * installierten APK. Die Zahl kommt als `?apk=` aus der App — im Browser steht
 * dort kein Wert und die Karte sagt das auch.
 */
import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, Smartphone, Unplug } from 'lucide-react';
import { api } from '../lib/api';
import { appFassung, updateOeffnen } from '../lib/appVersion';


/* Dieselben Knopfstile wie PushKarte: die Kit-Klassen für Knöpfe gibt es nicht
   in jeder App, Variablen schon. */
const knopfPrimaer: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  borderRadius: 8,
  padding: '9px 14px',
  fontSize: 12,
  fontWeight: 600,
  background: 'var(--accent)',
  color: 'var(--on-accent)',
  border: '1px solid var(--accent)',
  cursor: 'pointer',
};

const knopfLeise: React.CSSProperties = {
  ...knopfPrimaer,
  background: 'transparent',
  color: 'var(--muted)',
  border: '1px solid var(--line)',
};

type Geraet = { id: number; geraet: string; zuletzt: string };

export default function WidgetKarte() {
  const [code, setCode] = useState<string | null>(null);
  const [rest, setRest] = useState(0);
  const [geraete, setGeraete] = useState<Geraet[]>([]);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const fassung = appFassung();

  const ladeGeraete = () => {
    api
      .widgetGeraete()
      .then((r) => setGeraete(r.geraete))
      .catch(() => setGeraete([]));
  };

  useEffect(() => {
    ladeGeraete();
  }, []);

  /* Countdown am Code: zehn Minuten, dann neu erzeugen. */
  useEffect(() => {
    if (!code) return;
    const takt = window.setInterval(() => setRest((r) => Math.max(0, r - 1)), 1000);
    return () => window.clearInterval(takt);
  }, [code]);

  const erzeuge = async () => {
    setLaedt(true);
    setFehler(null);
    try {
      const r = await api.widgetKopplung();
      setCode(r.code);
      setRest(600);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Code konnte nicht erzeugt werden.');
    } finally {
      setLaedt(false);
    }
  };

  const trenne = async (id: number) => {
    try {
      await api.widgetTrennen(id);
      ladeGeraete();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Trennen fehlgeschlagen.');
    }
  };

  return (
    <section className="app-card">
      <p className="app-label zeile" style={{ gap: 6 }}>
        <Smartphone size={12} /> Widgets
      </p>
      <p className="app-lede" style={{ marginTop: 6 }}>
        Nächstes Spiel und Tabellenplatz auf dem Homescreen — sie laufen ohne geöffnete App.
        Code unten erzeugen, dann das Widget auf den Homescreen legen und den Code eintippen.
      </p>

      {code ? (
        <div style={{ marginTop: 12 }}>
          <p className="app-label">Kopplungscode</p>
          <p
            style={{ fontSize: 40, letterSpacing: '0.14em', margin: '6px 0 2px', fontFeatureSettings: 'tnum' }}
          >
            {code}
          </p>
          <p className="leise" style={{ margin: 0, fontSize: 12 }}>
            {rest > 0
              ? `Noch ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, '0')} Minuten gültig`
              : 'Abgelaufen — neu erzeugen.'}
          </p>
        </div>
      ) : null}

      <button
        type="button"
        style={{ ...knopfPrimaer, marginTop: 12 }}
        onClick={() => void erzeuge()}
        disabled={laedt}
      >
        {laedt ? <Loader2 size={16} /> : <RefreshCw size={16} />}
        {code ? 'Neuen Code erzeugen' : 'Kopplungscode erzeugen'}
      </button>

      {fehler ? (
        <p className="leise" style={{ color: 'var(--warn)', marginTop: 8, fontSize: 13 }}>
          {fehler}
        </p>
      ) : null}

      {geraete.length > 0 ? (
        <div style={{ marginTop: 16 }}>
          <p className="app-label">Gekoppelte Geräte</p>
          {geraete.map((g) => (
            <div key={g.id} className="zeile" style={{ padding: '8px 0' }}>
              <span style={{ fontSize: 14 }}>{g.geraet}</span>
              <button
                type="button"
                style={{ ...knopfLeise, padding: '6px 10px' }}
                onClick={() => void trenne(g.id)}
                title="Trennen"
              >
                <Unplug size={14} /> Trennen
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ marginTop: 16, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
        <p className="app-label">App</p>
        <p className="leise" style={{ margin: '4px 0 0', fontSize: 13 }}>
          {fassung
            ? `Installiert ${fassung.version} — die App aktualisiert sich über ihre Releases.`
            : 'Im Browser unterwegs. Die App gibt es unter github.com/Sarkei/icehockey/releases.'}
        </p>
        {fassung ? (
          <button
            type="button"
            style={{ ...knopfLeise, marginTop: 8 }}
            onClick={updateOeffnen}
          >
            <RefreshCw size={14} /> Nach Update sehen
          </button>
        ) : null}
      </div>
    </section>
  );
}
