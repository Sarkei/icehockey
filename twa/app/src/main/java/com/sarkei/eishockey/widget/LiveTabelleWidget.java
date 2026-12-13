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

    /** Lage aus `/api/widget/status` — bestimmt die Farbe der Live-Marke. */
    private static final String LAGE_FUEHRT = "fuehrt";
    private static final String LAGE_ZURUECK = "zurueck";
    private static final String LAGE_GLEICH = "gleich";

    /** Saisonzonen der DEL2 — Werte kommen aus `lagetabelle.ts`. */
    private static final String ZONE_HEIMRECHT = "heimrecht";
    private static final String ZONE_PLAYOFFS = "playoffs";
    private static final String ZONE_PRE = "pre";
    private static final String ZONE_PLAYDOWN = "playdown";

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

        /*
         * Live-Spalten nur am Spieltag: ab einer Stunde vor dem ersten
         * Anpfiff bis zum letzten Abpfiff. Danach ist es die normale Tabelle —
         * Tim will an einem spielfreien Abend keine „LIVE 0"-Marken.
         */
        v.setViewVisibility(R.id.w_lt_kopf_zu, s.ligaFenster ? View.VISIBLE : View.GONE);

        int anzahl = Math.min(s.zeilen.size(), MAX_ZEILEN);
        for (int i = 0; i < anzahl; i++) {
            v.addView(R.id.w_lt_zeilen, zeile(c, s.zeilen.get(i), s.ligaFenster));
        }

        /*
         * Am Spieltag zeigt der Fuß Sekunden: so ist mit einem Blick zu sehen,
         * dass der Stand wirklich nachgeführt wird und nicht von vor zehn
         * Minuten steht. Bei gekürzter NHL-Tabelle bleibt es bei Minuten —
         * dort ist die Zeile schon voll.
         */
        boolean mitSekunden = s.ligaFenster && s.zeilen.size() <= MAX_ZEILEN;
        String zeit = zeitText(s.standMillis, mitSekunden);
        if (s.zeilen.size() > MAX_ZEILEN) {
            v.setTextViewText(
                    R.id.w_lt_fuss,
                    c.getString(R.string.widget_lt_fuss_gekuerzt, zeit, MAX_ZEILEN, s.zeilen.size()));
        } else {
            v.setTextViewText(R.id.w_lt_fuss, c.getString(R.string.widget_lt_fuss, zeit));
        }
        return v;
    }

    private static RemoteViews zeile(Context c, Stand.Zeile z, boolean fenster) {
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
            /* Grün führt, rot liegt hinten, neutral ist Gleichstand. */
            int marke = R.drawable.widget_live_marke;
            if (LAGE_FUEHRT.equals(z.lage)) {
                marke = R.drawable.widget_live_marke_gruen;
            } else if (LAGE_GLEICH.equals(z.lage)) {
                marke = R.drawable.widget_live_marke_gleich;
            }
            r.setInt(R.id.w_z_live, "setBackgroundResource", marke);
            r.setInt(R.id.w_z_live, "setTextColor", c.getColor(R.color.widget_live_tinte));
        } else if (z.bald) {
            /*
             * Partie heute, Anpfiff höchstens eine Stunde hin: dort steht die
             * Anpfiffzeit als weiche Marke, nicht „LIVE". Ein Verein ohne
             * Spiel an diesem Tag bekommt gar keine Marke.
             */
            r.setViewVisibility(R.id.w_z_live, View.VISIBLE);
            r.setTextViewText(R.id.w_z_live, z.anpfiff);
            r.setInt(R.id.w_z_live, "setBackgroundResource", R.drawable.widget_zeit_marke);
            r.setInt(R.id.w_z_live, "setTextColor", c.getColor(R.color.widget_glut_text));
        } else {
            r.setViewVisibility(R.id.w_z_live, View.GONE);
        }

        if (fenster) {
            /*
             * Zuwachs durch die laufende Partie: „+3" bei Führung, „0" sonst.
             * Rot nur, wenn der Verein gerade hinten liegt — und die Spalte
             * bleibt leer, wo an diesem Tag gar nicht gespielt wird.
             *
             * Die Zelle steht am Spieltag in jeder Zeile, auch leer. `GONE`
             * nahm ihr die 32dp: Spiele und Punkte rutschten nach rechts, und
             * nur die Zeilen mit laufender Partie fluchteten noch.
             */
            r.setViewVisibility(R.id.w_z_zu, View.VISIBLE);
            if (!z.spieltHeute) {
                r.setTextViewText(R.id.w_z_zu, "");
            } else {
                r.setTextViewText(
                        R.id.w_z_zu,
                        z.zuwachs > 0 ? "+" + z.zuwachs : String.valueOf(z.zuwachs));
                int farbe;
                if (z.zuwachs > 0) {
                    farbe = R.color.widget_gruen_text;
                } else if (z.live && LAGE_ZURUECK.equals(z.lage)) {
                    farbe = R.color.widget_live;
                } else {
                    farbe = R.color.widget_leise;
                }
                r.setInt(R.id.w_z_zu, "setTextColor", c.getColor(farbe));
            }
        } else {
            r.setViewVisibility(R.id.w_z_zu, View.GONE);
        }

        if (z.eigen) {
            /* Eigene Zeile: Fläche leicht eingefärbt, Rang im Akzent, Name in Tinte. */
            r.setInt(R.id.w_z_wurzel, "setBackgroundColor", c.getColor(R.color.widget_zeile_eigen));
            r.setInt(R.id.w_z_rang, "setTextColor", c.getColor(R.color.widget_glut_text));
            r.setInt(R.id.w_z_name, "setTextColor", c.getColor(R.color.widget_tinte));
        }

        /*
         * Saisonzone am Rang — dieselbe Einteilung wie in der App-Tabelle
         * (Plätze 1–4 gefüllt, 5–6 mit Ring, 7–10 bernstein, 11–14 rot).
         * Zuletzt gesetzt, damit die Tinte des Abzeichens auch auf der eigenen
         * Zeile lesbar bleibt.
         */
        int abzeichen = 0;
        int tinte = 0;
        if (ZONE_HEIMRECHT.equals(z.zone)) {
            abzeichen = R.drawable.widget_zone_heimrecht;
            tinte = R.color.widget_zone_heimrecht_tinte;
        } else if (ZONE_PLAYOFFS.equals(z.zone)) {
            abzeichen = R.drawable.widget_zone_playoffs;
            tinte = R.color.widget_zone_playoffs_text;
        } else if (ZONE_PRE.equals(z.zone)) {
            abzeichen = R.drawable.widget_zone_pre;
            tinte = R.color.widget_zone_pre_text;
        } else if (ZONE_PLAYDOWN.equals(z.zone)) {
            abzeichen = R.drawable.widget_zone_playdown;
            tinte = R.color.widget_zone_playdown_text;
        }
        if (abzeichen != 0) {
            r.setInt(R.id.w_z_rang, "setBackgroundResource", abzeichen);
            r.setInt(R.id.w_z_rang, "setTextColor", c.getColor(tinte));
        }
        return r;
    }

    private static String zeitText(long millis, boolean mitSekunden) {
        if (millis <= 0) {
            return "–";
        }
        SimpleDateFormat f = new SimpleDateFormat(mitSekunden ? "HH:mm:ss" : "HH:mm", Locale.GERMANY);
        f.setTimeZone(TimeZone.getTimeZone("Europe/Berlin"));
        return f.format(new Date(millis));
    }
}
