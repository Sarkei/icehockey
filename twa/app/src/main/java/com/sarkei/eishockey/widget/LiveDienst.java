package com.sarkei.eishockey.widget;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Hält den Live-Takt, solange es etwas zu zeigen gibt.
 *
 * **Warum ein Dienst:** Ein Wecker allein reicht für 15 Sekunden nicht. Android
 * drosselt exakte Wecker im Doze-Schlaf auf etwa einen pro neun Minuten und
 * schiebt sie im App-Standby zusätzlich auf — gemessen am 2026-12-11: Tims
 * Telefon fragte während laufender Partien alle 45 bis 136 Sekunden, statt
 * alle 15. Ein Vordergrunddienst ist von dieser Drosselung ausgenommen; er darf
 * im Takt bleiben, auch wenn der Bildschirm aus ist.
 *
 * Der Dienst läuft nur im heißen Fenster: eine Stunde vor dem Anpfiff bis zum
 * Abpfiff der eigenen Partie, dazu solange in der Liga gespielt wird und das
 * große Tabellen-Widget liegt. Danach gibt er das Feld an die Weckerkette
 * zurück, die dann im Minutentakt bzw. im Herzschlag weiterläuft.
 *
 * Die Meldung in der Leiste ist dieselbe wie bisher (`LiveMeldung.KENNUNG`).
 * Ein Vordergrunddienst muss eine zeigen — es kommt also keine zweite dazu.
 */
public class LiveDienst extends Service {

    private static final String TAG = "EisWidget";

    private static volatile boolean laeuft;

    private final Handler takt = new Handler(Looper.getMainLooper());
    private ExecutorService faden;
    private PowerManager.WakeLock wach;

    /** Läuft der Dienst gerade? Der Wecker ist dann nur noch Wächter. */
    static boolean laeuft() {
        return laeuft;
    }

    /**
     * Versucht den Dienst zu starten. Scheitert Android (Hintergrundstart
     * verboten), bleibt die Weckerkette zuständig — dann im Minutentakt.
     */
    static void starte(Context context) {
        if (laeuft) {
            return;
        }
        Context c = context.getApplicationContext();
        try {
            Intent i = new Intent(c, LiveDienst.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                c.startForegroundService(i);
            } else {
                c.startService(i);
            }
        } catch (RuntimeException e) {
            Log.w(TAG, "Live-Dienst nicht gestartet", e);
        }
    }

    static void stoppe(Context context) {
        if (!laeuft) {
            return;
        }
        context.getApplicationContext().stopService(new Intent(context.getApplicationContext(), LiveDienst.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        faden = Executors.newSingleThreadExecutor();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wach = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "eishockey:live");
            wach.setReferenceCounted(false);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        laeuft = true;
        vorne(Stand.ausJson(WidgetDaten.statusJson(this)));
        takt.removeCallbacks(schritt);
        takt.post(schritt);
        /*
         * START_STICKY: beendet Android den Dienst wegen Speichermangel, kommt
         * er von selbst zurück. Ohne das stünde nach einem engen Moment die
         * Anzeige bis zum nächsten Weckruf.
         */
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        laeuft = false;
        takt.removeCallbacks(schritt);
        if (wach != null && wach.isHeld()) {
            wach.release();
        }
        if (faden != null) {
            faden.shutdown();
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    /** Eine Runde: Stand holen, zeichnen, Meldung setzen, nächsten Takt stellen. */
    private final Runnable schritt = new Runnable() {
        @Override
        public void run() {
            final Context c = getApplicationContext();
            /*
             * Kurz den Prozessor wachhalten. Ohne das schläft die CPU mitten im
             * Abruf ein und die Antwort trifft erst beim nächsten Aufwachen
             * ein — genau der Effekt, den Tim als „aktualisiert nur beim
             * Öffnen" beschrieben hat.
             */
            if (wach != null && !wach.isHeld()) {
                wach.acquire(30_000L);
            }
            faden.execute(new Runnable() {
                @Override
                public void run() {
                    Stand stand = null;
                    try {
                        stand = LiveTakt.einmal(c);
                    } catch (RuntimeException e) {
                        Log.w(TAG, "Live-Takt im Dienst fehlgeschlagen", e);
                    } finally {
                        if (wach != null && wach.isHeld()) {
                            try {
                                wach.release();
                            } catch (RuntimeException e) {
                                Log.w(TAG, "Wachhalten nicht freigegeben", e);
                            }
                        }
                    }
                    meldung(stand);
                    long jetzt = System.currentTimeMillis();
                    long weiter = LivePlan.takt(stand, jetzt, LivePlan.ligaWidgetSteht(c));
                    if (weiter <= 0) {
                        /* Nichts mehr zu zeigen — der Wecker übernimmt wieder. */
                        takt.post(new Runnable() {
                            @Override
                            public void run() {
                                stopSelf();
                            }
                        });
                        return;
                    }
                    takt.postDelayed(schritt, weiter);
                }
            });
        }
    };

    /** Frischt den Inhalt der Vordergrundmeldung auf — Kennung bleibt dieselbe. */
    private void meldung(Stand stand) {
        NotificationManager m = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (m != null) {
            m.notify(LiveMeldung.KENNUNG, LiveMeldung.dienstMeldung(this, stand));
        }
    }

    private void vorne(Stand stand) {
        starteVorne(LiveMeldung.dienstMeldung(this, stand));
    }

    private void starteVorne(Notification n) {
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(
                    LiveMeldung.KENNUNG, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(LiveMeldung.KENNUNG, n);
        }
    }
}
