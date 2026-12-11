package com.sarkei.eishockey.widget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationManagerCompat;

import com.sarkei.eishockey.LauncherActivity;
import com.sarkei.eishockey.R;

/**
 * Die Dauerbenachrichtigung zum Spiel.
 *
 * Zwei Zustände, eine Kennung — die Meldung wird also ersetzt, nicht doppelt
 * angezeigt:
 *
 *  - **eine Stunde vor dem Anpfiff** Paarung, Anpfiffzeit und Heim/Auswärts.
 *    Rechts steht die Restzeit, die Android selbst weiterrechnet („in 43 Min").
 *  - **während der Partie** der Stand als Titel und eine Spielzeit, die ab dem
 *    Anpfiff hochzählt. `setUsesChronometer` lässt Android die Uhr zeichnen —
 *    die Meldung tickt damit auch ohne Netz weiter.
 *
 * Beides ist `setOngoing(true)`: sie lässt sich nicht wegwischen und bleibt
 * stehen, bis das Spiel vorbei ist. Damit das keine Sackgasse wird, hängt ein
 * Knopf „Ausblenden" daran — er merkt sich die Partie und schweigt bis zum
 * nächsten Spiel.
 */
final class LiveMeldung {

    private static final String KANAL = "live_spiel";
    static final int KENNUNG = 4212;
    private static final int ANFRAGE_OEFFNEN = 4311;
    private static final int ANFRAGE_STUMM = 4312;

    private static final long NACHLAUF_START = 10L * 60 * 1000;

    private static final String ABLAGE = "eis_live";
    private static final String STUMM = "stumm_spiel";

    private LiveMeldung() {
    }

    /** Entscheidet, was gerade zu zeigen ist — und räumt weg, was nicht mehr gilt. */
    static void zeigeOderWeg(Context c, Stand s) {
        long jetzt = System.currentTimeMillis();
        if (s == null || !s.verbunden) {
            weg(c);
            return;
        }
        if (s.live) {
            if (!s.liveSpielId.isEmpty() && s.liveSpielId.equals(stummSpiel(c))) {
                weg(c);
                return;
            }
            zeigeLive(c, s, jetzt);
            return;
        }
        if (s.hatSpiel && s.beginnMillis > 0) {
            long rest = s.beginnMillis - jetzt;
            /*
             * Zehn Minuten Gnade nach dem Anpfiff: der Server setzt das
             * Live-Kennzeichen erst mit dem ersten Bully. Ohne diese Spanne
             * würde die Meldung genau dann verschwinden, wenn das Spiel
             * anfängt, und eine Minute später wiederkommen.
             */
            if (rest > -NACHLAUF_START && rest <= LivePlan.FENSTER_VOR) {
                zeigeVor(c, s, rest);
                return;
            }
        }
        weg(c);
    }

    /* ------------------------------------------------------------ Zustände */

    private static void zeigeVor(Context c, Stand s, long rest) {
        Notification n = baueVor(c, s, rest);
        if (n != null) {
            zeige(c, n);
        }
    }

    static Notification baueVor(Context c, Stand s, long rest) {
        Notification.Builder b = bauer(c, s.liveSpielId);
        if (b == null) {
            return null;
        }
        String eigener = s.vereinKurz.isEmpty() ? s.verein : s.vereinKurz;
        String gegner = s.gegnerKurz.isEmpty() ? s.gegner : s.gegnerKurz;
        String heim = s.zuhause ? eigener : gegner;
        String gast = s.zuhause ? gegner : eigener;
        String ort = c.getString(s.zuhause ? R.string.widget_heim : R.string.widget_auswaerts);

        String text = s.spieltag > 0
                ? c.getString(R.string.live_text_vor_spieltag, s.zeit, s.spieltag, ort)
                : c.getString(R.string.live_text_vor, s.zeit, ort);

        b.setContentTitle(c.getString(R.string.live_titel, heim, gast))
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setWhen(s.beginnMillis)
                .setShowWhen(true)
                .setUsesChronometer(false);
        if (rest > 0) {
            /* Verschwindet zum Anpfiff von selbst, falls der Wecker hängt. */
            b.setTimeoutAfter(rest);
        }

        return b.build();
    }

    private static void zeigeLive(Context c, Stand s, long jetzt) {
        Notification n = baueLive(c, s, jetzt);
        if (n != null) {
            zeige(c, n);
        }
    }

    static Notification baueLive(Context c, Stand s, long jetzt) {
        Notification.Builder b = bauer(c, s.liveSpielId);
        if (b == null) {
            return null;
        }
        String drittel = s.liveDrittel > 0
                ? c.getString(R.string.widget_drittel, s.liveDrittel)
                : c.getString(R.string.widget_drittel_unbekannt);
        String text = s.liveSpieltag > 0
                ? c.getString(R.string.live_text_live, drittel, s.liveSpieltag)
                : c.getString(R.string.live_text_live_ohne_spieltag, drittel);

        b.setContentTitle(
                        c.getString(
                                R.string.live_titel_live,
                                s.liveHeimTore + ":" + s.liveGastTore,
                                s.liveHeim,
                                s.liveGast))
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setWhen(s.liveBeginnMillis > 0 ? s.liveBeginnMillis : jetzt)
                .setShowWhen(true)
                .setUsesChronometer(s.liveBeginnMillis > 0)
                .setChronometerCountDown(false);

        return b.build();
    }

