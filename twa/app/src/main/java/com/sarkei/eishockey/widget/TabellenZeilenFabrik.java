package com.sarkei.eishockey.widget;

import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import com.sarkei.eishockey.R;

/**
 * Baut die Vereinszeilen des Tabellen-Widgets aus dem zuletzt gespeicherten
 * Stand.
 *
 * `onDataSetChanged` ist der einzige Ort, an dem neu gelesen wird: Der
 * 15-Sekunden-Takt schreibt den frischen Stand nach `WidgetDaten` und ruft
 * danach `notifyAppWidgetViewDataChanged` — erst dann fragt der Launcher die
 * Zeilen erneut an. Ohne diesen Aufruf bliebe die Liste beim Stand vom
 * Platzieren stehen.
 *
 * Jede Zeile trägt einen leeren Füll-Intent; den Klick (App öffnen) liefert die
 * Vorlage, die `LiveTabelleWidget.baue` an der Liste setzt.
 */
final class TabellenZeilenFabrik implements RemoteViewsService.RemoteViewsFactory {

    private final Context c;
    private Stand stand = Stand.leer();

    TabellenZeilenFabrik(Context c) {
        this.c = c;
    }

    @Override
    public void onCreate() {
        /* Nichts anzumelden: die Daten liegen in den Einstellungen. */
    }

    @Override
    public void onDataSetChanged() {
        stand = Stand.ausJson(WidgetDaten.statusJson(c));
    }

    @Override
    public void onDestroy() {
        stand = Stand.leer();
    }

    @Override
    public int getCount() {
        return stand.verbunden ? stand.zeilen.size() : 0;
    }

    @Override
    public RemoteViews getViewAt(int position) {
        if (position < 0 || position >= stand.zeilen.size()) {
            return null;
        }
        RemoteViews zeile = LiveTabelleWidget.zeile(c, stand.zeilen.get(position), stand.ligaFenster);
        zeile.setOnClickFillInIntent(R.id.w_z_wurzel, new Intent());
        return zeile;
    }

    @Override
    public RemoteViews getLoadingView() {
        /* Kein Ladebild: die Liste ist sofort da, die Zeilen sind schon gerechnet. */
        return null;
    }

    @Override
    public int getViewTypeCount() {
        return 1;
    }

    @Override
    public long getItemId(int position) {
        return position;
    }

    @Override
    public boolean hasStableIds() {
        /* Der Rang ist die Identität: nach einem Spieltag rutschen die Zeilen. */
        return false;
    }
}
