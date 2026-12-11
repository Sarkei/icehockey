package com.sarkei.eishockey.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

import com.sarkei.eishockey.R;

/**
 * Tabellen-Widget: Platz, Punkte, Form.
 *
 * Der Balken zeigt die Punkte im Verhältnis zur Spitze — ohne ihn wäre „Platz
 * 3" nur eine Zahl ohne Maßstab.
 */
public class TabelleWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        WidgetAktualisierer.zeichne(context, Stand.ausJson(WidgetDaten.statusJson(context)));
        WidgetAktualisierer.alle(context);
    }

    static RemoteViews baue(Context c, Stand s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_tabelle);
        v.setOnClickPendingIntent(R.id.w_tabelle_wurzel, WidgetAktualisierer.appIntent(c));

        if (!s.verbunden || !s.hatTabelle) {
            v.setTextViewText(R.id.w_tabelle_kicker, c.getString(R.string.widget_kicker_tabelle));
            v.setTextViewText(R.id.w_tabelle_meta, "");
            v.setTextViewText(R.id.w_tabelle_platz, c.getString(R.string.widget_platzhalter));
            v.setTextViewText(R.id.w_tabelle_platz_wort, "");
            v.setTextViewText(R.id.w_tabelle_klein, c.getString(R.string.widget_keine_tabelle));
            v.setProgressBar(R.id.w_tabelle_balken, 1000, 0, false);
            return v;
        }

        v.setTextViewText(R.id.w_tabelle_kicker, c.getString(R.string.widget_kicker_tabelle));
        v.setTextViewText(R.id.w_tabelle_meta, s.vereinKurz);
        v.setTextViewText(R.id.w_tabelle_platz, String.valueOf(s.platz));
        v.setTextViewText(R.id.w_tabelle_platz_wort, c.getString(R.string.widget_platz_von, s.teams));

        String form = s.form.replace("", " ").trim();
        v.setTextViewText(
                R.id.w_tabelle_klein,
                c.getString(
                        R.string.widget_tabelle_zeile,
                        s.punkte,
                        s.siege,
                        s.niederlagen,
                        form.isEmpty() ? c.getString(R.string.widget_platzhalter) : form));

        int anteil = s.spitze > 0 ? Math.min(1000, Math.round(s.punkte * 1000f / s.spitze)) : 0;
        v.setProgressBar(R.id.w_tabelle_balken, 1000, anteil, false);
        return v;
    }
}
