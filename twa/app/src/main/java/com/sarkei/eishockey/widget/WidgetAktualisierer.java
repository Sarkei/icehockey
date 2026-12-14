package com.sarkei.eishockey.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

import com.sarkei.eishockey.LauncherActivity;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Verteilt einen Status an alle platzierten Widgets.
 *
 * Ein Abruf, zwei Widgets: die Launcher rufen `onUpdate` je Widget auf, das
 * würde sonst zweimal dasselbe holen. `LAEUFT` verhindert genau das.
 */
final class WidgetAktualisierer {

    private static final String TAG = "EisWidget";

    private static final AtomicBoolean LAEUFT = new AtomicBoolean(false);

    private WidgetAktualisierer() {
    }

    /** Holt den Stand und zeichnet alle Widgets neu. */
    static void alle(Context context) {
        final Context c = context.getApplicationContext();
        if (!WidgetDaten.verbunden(c)) {
            zeichne(c, Stand.leer());
            LivePlan.plane(c);
            return;
        }
        if (!LAEUFT.compareAndSet(false, true)) {
            return;
        }
        Thread faden = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    /*
                     * Derselbe Weg wie Wecker und Dienst (`LiveTakt`): Wappen
                     * vorladen, zeichnen. Danach den nächsten Weckruf stellen —
                     * ohne das blieb ein frisch gekoppeltes Widget beim ersten
                     * Stand stehen.
                     */
                    Stand stand = LiveTakt.einmal(c);
                    LiveMeldung.zeigeOderWeg(c, stand);
                    LivePlan.plane(c);
                } finally {
                    LAEUFT.set(false);
                }
            }
        }, "eis-widget");
        faden.start();
    }

    /**
     * Zeichnet mit einem bereits bekannten Stand — ohne Netz.
     *
     * Jedes Widget wird einzeln gezeichnet und einzeln abgesichert: ein Fehler
     * beim Spiel-Widget (etwa ein fehlendes Wappen) darf die Tabelle nicht
     * mitnehmen. Genau das war die stille Falle — die Schleife brach ab, das
     * große Tabellen-Widget behielt seinen alten Stand, und niemand sah warum.
     */
    static void zeichne(Context c, Stand stand) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);

        int[] spiele = manager.getAppWidgetIds(new ComponentName(c, SpielWidget.class));
        for (int id : spiele) {
            try {
                manager.updateAppWidget(id, SpielWidget.baue(c, stand));
            } catch (RuntimeException e) {
                Log.w(TAG, "Spiel-Widget " + id + " nicht gezeichnet", e);
            }
        }

        int[] tabelle = manager.getAppWidgetIds(new ComponentName(c, TabelleWidget.class));
        for (int id : tabelle) {
            try {
                manager.updateAppWidget(id, TabelleWidget.baue(c, stand));
            } catch (RuntimeException e) {
                Log.w(TAG, "Tabellen-Widget " + id + " nicht gezeichnet", e);
            }
        }

        int[] liga = manager.getAppWidgetIds(new ComponentName(c, LiveTabelleWidget.class));
        for (int id : liga) {
            try {
                /*
                 * Je Widget zeichnen: der Dienst bekommt die Widget-Kennung,
                 * damit zwei Tabellen nicht denselben Adapter teilen. Danach
                 * die Zeilen neu anfordern — sonst bliebe die Liste beim Stand
                 * vom Platzieren stehen.
                 */
                manager.updateAppWidget(id, LiveTabelleWidget.baue(c, stand, id));
                manager.notifyAppWidgetViewDataChanged(id, android.R.id.list);
            } catch (RuntimeException e) {
                Log.w(TAG, "Live-Tabelle " + id + " nicht gezeichnet", e);
            }
        }
    }

    /** Tipp auf das Widget: App öffnen. */
    static PendingIntent appIntent(Context c) {
        Intent i = new Intent(c, LauncherActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 100, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
