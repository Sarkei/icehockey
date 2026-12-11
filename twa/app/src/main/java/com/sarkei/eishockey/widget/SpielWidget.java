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
 * Läuft eine Partie, zeigt dasselbe Widget den Stand statt des Countdowns.
 * Eine Zahl, die Tim ohne Öffnen der App wissen will — deshalb keine drei
 * gleichrangigen Werte.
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
            v.setTextViewText(R.id.w_spiel_klein, c.getString(R.string.widget_tippen_verbinden));
            v.setViewVisibility(R.id.w_spiel_countdown, android.view.View.GONE);
            return v;
        }

        if (s.live) {
            v.setTextViewText(
                    R.id.w_spiel_kicker,
                    c.getString(R.string.widget_kicker_live, drittelText(c, s.liveDrittel)));
            v.setTextViewText(R.id.w_spiel_meta, "");
            v.setViewVisibility(R.id.w_spiel_countdown, android.view.View.GONE);
            v.setViewVisibility(R.id.w_spiel_gross, android.view.View.VISIBLE);
            v.setTextViewText(R.id.w_spiel_gross, s.liveHeimTore + ":" + s.liveGastTore);
            v.setTextViewText(R.id.w_spiel_klein, s.liveHeim + " – " + s.liveGast);

            /*
             * Spielzeit ab Anpfiff, aufwärts. Der Launcher zeichnet den
             * Chronometer selbst weiter, deshalb tickt die Uhr auch dann, wenn
             * niemand den Server fragt. Über vier Stunden stimmt etwas nicht —
             * dann bleibt sie weg statt „5:12:44" anzuzeigen.
             */
            long gelaufen = System.currentTimeMillis() - s.liveBeginnMillis;
            if (s.liveBeginnMillis > 0 && gelaufen > 0 && gelaufen < 4L * 60 * 60 * 1000) {
                v.setViewVisibility(R.id.w_spiel_uhr, android.view.View.VISIBLE);
                v.setChronometerCountDown(R.id.w_spiel_uhr, false);
                v.setChronometer(
                        R.id.w_spiel_uhr,
                        SystemClock.elapsedRealtime() - gelaufen,
                        null,
                        true);
            } else {
                v.setViewVisibility(R.id.w_spiel_uhr, android.view.View.GONE);
            }
            return v;
        }

        v.setViewVisibility(R.id.w_spiel_uhr, android.view.View.GONE);

        v.setTextViewText(R.id.w_spiel_kicker, c.getString(R.string.widget_kicker_spiel));
        String gegner = s.gegnerKurz.isEmpty() ? s.gegner : s.gegnerKurz;
        v.setTextViewText(
                R.id.w_spiel_meta,
                s.zuhause ? s.vereinKurz + " – " + gegner : gegner + " – " + s.vereinKurz);

        if (!s.hatSpiel) {
            v.setViewVisibility(R.id.w_spiel_countdown, android.view.View.GONE);
            v.setViewVisibility(R.id.w_spiel_gross, android.view.View.VISIBLE);
            v.setTextViewText(R.id.w_spiel_gross, c.getString(R.string.widget_kein_spiel));
            v.setTextViewText(R.id.w_spiel_klein, "");
            return v;
        }

        v.setViewVisibility(R.id.w_spiel_gross, android.view.View.GONE);
        v.setTextViewText(R.id.w_spiel_klein, zeile(c, s));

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
        /* Anpfiff vorbei oder Zeit unklar: kein Countdown, nur Termin. */
        v.setViewVisibility(R.id.w_spiel_countdown, android.view.View.GONE);
        return v;
    }

    /** „So 17:00 · Heim" rechts neben dem Countdown. */
    private static String zeile(Context c, Stand s) {
        StringBuilder sb = new StringBuilder(terminText(s));
        sb.append(" · ")
                .append(s.zuhause ? c.getString(R.string.widget_heim) : c.getString(R.string.widget_auswaerts));
        return sb.toString();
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