    /**
     * Inhalt der Vordergrundmeldung des Live-Dienstes.
     *
     * Immer vorhanden: ein Vordergrunddienst muss eine Meldung zeigen. Ist die
     * Partie ausgeblendet oder die Benachrichtigungs-Erlaubnis weg, steht dort
     * eine leise Zeile ohne Spielinhalt statt der Livemeldung.
     */
    static Notification dienstMeldung(Context c, Stand s) {
        long jetzt = System.currentTimeMillis();
        if (s != null && s.verbunden) {
            if (s.live && !s.liveSpielId.isEmpty() && s.liveSpielId.equals(stummSpiel(c))) {
                return neutral(c, s);
            }
            if (s.live) {
                Notification n = baueLive(c, s, jetzt);
                if (n != null) {
                    return n;
                }
            } else if (s.hatSpiel && s.beginnMillis > 0) {
                long rest = s.beginnMillis - jetzt;
                if (rest > -NACHLAUF_START && rest <= LivePlan.FENSTER_VOR) {
                    Notification n = baueVor(c, s, rest);
                    if (n != null) {
                        return n;
                    }
                }
            }
        }
        return neutral(c, s);
    }

    /** Leise Meldung ohne Spielinhalt — Pflicht eines Vordergrunddienstes. */
    private static Notification neutral(Context c, Stand s) {
        Notification.Builder b = bauerRoh(c, s == null ? "" : s.liveSpielId);
        b.setContentTitle(c.getString(R.string.live_dienst_titel))
                .setContentText(c.getString(R.string.live_dienst_text))
                .setWhen(System.currentTimeMillis())
                .setShowWhen(false)
                .setUsesChronometer(false);
        return b.build();
    }

    /* ------------------------------------------------------------ Bausteine */

    private static Notification.Builder bauer(Context c, String spielId) {
        if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) {
            return null;
        }
        return bauerRoh(c, spielId);
    }

    /** Wie `bauer`, aber ohne die Erlaubnis-Prüfung — für den Vordergrunddienst. */
    private static Notification.Builder bauerRoh(Context c, String spielId) {
        kanal(c);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            /* Leise kommt aus dem Kanal: IMPORTANCE_LOW, kein Ton, kein Vibrieren. */
            b = new Notification.Builder(c, KANAL);
        } else {
            b = new Notification.Builder(c);
            b.setPriority(Notification.PRIORITY_LOW);
        }
        b.setSmallIcon(R.drawable.ic_notification_icon)
                .setColor(0xFF0B6A8C)
                .setOnlyAlertOnce(true)
                .setOngoing(true)
                .setCategory(Notification.CATEGORY_EVENT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setContentIntent(oeffnen(c, spielId))
                .addAction(0, c.getString(R.string.live_ausblenden), stumm(c, spielId));
        return b;
    }

    private static void kanal(Context c) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (m == null) {
            return;
        }
        NotificationChannel k = new NotificationChannel(
                KANAL, c.getString(R.string.live_kanal), NotificationManager.IMPORTANCE_LOW);
        k.setDescription(c.getString(R.string.live_kanal_beschreibung));
        k.setSound(null, null);
        k.enableVibration(false);
        k.setShowBadge(false);
        m.createNotificationChannel(k);
    }

    private static PendingIntent oeffnen(Context c, String spielId) {
        Intent i = new Intent(c, LauncherActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        if (spielId != null && !spielId.isEmpty()) {
            i.setData(Uri.parse(WidgetDaten.BASIS + "/#/spiel/" + Uri.encode(spielId)));
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
                c, ANFRAGE_OEFFNEN, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent stumm(Context c, String spielId) {
        Intent i = new Intent(c, LiveWecker.class)
                .setAction(LivePlan.AKTION_STUMM)
                .putExtra("spiel", spielId == null ? "" : spielId);
        return PendingIntent.getBroadcast(
                c, ANFRAGE_STUMM, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void zeige(Context c, Notification n) {
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (m != null) {
            m.notify(KENNUNG, n);
        }
    }

    /** „Ausblenden" angetippt: diese Partie schweigt bis zum nächsten Spiel. */
    static void ausblenden(Context c, String spielId) {
        datei(c).edit().putString(STUMM, spielId == null ? "" : spielId).apply();
        weg(c);
    }

    static void weg(Context c) {
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (m != null) {
            m.cancel(KENNUNG);
        }
    }

    /** Dieselbe Partie schon ausgeblendet? Dann bleibt die Leiste leer. */
    static String stummSpiel(Context c) {
        return datei(c).getString(STUMM, "");
    }

    private static SharedPreferences datei(Context c) {
        return c.getSharedPreferences(ABLAGE, Context.MODE_PRIVATE);
    }
}
