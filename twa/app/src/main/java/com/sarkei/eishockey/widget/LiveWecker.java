package com.sarkei.eishockey.widget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Der Weckruf der Live-Kette: Stand holen, Meldung und Widgets neu zeichnen,
 * nächsten Takt planen.
 *
 * Läuft im Hintergrund weiter (`goAsync`), weil der Netzaufruf den Empfang
 * überlebt — ohne das würde Android den Prozess mitten im Abruf beenden.
 * Genau deshalb wird der nächste Weckruf **vor** dem Abruf gestellt: ein
 * abgebrochener Prozess darf die Kette nicht mitnehmen.
 */
public class LiveWecker extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        final Context c = context.getApplicationContext();
        String aktion = intent == null ? null : intent.getAction();

        if (LivePlan.AKTION_STUMM.equals(aktion)) {
            LiveMeldung.ausblenden(c, intent == null ? "" : intent.getStringExtra("spiel"));
            LivePlan.plane(c);
            return;
        }

        /*
         * Zuerst planen, dann ins Netz. Android beendet Empfänger nach wenigen
         * Sekunden, ein Abruf mit acht Sekunden Zeitlimit passt da nicht immer
         * hinein. Starb der Prozess vorher, war die Kette sonst tot, bis jemand
         * die App öffnete — genau das sah aus wie „aktualisiert nur beim
         * Öffnen".
         */
        LivePlan.plane(c);

        if (LiveDienst.laeuft()) {
            /* Der Dienst tickt selbst; dieser Weckruf war nur der Wächter. */
            return;
        }

        final PendingResult ergebnis = goAsync();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Stand stand = LiveTakt.einmal(c);
                    LiveMeldung.zeigeOderWeg(c, stand);
                    LivePlan.plane(c);
                } catch (RuntimeException e) {
                    /*
                     * Ein kaputter Abruf darf die Kette nicht abreißen lassen.
                     * Der Fehler wird protokolliert: stilles Schlucken hat schon
                     * einmal ein eingefrorenes Widget ohne jede Spur hinterlassen.
                     */
                    Log.w("EisWidget", "Live-Takt fehlgeschlagen", e);
                    LivePlan.plane(c);
                } finally {
                    ergebnis.finish();
                }
            }
        }, "eis-live").start();
    }

    /** Sofort einmal nachsehen — nach Neustart und beim Öffnen der App. */
    public static void stosseAn(Context c) {
        Intent i = new Intent(c, LiveWecker.class).setAction(LivePlan.AKTION_TAKT);
        c.sendBroadcast(i);
    }
}
