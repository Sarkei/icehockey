package com.sarkei.eishockey.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.SystemClock;
import android.widget.RemoteViews;

import com.sarkei.eishockey.R;

import java.util.Locale;

/**
 * Nächstes-Spiel-Widget: Gegner, Countdown bis zum Anpfiff, Anstoßzeit.
 *
 * Läuft eine Partie, wechselt dasselbe Widget in die Live-Ansicht
 * (`widget_spiel_live.xml`): Wappen außen, Namen innen, Stand in der Mitte,
 * darunter die Torschüsse je Team und Drittel mit ablaufender Uhr.
 */
public class SpielWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        WidgetAktualisierer.zeichne(context, Stand.ausJson(WidgetDaten.statusJson(context)));
        WidgetAktualisierer.alle(context);
        LivePlan.plane(context);
    }

    static RemoteViews baue(Context c, Stand s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_spiel);
        v.setOnClickPendingIntent(R.id.w_spiel_wurzel, WidgetAktualisierer.appIntent(c));

        if (!s.verbunden) {
            v.setTextViewText(R.id.w_spiel_kicker, c.getString(R.string.widget_kicker_spiel));
            v.setTextViewText(R.id.w_spiel_meta, "");
            v.setTextViewText(R.id.w_spiel_gross, c.getString(R.string.widget_nicht_gekoppelt_kurz));
            v.setViewVisibility(R.id.w_spiel_countdown, android.view.View.GONE);
            v.setViewVisibility(R.id.w_spiel_gross, android.view.View.VISIBLE);
            v.setViewVisibility(R.id.w_spiel_heim_logo, android.view.View.GONE);
            v.setViewVisibility(R.id.w_spiel_gast_logo, android.view.View.GONE);
            return v;
        }

        if (s.live) {
            return baueLive(c, s);
        }

        v.setViewVisibility(R.id.w_spiel_uhr, android.view.View.GONE);

        v.setTextViewText(R.id.w_spiel_kicker, c.getString(R.string.widget_kicker_spiel));

        if (!s.hatSpiel) {
            v.setTextViewText(R.id.w_spiel_meta, "");
            v.setTextViewText(R.id.w_spiel_heim_name, "");
            v.setTextViewText(R.id.w_spiel_gast_name, "");
            v.setViewVisibility(R.id.w_spiel_heim_logo, android.view.View.GONE);
            v.setViewVisibility(R.id.w_spiel_gast_logo, android.view.View.GONE);
            v.setViewVisibility(R.id.w_spiel_countdown, android.view.View.GONE);
            v.setViewVisibility(R.id.w_spiel_gross, android.view.View.VISIBLE);
            v.setTextViewText(R.id.w_spiel_gross, c.getString(R.string.widget_kein_spiel));
            return v;
        }

        /* Paarung: beide Vereine mit Wappen, dazu Termin und Heimrecht oben rechts. */
        String heimName = !s.naechstesHeimName.isEmpty()
                ? s.naechstesHeimName
                : s.zuhause ? s.verein : s.gegner;
        String gastName = !s.naechstesGastName.isEmpty()
                ? s.naechstesGastName
                : s.zuhause ? s.gegner : s.verein;
        v.setTextViewText(R.id.w_spiel_heim_name, heimName);
        v.setTextViewText(R.id.w_spiel_gast_name, gastName);
        v.setViewVisibility(
                R.id.w_spiel_heim_logo, zeigeBild(v, c, R.id.w_spiel_heim_logo, s.naechstesHeimLogo));
        v.setViewVisibility(
                R.id.w_spiel_gast_logo, zeigeBild(v, c, R.id.w_spiel_gast_logo, s.naechstesGastLogo));
        v.setTextViewText(
                R.id.w_spiel_meta,
                terminText(s)
                        + " · "
                        + c.getString(s.zuhause ? R.string.widget_heim : R.string.widget_auswaerts));

        if (s.beginnMillis > 0) {
            long rest = s.beginnMillis - System.currentTimeMillis();
            if (rest > 0) {
                /*
                 * Über einem Tag ist eine tickende Uhr sinnlos: „50:33:50"
                 * liest niemand. Dann steht dort „in 2 T 2 Std" und der
                 * Launcher zeichnet beim nächsten Takt neu. Erst unter 24
                 * Stunden tickt der Chronometer sekundengenau.
                 */
                if (rest > 24L * 60 * 60 * 1000) {
                    v.setViewVisibility(R.id.w_spiel_countdown, android.view.View.GONE);
                    v.setViewVisibility(R.id.w_spiel_gross, android.view.View.VISIBLE);
                    v.setTextViewText(R.id.w_spiel_gross, restText(c, rest));
                    return v;
                }
                v.setViewVisibility(R.id.w_spiel_gross, android.view.View.GONE);
                v.setViewVisibility(R.id.w_spiel_countdown, android.view.View.VISIBLE);
                v.setChronometerCountDown(R.id.w_spiel_countdown, true);
                v.setChronometer(
                        R.id.w_spiel_countdown,
                        SystemClock.elapsedRealtime() + rest,
                        c.getString(R.string.widget_countdown_format),
                        true);
                return v;
            }
        }
        /* Anpfiff vorbei oder Zeit unklar: kein Countdown, nur die Paarung. */
        v.setViewVisibility(R.id.w_spiel_countdown, android.view.View.GONE);
        v.setViewVisibility(R.id.w_spiel_gross, android.view.View.GONE);
        return v;
    }

    /**
     * Laufende Partie: Wappen außen, Namen innen, Stand in der Mitte, darunter
     * je Team die Torschüsse und unten Drittel mit ablaufender Zeit.
     *
     * Ein eigenes Layout, weil RemoteViews keine Ansichten tauschen kann. Die
     * Uhr ist ein Chronometer mit countDown, das Android selbst jede Sekunde
     * weiterzählt; nachgeführt wird sie mit jedem Abruf (45 s). Liefert die
     * Quelle keine Schüsse (DEL2 während der Partie), bleibt die Zeile weg —
     * erfunden wird nichts.
     */
    private static RemoteViews baueLive(Context c, Stand s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_spiel_live);
        v.setOnClickPendingIntent(R.id.w_sl_wurzel, WidgetAktualisierer.appIntent(c));

        String heimName = s.liveHeimName.isEmpty() ? s.liveHeim : s.liveHeimName;
        String gastName = s.liveGastName.isEmpty() ? s.liveGast : s.liveGastName;
        v.setTextViewText(R.id.w_sl_heim_name, heimName);
        v.setTextViewText(R.id.w_sl_gast_name, gastName);
        v.setTextViewText(R.id.w_sl_stand, s.liveHeimTore + ":" + s.liveGastTore);

        v.setViewVisibility(R.id.w_sl_heim_logo, zeigeBild(v, c, R.id.w_sl_heim_logo, s.liveHeimLogo));
        v.setViewVisibility(R.id.w_sl_gast_logo, zeigeBild(v, c, R.id.w_sl_gast_logo, s.liveGastLogo));

        if (s.hatSchuesse) {
            v.setViewVisibility(R.id.w_sl_heim_schuss, android.view.View.VISIBLE);
            v.setViewVisibility(R.id.w_sl_gast_schuss, android.view.View.VISIBLE);
            v.setTextViewText(R.id.w_sl_heim_schuss, c.getString(R.string.widget_schuss, s.liveSchuesseHeim));
            v.setTextViewText(R.id.w_sl_gast_schuss, c.getString(R.string.widget_schuss, s.liveSchuesseGast));
        } else {
            v.setViewVisibility(R.id.w_sl_heim_schuss, android.view.View.GONE);
            v.setViewVisibility(R.id.w_sl_gast_schuss, android.view.View.GONE);
        }

        v.setTextViewText(R.id.w_sl_drittel, drittelText(c, s.liveDrittel));

        /*
         * Überzahl: „PP SBR", solange eine Strafe läuft — Tim: „im live widget
         * live mit reinschreiben ... ob einer grad powerplay hat". Die
         * Restzeit steht nicht dabei; dafür ist die Zeile zu schmal, die Uhr
         * des Drittels sitzt daneben.
         */
        if (!s.liveUeberzahl.isEmpty()) {
            String kurz = "heim".equals(s.liveUeberzahl) ? s.liveHeim : s.liveGast;
            if (kurz.isEmpty()) {
                kurz = "heim".equals(s.liveUeberzahl) ? heimName : gastName;
            }
            v.setViewVisibility(R.id.w_sl_pp, android.view.View.VISIBLE);
            v.setTextViewText(R.id.w_sl_pp, c.getString(R.string.widget_pp, kurz));
        } else {
            v.setViewVisibility(R.id.w_sl_pp, android.view.View.GONE);
        }

        /*
         * Restzeit im Drittel: Dauer minus verstrichene Zeit, abzüglich der
         * Zeit, die seit dem Abruf vergangen ist. Damit stimmt die Uhr auch
         * dann, wenn der Serverwert 20 s alt ist.
         */
        long rest = 0;
        if (s.liveUhrSekunden >= 0 && s.liveDauerSekunden > 0) {
            long vergangen = s.liveAbgerufenMillis > 0
                    ? Math.max(0, System.currentTimeMillis() - s.liveAbgerufenMillis)
                    : 0;
            rest = s.liveDauerSekunden * 1000L - s.liveUhrSekunden * 1000L - vergangen;
        }
        if (rest > 0) {
            v.setViewVisibility(R.id.w_sl_uhr, android.view.View.VISIBLE);
            v.setChronometerCountDown(R.id.w_sl_uhr, true);
            v.setChronometer(R.id.w_sl_uhr, SystemClock.elapsedRealtime() + rest, null, true);
        } else {
            v.setViewVisibility(R.id.w_sl_uhr, android.view.View.GONE);
        }
        return v;
    }

    /** Setzt das Wappen, wenn es im Cache liegt. Gibt die Sichtbarkeit zurück. */
    private static int zeigeBild(RemoteViews v, Context c, int id, String url) {
        android.graphics.Bitmap bild = WidgetBilder.bild(c, url);
        if (bild == null) {
            return android.view.View.GONE;
        }
        v.setImageViewBitmap(id, bild);
        return android.view.View.VISIBLE;
    }

    /** „in 2 T 2 Std" für alles über einem Tag. */
    private static String restText(Context c, long millis) {
        long stunden = millis / (60L * 60 * 1000);
        long tage = stunden / 24;
        long restStunden = stunden % 24;
        if (tage <= 0) {
            return c.getString(R.string.widget_countdown_stunden, stunden);
        }
        return c.getString(R.string.widget_countdown_tage, tage, restStunden);
    }

    /** „Sa 19:30" aus ISO-Datum und Uhrzeit. */
    static String terminText(Stand s) {
        if (s.datum.length() < 10) {
            return s.zeit;
        }
        try {
            java.text.SimpleDateFormat ein =
                    new java.text.SimpleDateFormat("yyyy-MM-dd", Locale.GERMANY);
            java.util.Date d = ein.parse(s.datum.substring(0, 10));
            java.text.SimpleDateFormat aus =
                    new java.text.SimpleDateFormat("EEE", Locale.GERMANY);
            String tag = aus.format(d).replace(".", "");
            return s.zeit.isEmpty() ? tag : tag + " " + s.zeit;
        } catch (Exception e) {
            return s.zeit;
        }
    }

    private static String drittelText(Context c, int drittel) {
        if (drittel <= 0) {
            return c.getString(R.string.widget_drittel_unbekannt);
        }
        return c.getString(R.string.widget_drittel, drittel);
    }
}
