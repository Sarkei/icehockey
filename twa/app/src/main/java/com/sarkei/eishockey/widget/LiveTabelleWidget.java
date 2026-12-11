package com.sarkei.eishockey.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;

import com.sarkei.eishockey.R;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Großes Tabellen-Widget: die ganze Liga auf einem Blick.
 *
 * Die Zeilen setzt diese Klasse zur Laufzeit zusammen (`RemoteViews.addView`),
 * weil Vereinanzahl und Live-Marken vom Server kommen. Rang und Punkte sind
 * dieselben Zahlen wie in der App — beide kommen aus `rechneLiveTabelle`, damit
 * Widget und Tabelle nie auseinanderlaufen.
 *
 * Während in der Liga gespielt wird, hält `LivePlan` das Widget im 45-Sekunden-
 * Takt; sonst genügt der Launcher-Takt und ein Herzschlag alle 15 Minuten.
 */
public class LiveTabelleWidget extends AppWidgetProvider {

    /** Mehr Zeilen passen auf keinen Homescreen; der Fuß nennt den Rest. */
    static final int MAX_ZEILEN = 16;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        WidgetAktualisierer.zeichne(context, Stand.ausJson(WidgetDaten.statusJson(context)));
        WidgetAktualisierer.alle(context);
        LivePlan.plane(context);
    }

    static RemoteViews baue(Context c, Stand s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_live_tabelle);
        v.setOnClickPendingIntent(R.id.w_lt_wurzel, WidgetAktualisierer.appIntent(c));
        v.removeAllViews(R.id.w_lt_zeilen);

        if (!s.verbunden || s.zeilen.isEmpty()) {
            v.setTextViewText(R.id.w_lt_kicker, c.getString(R.string.widget_kicker_tabelle));
            v.setTextViewText(R.id.w_lt_meta, "");
            v.setViewVisibility(R.id.w_lt_kopf, View.GONE);
            v.setViewVisibility(R.id.w_lt_zeilen, View.GONE);
            v.setViewVisibility(R.id.w_lt_leer, View.VISIBLE);
            v.setTextViewText(
                    R.id.w_lt_leer,
                    c.getString(
                            s.verbunden ? R.string.widget_keine_tabelle : R.string.widget_lt_nicht_gekoppelt));
            v.setTextViewText(R.id.w_lt_fuss, "");
            return v;
        }

        v.setViewVisibility(R.id.w_lt_kopf, View.VISIBLE);
        v.setViewVisibility(R.id.w_lt_zeilen, View.VISIBLE);
        v.setViewVisibility(R.id.w_lt_leer, View.GONE);
        v.setTextViewText(
                R.id.w_lt_kicker,
                c.getString(R.string.widget_lt_kicker, s.liga.toUpperCase(Locale.GERMANY)));

        int beteiligt = 0;
        for (Stand.Zeile z : s.zeilen) {
            if (z.live) {
                beteiligt += 1;
            }
        }
        /* Zwei Zeilen je Partie — gerundet, falls ein Verein nicht in der Tabelle steht. */
        int partien = Math.max(1, beteiligt / 2);
        v.setTextViewText(R.id.w_lt_meta, s.ligaLive ? c.getString(R.string.widget_lt_meta_live, partien) : "");

        int anzahl = Math.min(s.zeilen.size(), MAX_ZEILEN);
        for (int i = 0; i < anzahl; i++) {
            v.addView(R.id.w_lt_zeilen, zeile(c, s.zeilen.get(i)));
        }

        String zeit = zeitText(s.standMillis);
        if (s.zeilen.size() > MAX_ZEILEN) {
            v.setTextViewText(
                    R.id.w_lt_fuss,
                    c.getString(R.string.widget_lt_fuss_gekuerzt, zeit, MAX_ZEILEN, s.zeilen.size()));
        } else {
            v.setTextViewText(R.id.w_lt_fuss, c.getString(R.string.widget_lt_fuss, zeit));
        }
        return v;
    }

    private static RemoteViews zeile(Context c, Stand.Zeile z) {
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.widget_zeile_tabelle);
        r.setTextViewText(R.id.w_z_rang, String.valueOf(z.rang));
        r.setTextViewText(R.id.w_z_name, z.team);
        r.setTextViewText(R.id.w_z_sp, String.valueOf(z.spiele));
        r.setTextViewText(R.id.w_z_p, String.valueOf(z.punkte));

        if (z.live) {
            r.setViewVisibility(R.id.w_z_live, View.VISIBLE);
            r.setTextViewText(
                    R.id.w_z_live,
                    z.stand.isEmpty()
                            ? c.getString(R.string.widget_live_kurz)
                            : c.getString(R.string.widget_live_stand, z.stand));
        } else {
            r.setViewVisibility(R.id.w_z_live, View.GONE);
        }

        if (z.eigen) {
            /* Eigene Zeile: Fläche leicht eingefärbt, Rang im Akzent, Name in Tinte. */
            r.setInt(R.id.w_z_wurzel, "setBackgroundColor", c.getColor(R.color.widget_zeile_eigen));
            r.setInt(R.id.w_z_rang, "setTextColor", c.getColor(R.color.widget_glut_text));
            r.setInt(R.id.w_z_name, "setTextColor", c.getColor(R.color.widget_tinte));
        }
        return r;
    }

    private static String zeitText(long millis) {
        if (millis <= 0) {
            return "–";
        }
        SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.GERMANY);
        f.setTimeZone(TimeZone.getTimeZone("Europe/Berlin"));
        return f.format(new Date(millis));
    }
}
