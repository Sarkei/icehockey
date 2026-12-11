package com.sarkei.eishockey.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Wann die Live-Meldung das nächste Mal nachsieht.
 *
 * **Warum ein Wecker und kein Dienst:** Die Meldung muss auch dann stimmen,
 * wenn die App zu ist. Ein Vordergrunddienst wäre der übliche Weg, kostet aber
 * eine dauerhafte Rechenzeit-Anzeige und eine eigene Erlaubnis. Für einen
 * Spielstand reicht eine Weckerkette: ein Weckruf holt den Stand, zeichnet
 * Meldung und Widgets neu und plant den nächsten.
 *
 * Takt:
 *  - **außerhalb des Fensters** ein einziger Weckruf, exakt auf eine Stunde
 *    vor dem Anpfiff. Kein Netzverkehr bis dahin.
 *  - **im Vorfenster** alle zehn Minuten, in den letzten fünf Minuten jede
 *    Minute — so wird der Anpfiff pünktlich erkannt.
 *  - **während der Partie** alle 15 Sekunden — derselbe Takt, in dem auch die
 *    App den Spielstand nachlädt. Mit 45 Sekunden hing die Tabelle im Widget
 *    bis zu einer Minute hinter dem Stand her, den die Live-Ansicht schon
 *    zeigte; Tim sah „die Punkte aktualisieren sich nicht".
 *  - **großes Tabellen-Widget** (Liga-Spielplan): 15 Sekunden, solange in der
 *    Liga gespielt wird, sonst ein Herzschlag alle 15 Minuten und ein Weckruf
 *    genau zum nächsten Anpfiff.
 *
 * Im Doze-Schlaf drosselt Android auf etwa neun Minuten. Das ist verkraftbar:
 * die Spielzeit im Widget und in der Meldung zeichnet der Launcher selbst
 * weiter, nur der Stand kann dann später kommen — und Tore meldet zusätzlich
 * der Push-Weg.
 */
public final class LivePlan {

    static final String AKTION_TAKT = "com.sarkei.eishockey.LIVE_TAKT";
    static final String AKTION_STUMM = "com.sarkei.eishockey.LIVE_STUMM";

    /** Ab hier steht die Meldung in der Leiste. */
    static final long FENSTER_VOR = 60L * 60 * 1000;
    /** Notausstieg: egal was der Server sagt, danach ist Schluss. */
    static final long NACHLAUF = 4L * 60 * 60 * 1000;

    private static final int ANFRAGE = 4301;
    private static final long TAKT_RUHE = 10L * 60 * 1000;
    private static final long TAKT_KNAPP = 60L * 1000;
    private static final long TAKT_LIVE = 15L * 1000;
    private static final long TAKT_HERZ = 15L * 60 * 1000;
    private static final long KNAPP_AB = 5L * 60 * 1000;

    private LivePlan() {
    }

    private static PendingIntent wecker(Context c) {
        Intent i = new Intent(c, LiveWecker.class).setAction(AKTION_TAKT);
        return PendingIntent.getBroadcast(
                c, ANFRAGE, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Plant den nächsten Weckruf aus dem zuletzt bekannten Stand. */
    public static void plane(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }
        PendingIntent pi = wecker(c);
        am.cancel(pi);

        long jetzt = System.currentTimeMillis();
        long naechster = naechsteZeit(
                Stand.ausJson(WidgetDaten.statusJson(c)), jetzt, grosseTabelleSteht(c));
        if (naechster <= 0) {
            return;
        }
        try {
            if (kannExakt(am)) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, naechster, pi);
            } else {
                /*
                 * Ohne exakte Erlaubnis bleibt nur ein Fenster. Zehn Minuten
                 * sind das Kleinste, das Android ab Version 31 zulässt —
                 * lieber ungenau als gar nicht.
                 */
                am.setWindow(AlarmManager.RTC_WAKEUP, naechster, TAKT_RUHE, pi);
            }
        } catch (SecurityException e) {
            am.setWindow(AlarmManager.RTC_WAKEUP, naechster, TAKT_RUHE, pi);
        }
    }

    private static boolean kannExakt(AlarmManager am) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        return am.canScheduleExactAlarms();
    }

    /** Steht das große Tabellen-Widget auf einem Homescreen? */
    private static boolean grosseTabelleSteht(Context c) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        if (manager == null) {
            return false;
        }
        return manager.getAppWidgetIds(new ComponentName(c, LiveTabelleWidget.class)).length > 0;
    }

    /** Nächster Weckzeitpunkt in Millisekunden, 0 wenn gerade nichts ansteht. */
    static long naechsteZeit(Stand s, long jetzt, boolean ligaWidget) {
        if (s == null || !s.verbunden) {
            return 0L;
        }
        if (s.live) {
            long beginn = s.liveBeginnMillis > 0 ? s.liveBeginnMillis : jetzt;
            return jetzt < beginn + NACHLAUF ? jetzt + TAKT_LIVE : 0L;
        }
        /*
         * Irgendwo in der Liga läuft eine Partie: nur mit dem großen Widget im
         * Live-Takt bleiben — Rang, Punkte und Marke sollen mitwandern. Ohne
         * das Widget wäre das Netz alle 45 Sekunden für nichts.
         */
        if (s.ligaLive && ligaWidget) {
            return jetzt + TAKT_LIVE;
        }

        long eigen = eigeneZeit(s, jetzt);
        if (!ligaWidget) {
            return eigen;
        }
        /*
         * Das große Widget hält sich selbst frisch: Herzschlag für „Stand“ und
         * Live-Marke, dazu ein Weckruf zum nächsten Anpfiff der Liga. Ohne den
         * würde der Beginn einer fremden Partie erst beim halbstündlichen
         * Launcher-Takt auffallen.
         */
        long zeit = eigen <= 0 ? jetzt + TAKT_HERZ : Math.min(eigen, jetzt + TAKT_HERZ);
        if (s.ligaAnpfiffMillis > jetzt) {
            zeit = Math.min(zeit, s.ligaAnpfiffMillis + 60_000L);
            /*
             * Das Zeitfenster der Tabelle beginnt eine Stunde vor dem ersten
             * Anpfiff. Ohne diesen Weckruf erschienen die Live-Spalten erst
             * beim nächsten Herzschlag — bis zu 15 Minuten zu spät.
             */
            long fenster = s.ligaAnpfiffMillis - FENSTER_VOR + 5_000L;
            if (fenster > jetzt) {
                zeit = Math.min(zeit, fenster);
            }
        }
        return zeit;
    }

    /** Nächster Weckruf allein aus der eigenen Partie; 0, wenn nichts ansteht. */
    private static long eigeneZeit(Stand s, long jetzt) {
        if (!s.hatSpiel || s.beginnMillis <= 0) {
            return 0L;
        }
        long beginn = s.beginnMillis;
        if (jetzt < beginn - FENSTER_VOR) {
            /* Vor dem Vorfenster: nur ein Weckruf, genau eine Stunde vorher. */
            return beginn - FENSTER_VOR;
        }
        if (jetzt < beginn - KNAPP_AB) {
            return jetzt + TAKT_RUHE;
        }
        if (jetzt < beginn) {
            return jetzt + TAKT_KNAPP;
        }
        if (jetzt < beginn + 30L * 60 * 1000) {
            /* Anpfiff müsste durch sein — jede Minute nachsehen, ob live gemeldet wird. */
            return jetzt + TAKT_KNAPP;
        }
        if (jetzt < beginn + 3L * 60 * 60 * 1000) {
            return jetzt + TAKT_RUHE;
        }
        return 0L;
    }
}
