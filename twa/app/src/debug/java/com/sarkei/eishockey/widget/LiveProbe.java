package com.sarkei.eishockey.widget;

import android.app.Activity;
import android.os.Bundle;
import android.widget.LinearLayout;
import android.widget.RemoteViews;

/**
 * Nur im Debug-Bau: zeigt die Live-Meldung und das Spiel-Widget mit einem
 * erfundenen Spielstand.
 *
 * Grund: Ein echter Live-Stand lässt sich nicht auf Zuruf herstellen — ohne
 * diese Probe könnte man die Meldung erst am Spieltag sehen. Start über
 * `adb shell am start -n com.sarkei.eishockey/.widget.LiveProbe -e art live`.
 */
public class LiveProbe extends Activity {

    static String iso(long millis) {
        java.text.SimpleDateFormat f =
                new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US);
        f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
        return f.format(new java.util.Date(millis));
    }

    /**
     * Erfundene Liga für das große Tabellen-Widget: zwei laufende Partien,
     * damit die rote Marke und die live gerechneten Punkte sichtbar werden.
     * Die Namen sind echt, die Zahlen nicht — das steht auch im Bild.
     */
    static String tabelleStand() {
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
            boolean live = i == 2 || i == 1;
            if (i > 0) {
                zeilen.append(',');
            }
            zeilen.append('{')
                    .append("\"rang\":").append(i + 1).append(',')
                    .append("\"team\":\"").append(teams[i]).append("\",")
                    .append("\"kurz\":\"\",")
                    .append("\"spiele\":").append(spiele[i]).append(',')
                    .append("\"punkte\":").append(punkte[i] + (i == 2 ? 3 : 0)).append(',')
                    .append("\"live\":").append(live).append(',')
                    .append("\"stand\":").append(live ? "\"2:1\"" : "null").append(',')
                    .append("\"eigen\":").append(i == 2)
                    .append('}');
        }

        long jetzt = System.currentTimeMillis();
        return "{"
                + "\"verbunden\":true,"
                + "\"verein\":{\"name\":\"Starbulls Rosenheim\",\"kurz\":\"SBR\"},"
                + "\"liga\":\"del2\","
                + "\"ligaLive\":true,"
                + "\"ligaAnpfiff\":\"" + iso(jetzt + 26 * 60 * 60_000L) + "\","
                + "\"stand\":" + jetzt + ","
                + "\"tabelleZeilen\":[" + zeilen + "]"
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

        if ("tabelle".equals(art) || "leer".equals(art)) {
            Stand tab = "leer".equals(art) ? Stand.leer() : Stand.ausJson(tabelleStand());
            RemoteViews gross = LiveTabelleWidget.baue(this, tab);
            android.view.View v = gross.apply(this, null);
            float dichte = getResources().getDisplayMetrics().density;
            wurzel.addView(v, new LinearLayout.LayoutParams(
                    (int) (340 * dichte), (int) (520 * dichte)));
            setContentView(wurzel);
            return;
        }

        Stand s = Stand.ausJson(stand(art));

        LiveMeldung.zeigeOderWeg(this, s);

        RemoteViews widgets = SpielWidget.baue(this, s);
        wurzel.addView(widgets.apply(this, null));
        setContentView(wurzel);
    }
}
