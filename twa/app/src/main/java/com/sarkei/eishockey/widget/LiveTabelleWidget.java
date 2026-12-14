package com.sarkei.eishockey.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import com.sarkei.eishockey.R;

import java.util.Locale;

/**
 * Großes Tabellen-Widget: die ganze Liga auf einem Blick.
 *
 * Die Zeilen setzt diese Klasse zur Laufzeit zusammen (`RemoteViews.addView`),
 * weil Vereinanzahl und Live-Marken vom Server kommen. Rang und Punkte sind
 * dieselben Zahlen wie in der App — beide kommen aus `rechneLiveTabelle`, damit
 * Widget und Tabelle nie auseinanderlaufen.
 *
 * Am Spieltag ist es dieselbe Tabelle wie in der App: Pfeil neben dem Rang für
 * auf- oder abgestiegene Plätze, Marke mit Ergebnis der heutigen Partie, rechts
 * die Punkte des Tages und die Tore-Differenz für jeden Verein. Nach
 * Mitternacht fällt alles davon weg — dann ist es wieder die normale Tabelle.
 *
 * Während in der Liga gespielt wird, hält `LivePlan` das Widget im 45-Sekunden-
 * Takt; sonst genügt der Launcher-Takt und ein Herzschlag alle 15 Minuten.
 */
public class LiveTabelleWidget extends AppWidgetProvider {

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

    /**
     * Nach dem Ziehen am Rand bleibt die Zeilenzahl gleich — die Liste scrollt.
     * Der Aufruf zeichnet trotzdem neu, damit ein lange nicht aktualisiertes
     * Widget nach dem Vergrößern nicht mit altem Stand dasteht.
     */
    @Override
    public void onAppWidgetOptionsChanged(
            Context context, AppWidgetManager manager, int id, Bundle neueGroesse) {
        WidgetAktualisierer.zeichne(context, Stand.ausJson(WidgetDaten.statusJson(context)));
    }

