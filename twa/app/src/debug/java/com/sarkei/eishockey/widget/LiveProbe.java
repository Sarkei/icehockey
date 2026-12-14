package com.sarkei.eishockey.widget;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.RemoteViews;

/**
 * Nur im Debug-Bau: zeigt die Live-Meldung und das Spiel-Widget mit einem
 * erfundenen Spielstand.
 *
 * Grund: Ein echter Live-Stand lässt sich nicht auf Zuruf herstellen — ohne
 * diese Probe könnte man die Meldung erst am Spieltag sehen. Start über
 * `adb shell am start -n com.sarkei.eishockey/.widget.LiveProbe -e art live`.
 *
 * Arten: `live` (Widget + Meldung während der Partie), `vor` (Countdown),
 * `tabelle` (Live-Tabelle mit Marken und Zuwachs-Spalte), `tabelle-ruhig`
 * (normale Tabelle ohne Live-Spalten), `leer`, `spiel-live` (Live-Ansicht mit
 * Torschüssen), `spiel-live-ohne` (dasselbe ohne Schüsse, falls eine Quelle
 * sie nicht liefert).
 */
public class LiveProbe extends Activity {

    /** Saisonzone wie sie der Server liefert — 14 Zeilen, also 4/2/4/4. */
    static String zone(int i) {
        if (i < 4) {
            return "heimrecht";
        }
        if (i < 6) {
            return "playoffs";
        }
        if (i < 10) {
            return "pre";
        }
        return "playdown";
    }

