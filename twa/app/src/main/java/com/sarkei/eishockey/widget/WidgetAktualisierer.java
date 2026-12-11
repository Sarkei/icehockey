package com.sarkei.eishockey.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

import com.sarkei.eishockey.LauncherActivity;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Verteilt einen Status an alle platzierten Widgets.
 *
 * Ein Abruf, zwei Widgets: die Launcher rufen `onUpdate` je Widget auf, das
 * würde sonst zweimal dasselbe holen. `LAEUFT` verhindert genau das.
 */
final class WidgetAktualisierer {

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
                    Stand frisch = WidgetNetz.holeStatus(c);
                    /*
                     * Wappen vor dem Zeichnen bereithalten: RemoteViews kann
                     * keine URL laden, das Bild muss im Cache liegen. Ohne das
                     * erschiene die Live-Ansicht beim ersten Takt ohne Wappen.
                     */
                    WidgetBilder.vorladen(c, frisch);
                    zeichne(c, frisch != null ? frisch : Stand.ausJson(WidgetDaten.statusJson(c)));
                    /*
                     * Nach jedem Zeichnen den nächsten Weckruf stellen. Ohne das
                     * blieb ein frisch gekoppeltes Widget beim ersten Stand
                     * stehen — geplant wurde nur beim Platzieren, und da war
                     * noch kein Zugang da.
                     */
                    LivePlan.plane(c);
                } finally {
                    LAEUFT.set(false);
                }
            }
        }, "eis-widget");
        faden.start();
    }

    /** Zeichnet mit einem bereits bekannten Stand — ohne Netz. */
    static void zeichne(Context c, Stand stand) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);

        int[] spiele = manager.getAppWidgetIds(new ComponentName(c, SpielWidget.class));
        for (int id : spiele) {
            manager.updateAppWidget(id, SpielWidget.baue(c, stand));
        }

        int[] tabelle = manager.getAppWidgetIds(new ComponentName(c, TabelleWidget.class));
        for (int id : tabelle) {
            manager.updateAppWidget(id, TabelleWidget.baue(c, stand));
        }

        int[] liga = manager.getAppWidgetIds(new ComponentName(c, LiveTabelleWidget.class));
        for (int id : liga) {
            manager.updateAppWidget(id, LiveTabelleWidget.baue(c, stand));
        }
    }

    /** Tipp auf das Widget: App öffnen. */
    static PendingIntent appIntent(Context c) {
        Intent i = new Intent(c, LauncherActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 100, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