    /**
     * Kopf und Spaltenzeile des Widgets; die Vereinszeilen liefert
     * `TabellenZeilenFabrik` über die ListView.
     *
     * `widgetId` steckt im Intent an den Dienst: ohne eigene Daten-URI je Widget
     * teilen sich zwei Tabellen-Widgets denselben Adapter.
     */
    static RemoteViews baue(Context c, Stand s, int widgetId) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_live_tabelle);
        v.setOnClickPendingIntent(R.id.w_lt_wurzel, WidgetAktualisierer.appIntent(c));

        /*
         * Zeilen kommen aus dem Dienst. Der Füll-Intent öffnet beim Tippen auf
         * eine Zeile die App — im Widget gilt der Klick der Wurzel nicht für
         * die Liste.
         */
        Intent liste = new Intent(c, TabellenListeDienst.class);
        liste.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        liste.setData(Uri.parse(liste.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(android.R.id.list, liste);
        v.setPendingIntentTemplate(android.R.id.list, WidgetAktualisierer.appIntent(c));

        if (!s.verbunden || s.zeilen.isEmpty()) {
            v.setTextViewText(R.id.w_lt_kicker, c.getString(R.string.widget_kicker_tabelle));
            v.setTextViewText(R.id.w_lt_meta, "");
            v.setViewVisibility(R.id.w_lt_kopf, View.GONE);
            v.setViewVisibility(android.R.id.list, View.GONE);
            v.setViewVisibility(R.id.w_lt_leer, View.VISIBLE);
            v.setTextViewText(
                    R.id.w_lt_leer,
                    c.getString(
                            s.verbunden ? R.string.widget_keine_tabelle : R.string.widget_lt_nicht_gekoppelt));
            return v;
        }

        v.setViewVisibility(R.id.w_lt_kopf, View.VISIBLE);
        v.setViewVisibility(android.R.id.list, View.VISIBLE);
        v.setViewVisibility(R.id.w_lt_leer, View.GONE);
        v.setTextViewText(
                R.id.w_lt_kicker,
                c.getString(R.string.widget_lt_kicker, s.liga.toUpperCase(Locale.GERMANY)));

        /* Am Spieltag trägt die Tabelle dieselben Spalten wie die App. */
        v.setViewVisibility(R.id.w_lt_kopf_zu, s.ligaFenster ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.w_lt_kopf_diff, s.ligaFenster ? View.VISIBLE : View.GONE);

        int beteiligt = 0;
        for (Stand.Zeile z : s.zeilen) {
            if (z.live) {
                beteiligt += 1;
            }
        }
        /* Zwei Zeilen je Partie — gerundet, falls ein Verein nicht in der Tabelle steht. */
        int partien = Math.max(1, beteiligt / 2);
        v.setTextViewText(R.id.w_lt_meta, metaText(c, s, partien));

        return v;
    }

    /**
     * Kopfzeile rechts: „2 live“ an Spieltagen. Seit 2.17.0 passt immer die
     * ganze Liga in die Liste, deshalb gibt es keinen Kürzungshinweis mehr.
     */
    private static String metaText(Context c, Stand s, int partien) {
        if (s.ligaLive) {
            return c.getString(R.string.widget_lt_meta_live, partien);
        }
        return "";
    }

    /**
     * Eine Zeile als RemoteViews. Package-sichtbar, weil `TabellenZeilenFabrik`
     * und die Debug-Probe (`LiveProbe`) dieselbe Zeile zeichnen — die Farben
     * dürfen nur an einer Stelle stehen.
     */
    static RemoteViews zeile(Context c, Stand.Zeile z, boolean fenster) {
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.widget_zeile_tabelle);
        r.setTextViewText(R.id.w_z_rang, String.valueOf(z.rang));
        r.setTextViewText(R.id.w_z_name, z.team);
        r.setTextViewText(R.id.w_z_sp, String.valueOf(z.spiele));
        r.setTextViewText(R.id.w_z_p, String.valueOf(z.punkte));

        /*
         * Pfeil für die Platzänderung — nur am Spieltag und nur, wenn sich der
         * Platz wirklich verschoben hat. Leer bleibt die Spalte trotzdem, damit
         * der Rang in allen Zeilen auf einer Linie steht.
         */
        if (fenster && z.plaetze != 0) {
            r.setTextViewText(R.id.w_z_pfeil, z.plaetze > 0 ? "▲" : "▼");
            r.setInt(
                    R.id.w_z_pfeil,
                    "setTextColor",
                    c.getColor(z.plaetze > 0 ? R.color.widget_gruen_text : R.color.widget_live));
        } else {
            r.setTextViewText(R.id.w_z_pfeil, "");
        }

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
        } else if (fenster && z.beendet && !z.ergebnis.isEmpty()) {
            /*
             * Partie vorbei, aber der Spieltag läuft noch: das Ergebnis bleibt
             * bis Mitternacht stehen — Tim: „das man immer sieht welches team
             * hat wie gespielt". Grün bei Sieg, rot bei Niederlage, leise beim
             * Unentschieden.
             */
            r.setViewVisibility(R.id.w_z_live, View.VISIBLE);
            r.setTextViewText(
                    R.id.w_z_live,
                    z.zeichen.isEmpty() ? z.ergebnis : z.ergebnis + " " + z.zeichen);
            r.setInt(R.id.w_z_live, "setBackgroundResource", R.drawable.widget_zeit_marke);
            int tinte = R.color.widget_leise;
            if ("S".equals(z.zeichen)) {
                tinte = R.color.widget_gruen_text;
            } else if ("N".equals(z.zeichen)) {
                tinte = R.color.widget_live;
            }
            r.setInt(R.id.w_z_live, "setTextColor", c.getColor(tinte));
        } else {
            r.setViewVisibility(R.id.w_z_live, View.GONE);
        }

        if (fenster) {
            /*
             * Zuwachs durch die heutige Partie: „+3" bei Sieg, „0" sonst.
             * Rot nur, wenn der Verein die Partie verloren hat — und die Spalte
             * bleibt leer, wo an diesem Tag gar nicht gespielt wird.
             *
             * Die Zelle steht am Spieltag in jeder Zeile, auch leer. `GONE`
             * nahm ihr die 26dp: Spiele und Punkte rutschten nach rechts, und
             * nur die Zeilen mit laufender Partie fluchteten noch.
             */
            r.setViewVisibility(R.id.w_z_zu, View.VISIBLE);
            if (!z.spieltHeute || (!z.live && !z.beendet)) {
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
                } else if (z.beendet && "N".equals(z.zeichen)) {
                    farbe = R.color.widget_live;
                } else {
                    farbe = R.color.widget_leise;
                }
                r.setInt(R.id.w_z_zu, "setTextColor", c.getColor(farbe));
            }

            /*
             * Tore-Differenz „±" — am Spieltag bei jedem Verein, auch bei
             * spielfreien. Grün im Plus, rot im Minus, leise bei Null.
             */
            r.setViewVisibility(R.id.w_z_diff, View.VISIBLE);
            r.setTextViewText(R.id.w_z_diff, z.diff > 0 ? "+" + z.diff : String.valueOf(z.diff));
            int diffFarbe = R.color.widget_leise;
            if (z.diff > 0) {
                diffFarbe = R.color.widget_gruen_text;
            } else if (z.diff < 0) {
                diffFarbe = R.color.widget_live;
            }
            r.setInt(R.id.w_z_diff, "setTextColor", c.getColor(diffFarbe));
        } else {
            r.setViewVisibility(R.id.w_z_zu, View.GONE);
            r.setViewVisibility(R.id.w_z_diff, View.GONE);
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
}