    static String iso(long millis) {
        java.text.SimpleDateFormat f =
                new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US);
        f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        return f.format(new java.util.Date(millis));
    }

    /**
     * Erfundene Liga für das große Tabellen-Widget: zwei laufende Partien,
     * damit die Marken in allen drei Lagen (führt, Gleichstand, hinten) und die
     * Zuwachs-Spalte sichtbar werden. Die Namen sind echt, die Zahlen nicht —
     * das steht auch im Bild.
     */
    static String tabelleStand(boolean live) {
        String[] teams = {
            "Krefeld Pinguine", "Dresdner Eislöwen", "Starbulls Rosenheim", "Kassel Huskies",
            "Eisbären Regensburg", "Lausitzer Füchse", "Ravensburg Towerstars", "EC Bad Nauheim",
            "Blue Devils Weiden", "EV Landshut", "Bietigheim Steelers", "Eispiraten Crimmitschau",
            "Heilbronner Falken", "Selber Wölfe",
        };
        int[] punkte = {53, 49, 46, 44, 42, 40, 38, 36, 33, 31, 29, 26, 24, 21};
        int[] spiele = {26, 26, 26, 26, 26, 25, 26, 26, 25, 26, 26, 25, 26, 26};

        StringBuilder zeilen = new StringBuilder();
        for (int i = 0; i < teams.length; i++) {
            /*
             * Spieltag mit gemischten Zuständen: zwei Partien laufen (i = 2
             * führt, i = 3 Gleichstand), zwei beginnen in einer Stunde
             * (i = 4, i = 8), der Rest ist spielfrei. So lässt sich prüfen,
             * dass nur die spielenden Vereine eine Marke tragen.
             */
            boolean spielt = live && (i == 2 || i == 3);
            boolean bald = live && (i == 4 || i == 8);
            /*
             * i = 11 spielt heute erst später: keine Marke, aber ein Zuwachs
             * von „0" — so bleibt die Spalte gefüllt, ohne dass Spiele und
             * Punkte verrutschen. Der Rest ist spielfrei und bleibt leer.
             */
            boolean spieltHeute = live && (spielt || bald || i == 11);
            int zuwachs = spielt && i == 2 ? 3 : 0;
            /* Spieltag wie in der App: Ergebnis, Sieg/Niederlage, Platzänderung, „±". */
            boolean beendet = live && i == 11;
            int diff = punkte[i] - 40;
            if (i > 0) {
                zeilen.append(',');
            }
            zeilen.append('{')
                    .append("\"rang\":").append(i + 1).append(',')
                    .append("\"team\":\"").append(teams[i]).append("\",")
                    .append("\"kurz\":\"\",")
                    .append("\"spiele\":").append(spiele[i]).append(',')
                    .append("\"punkte\":").append(punkte[i] + zuwachs).append(',')
                    .append("\"zuwachs\":").append(zuwachs).append(',')
                    .append("\"spieltHeute\":").append(spieltHeute).append(',')
                    .append("\"lage\":")
                    .append(spielt ? (i == 2 ? "\"fuehrt\"" : "\"gleich\"") : "null")
                    .append(',')
                    .append("\"live\":").append(spielt).append(',')
                    .append("\"bald\":").append(bald).append(',')
                    .append("\"anpfiff\":").append(bald ? "\"19:30\"" : "null").append(',')
                    .append("\"stand\":")
                    .append(spielt ? (i == 2 ? "\"2:1\"" : "\"1:1\"") : "null")
                    .append(',')
                    .append("\"diff\":").append(diff).append(',')
                    .append("\"plaetze\":").append(live ? (i == 2 ? 2 : i == 5 ? -1 : 0) : 0).append(',')
                    .append("\"ergebnis\":\"").append(spielt ? (i == 2 ? "2:1" : "1:1") : beendet ? "1:4" : "").append("\",")
                    .append("\"zeichen\":\"").append(beendet ? "N" : "").append("\",")
                    .append("\"beendet\":").append(beendet).append(',')
                    .append("\"zone\":\"").append(zone(i)).append("\",")
                    .append("\"eigen\":").append(i == 2)
                    .append('}');
        }

        long jetzt = System.currentTimeMillis();
        return "{"
                + "\"verbunden\":true,"
                + "\"verein\":{\"name\":\"Starbulls Rosenheim\",\"kurz\":\"SBR\"},"
                + "\"liga\":\"del2\","
                + "\"ligaLive\":" + live + ","
                + "\"ligaFenster\":" + live + ","
                + "\"ligaAnpfiff\":\"" + iso(jetzt + 26 * 60 * 60_000L) + "\","
                + "\"stand\":" + jetzt + ","
                + "\"tabelleZeilen\":[" + zeilen + "]"
                + "}";
    }

    /**
     * Live-Ansicht des Spiel-Widgets mit erfundenen, aber plausiblen Werten.
     *
     * Die Wappen sind echt (Holema-Adressen) — nur so lässt sich prüfen, ob
     * Bitmap, Namen und Stand nebeneinander passen. `ohne` blendet die
     * Torschüsse aus, wie es bei del-2.org während der Partie der Fall ist.
     */
    static String liveStand(boolean mitSchuessen) {
        long jetzt = System.currentTimeMillis();
        return "{"
                + "\"verbunden\":true,"
                + "\"verein\":{\"name\":\"Starbulls Rosenheim\",\"kurz\":\"SBR\"},"
                + "\"liga\":\"del2\","
                + "\"live\":{"
                + "\"spielId\":\"8626\","
                + "\"heim\":\"EPC\",\"gast\":\"SBR\","
                + "\"heimName\":\"Eispiraten Crimmitschau\",\"gastName\":\"Starbulls Rosenheim\","
                + "\"heimLogo\":\"https://assets.holema.de/core/image/G42DOMC7GEYDAX27MQ4GEMLGMY\","
                + "\"gastLogo\":\"https://assets.holema.de/core/image/G42TKMC7GEYDAX27MQZDEYTBHA\","
                + "\"heimTore\":1,\"gastTore\":2,"
                + "\"drittel\":2,"
                + "\"uhrSekunden\":754,"
                + "\"dauerSekunden\":1200,"
                + "\"abgerufen\":\"" + iso(jetzt) + "\","
                + (mitSchuessen
                    ? "\"schuesseHeim\":18,\"schuesseGast\":14,"
                    : "\"schuesseHeim\":null,\"schuesseGast\":null,")
                + "\"beginn\":\"" + iso(jetzt - 38 * 60_000L) + "\","
                + "\"spieltag\":37,\"zuhause\":false},"
                + "\"tabelle\":{\"platz\":3,\"teams\":14,\"punkte\":40,\"spitze\":53,"
                + "\"bilanz\":{\"siege\":14,\"niederlagen\":10,\"gesamt\":24},"
                + "\"form\":[\"S\",\"S\",\"N\",\"S\",\"N\"]}"
                + "}";
    }

    static String stand(String art) {
        long jetzt = System.currentTimeMillis();
        String beginn = iso(art.equals("vor") ? jetzt + 43 * 60_000L : jetzt - 38 * 60_000L);

        return "{"
                + "\"verbunden\":true,"
                + "\"verein\":{\"name\":\"Starbulls Rosenheim\",\"kurz\":\"SBR\"},"
                + "\"liga\":\"del2\","
                + (art.equals("vor")
                    ? "\"live\":null,"
                    : "\"live\":{\"spielId\":\"4711\",\"heim\":\"SBR\",\"gast\":\"DEG\","
                        + "\"heimTore\":2,\"gastTore\":1,\"drittel\":2,\"beginn\":\"" + beginn + "\","
                        + "\"spieltag\":22,\"zuhause\":true},"
                  )
                + "\"naechstes\":{\"spielId\":\"4711\",\"gegner\":\"Dresdner Eislöwen\","
                + "\"gegnerKurz\":\"DRE\",\"zuhause\":true,\"datum\":\"2026-12-12\",\"zeit\":\"19:30\","
                + "\"heimName\":\"Starbulls Rosenheim\",\"gastName\":\"Dresdner Eislöwen\","
                + "\"heimLogo\":\"https://assets.holema.de/core/image/G42TKMC7GEYDAX27MQZDEYTBHA\","
                + "\"gastLogo\":\"https://assets.holema.de/core/image/GE4DQXZRGAYF6XZTGBTDMYJX\","
                + "\"spieltag\":22,\"beginn\":\"" + beginn + "\"},"
                + "\"letztes\":{\"datum\":\"2026-12-05\",\"text\":\"7:2 bei Dresdner Eislöwen\",\"sieg\":true},"
                + "\"tabelle\":{\"platz\":3,\"teams\":14,\"punkte\":40,\"spitze\":53,"
                + "\"bilanz\":{\"siege\":14,\"niederlagen\":10,\"gesamt\":24},\"form\":[\"S\",\"S\",\"N\",\"S\",\"N\"]}"
                + "}";
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        String art = getIntent() == null ? "live" : getIntent().getStringExtra("art");
        if (art == null) {
            art = "live";
        }

        LinearLayout wurzel = new LinearLayout(this);
        wurzel.setOrientation(LinearLayout.VERTICAL);
        wurzel.setBackgroundColor(0xFF101418);
        int rand = (int) (12 * getResources().getDisplayMetrics().density);
        wurzel.setPadding(rand, rand * 4, rand, rand);

        /* Die Vorschau aus der Widget-Auswahl: prüft, dass sie sich aufblasen lässt. */
        if ("vorschau".equals(art)) {
            setContentView(com.sarkei.eishockey.R.layout.widget_live_tabelle_vorschau);
            return;
        }

        if ("tabelle".equals(art) || "tabelle-ruhig".equals(art) || "leer".equals(art)) {
            Stand tab = "leer".equals(art)
                    ? Stand.leer()
                    : Stand.ausJson(tabelleStand(!"tabelle-ruhig".equals(art)));
            /*
             * Höhe als Extra: das Widget scrollt zwar, aber die Probe soll
             * zeigen, wie viel bei einer bestimmten Größe gleichzeitig sichtbar
             * ist. Ohne Angabe 520 dp, per `--ei hoehe 230` die knappe Größe,
             * bei der früher nur zehn Vereine zu sehen waren.
             */
            int hoehe = getIntent() == null ? 0 : getIntent().getIntExtra("hoehe", 0);
            if (hoehe <= 0) {
                hoehe = 520;
            }
            final Stand daten = tab;
            RemoteViews gross = LiveTabelleWidget.baue(this, tab, 1);
            android.view.View v = gross.apply(this, null);
            /*
             * `apply` füllt keine Sammlung: Die Zeilen eines echten Widgets
             * liefert `TabellenZeilenFabrik` über den Dienst, hier setzt sie
             * derselbe Baustein direkt in die ListView — so zeigt die Probe
             * dasselbe Bild und lässt sich sogar scrollen.
             */
            ListView liste = v.findViewById(android.R.id.list);
            if (liste != null) {
                liste.setAdapter(new BaseAdapter() {
                    @Override
                    public int getCount() {
                        return daten.zeilen.size();
                    }

                    @Override
                    public Object getItem(int position) {
                        return daten.zeilen.get(position);
                    }

                    @Override
                    public long getItemId(int position) {
                        return position;
                    }

                    @Override
                    public View getView(int position, View wiederverwendet, ViewGroup eltern) {
                        return LiveTabelleWidget.zeile(
                                        LiveProbe.this, daten.zeilen.get(position), daten.ligaFenster)
                                .apply(LiveProbe.this, null);
                    }
                });
            }
            float dichte = getResources().getDisplayMetrics().density;
            /* 380 dp: so breit ist eine 4er-Zelle auf Tims Pixel 10 Pro. */
            wurzel.addView(v, new LinearLayout.LayoutParams(
                    (int) (380 * dichte), (int) (hoehe * dichte)));
            setContentView(wurzel);
            return;
        }

        if (art.startsWith("spiel-live")) {
            final Stand live = Stand.ausJson(liveStand(!art.endsWith("ohne")));
            setContentView(wurzel);
            /* Wappen erst holen, dann zeichnen: RemoteViews kann keine URL laden. */
            new Thread(new Runnable() {
                @Override
                public void run() {
                    WidgetBilder.vorladen(LiveProbe.this, live);
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            wurzel.removeAllViews();
                            wurzel.addView(SpielWidget.baue(LiveProbe.this, live).apply(LiveProbe.this, null));
                        }
                    });
                }
            }, "probe-wappen").start();
            return;
        }

        final Stand s = Stand.ausJson(stand(art));

        LiveMeldung.zeigeOderWeg(this, s);
        setContentView(wurzel);

        /*
         * Größe wie auf dem Homescreen: 380 dp breit, 61 dp hoch — das ist die
         * 4x1-Zelle auf Tims Pixel 10 Pro. Mit einem festen Rahmen sieht man
         * sofort, ob eine Zeile zu viel drin ist und abgeschnitten wird.
         */
        new Thread(new Runnable() {
            @Override
            public void run() {
                WidgetBilder.vorladen(LiveProbe.this, s);
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        float dichte = getResources().getDisplayMetrics().density;
                        wurzel.removeAllViews();
                        wurzel.addView(
                                SpielWidget.baue(LiveProbe.this, s).apply(LiveProbe.this, null),
                                new LinearLayout.LayoutParams(
                                        (int) (380 * dichte), (int) (61 * dichte)));
                    }
                });
            }
        }, "probe-wappen").start();
    }
}
