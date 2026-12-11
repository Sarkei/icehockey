package com.sarkei.eishockey.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * Wann die Live-Kette das nächste Mal nachsieht.
 *
 * **Zwei Räder, ein Takt:** Im heißen Fenster tickt der Vordergrunddienst
 * (`LiveDienst`) im 15-Sekunden-Takt — Wecker allein schaffen das nicht, weil
 * Android sie im Doze-Schlaf auf einen pro neun Minuten drosselt und im
 * App-Standby zusätzlich verschiebt. Außerhalb des Fensters genügt die
 * Weckerkette, die kein Rechenzeit-Budget kostet.
 *
 * Takt:
 *  - **außerhalb des Fensters** ein einziger Weckruf, exakt auf eine Stunde
 *    vor dem Anpfiff — plus Herzschlag alle 15 Minuten, solange ein Widget
 *    liegt und der letzte Stand frisch ist.
 *  - **im Vorfenster** jede Minute über den Dienst (60 min bis zum Anpfiff),
 *    damit der Anpfiff pünktlich erkannt wird.
 *  - **während der Partie** alle 15 Sekunden über den Dienst — derselbe Takt,
 *    in dem auch die App den Spielstand nachlädt.
 *  - **großes Tabellen-Widget** (Liga-Spielplan): ebenfalls 15 Sekunden,
 *    solange in der Liga gespielt wird.
 *
 * Im Doze-Schlaf bleibt die Kette zusätzlich dadurch am Leben, dass der nächste
 * Weckruf **vor** dem Abruf gestellt wird: beendet Android den Prozess mitten
 * im Netzaufruf, ist der nächste Termin trotzdem gesetzt.
 */
public final class LivePlan {

    static final String AKTION_TAKT = "com.sarkei.eishockey.LIVE_TAKT";
    static final String AKTION_STUMM = "com.sarkei.eishockey.LIVE_STUMM";

    /** Ab hier steht die Meldung in der Leiste und läuft der Dienst im Minutentakt. */
    static final long FENSTER_VOR = 60L * 60 * 1000;
    /** Notausstieg: egal was der Server sagt, danach ist Schluss. */
    static final long NACHLAUF = 4L * 60 * 60 * 1000;
    /** So lange nach dem Anpfiff gilt eine Partie noch als „müsste gleich live sein". */
    private static final long ANLAUF = 20L * 60 * 1000;

    private static final int ANFRAGE = 4301;
    private static final long TAKT_RUHE = 10L * 60 * 1000;
    private static final long TAKT_KNAPP = 60L * 1000;
    private static final long TAKT_LIVE = 15L * 1000;
    private static final long TAKT_HERZ = 15L * 60 * 1000;
    /** Wächterwecker, solange der Dienst selbst tickt. */
    private static final long TAKT_WACHE = 5L * 60 * 1000;
    private static final long KNAPP_AB = 5L * 60 * 1000;

    private LivePlan() {
    }

    private static PendingIntent wecker(Context c) {
        Intent i = new Intent(c, LiveWecker.class).setAction(AKTION_TAKT);
        return PendingIntent.getBroadcast(
                c, ANFRAGE, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Plant den nächsten Weckruf aus dem zuletzt bekannten Stand und steuert den Dienst. */
    public static void plane(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            return;
        }
        PendingIntent pi = wecker(c);
        am.cancel(pi);

        long jetzt = System.currentTimeMillis();
        Stand s = Stand.ausJson(WidgetDaten.statusJson(c));
        boolean liga = ligaWidgetSteht(c);

        long naechster;
        if (takt(s, jetzt, liga) > 0) {
            /*
             * Heiß: der Dienst tickt selbst. Der Wecker bleibt Wächter —
             * verweigert Android den Dienststart im Hintergrund, holt er im
             * Minutentakt, bis der Dienst läuft.
             */
            LiveDienst.starte(c);
            naechster = jetzt + (LiveDienst.laeuft() ? TAKT_WACHE : TAKT_KNAPP);
        } else {
            LiveDienst.stoppe(c);
            naechster = naechsteZeit(s, jetzt, liga);
            long nachholen = nachholZeit(c, s, jetzt);
            if (naechster <= 0) {
                naechster = nachholen;
            } else if (nachholen > 0) {
                naechster = Math.min(naechster, nachholen);
            }
        }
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
    static boolean ligaWidgetSteht(Context c) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        if (manager == null) {
            return false;
        }
        return manager.getAppWidgetIds(new ComponentName(c, LiveTabelleWidget.class)).length > 0;
    }

    /** Liegt überhaupt ein Widget der App auf einem Homescreen? */
    private static boolean widgetSteht(Context c) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        if (manager == null) {
            return false;
        }
        return manager.getAppWidgetIds(new ComponentName(c, SpielWidget.class)).length > 0
                || manager.getAppWidgetIds(new ComponentName(c, TabelleWidget.class)).length > 0
                || ligaWidgetSteht(c);
    }

    /**
     * Takt für den Vordergrunddienst; 0 heißt „nichts zu tun".
     *
     * Während einer Partie und im Vorfenster zählen Sekunden, darum 15
     * Sekunden. Im Vorfenster reicht jede Minute: der Anpfiff soll pünktlich
     * auffallen, der Countdown läuft ohnehin im Launcher weiter.
     */
    static long takt(Stand s, long jetzt, boolean ligaWidget) {
        if (s == null || !s.verbunden) {
            return 0L;
        }
        if (s.live) {
            long beginn = s.liveBeginnMillis > 0 ? s.liveBeginnMillis : jetzt;
            return jetzt < beginn + NACHLAUF ? TAKT_LIVE : 0L;
        }
        if (s.ligaLive && ligaWidget) {
            return TAKT_LIVE;
        }
        if (s.hatSpiel && s.beginnMillis > 0) {
            long rest = s.beginnMillis - jetzt;
            if (rest <= FENSTER_VOR && rest > -ANLAUF) {
                return TAKT_KNAPP;
            }
        }
        if (ligaWidget && s.ligaAnpfiffMillis > jetzt
                && s.ligaAnpfiffMillis - jetzt <= FENSTER_VOR) {
            return TAKT_KNAPP;
        }
        return 0L;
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
         * das Widget wäre das Netz alle 15 Sekunden für nichts.
         */
        if (s.ligaLive && ligaWidget) {
            return jetzt + TAKT_LIVE;
        }

        long eigen = eigeneZeit(s, jetzt);
        if (!ligaWidget) {
            return eigen;
        }
        /*
         * Das große Widget hält sich selbst frisch: Herzschlag für „Stand" und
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

    /**
     * Rückfall, damit die Kette nie abreißt: solange ein Widget liegt und ein
     * Zugang besteht, gibt es immer einen nächsten Weckruf.
     *
     * Vorher endete die Kette, sobald der zuletzt bekannte Stand „nichts zu
     * tun" sagte. Ein einziger fehlgeschlagener Abruf konnte sie damit für
     * Stunden stilllegen — Tim sah ein Widget, das erst beim Öffnen der App
     * wieder weiterlief.
     */
    private static long nachholZeit(Context c, Stand s, long jetzt) {
        if (s == null || !s.verbunden || !widgetSteht(c)) {
            return 0L;
        }
        long alter = jetzt - WidgetDaten.stand(c);
        if (alter > 3 * TAKT_LIVE) {
            /* Der letzte Abruf ist alt: jede Minute nachfassen statt zu warten. */
            return jetzt + TAKT_KNAPP;
        }
        return jetzt + TAKT_HERZ;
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
