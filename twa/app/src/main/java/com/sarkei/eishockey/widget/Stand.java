package com.sarkei.eishockey.widget;

import java.text.SimpleDateFormat;
import java.util.Locale;
import java.util.TimeZone;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Was die Widgets anzeigen dürfen — eine Antwort von `/api/widget/status`.
 *
 * Bewusst flach: RemoteViews kann nur Zahlen und Texte setzen, also wird hier
 * schon alles in Anzeigeform gebracht.
 */
final class Stand {

    boolean verbunden;

    String verein = "";
    String vereinKurz = "";

    /* Laufende Partie */
    boolean live;
    String liveHeim = "";
    String liveGast = "";
    int liveHeimTore;
    int liveGastTore;
    int liveDrittel;

    /* Nächste Partie */
    boolean hatSpiel;
    String gegner = "";
    String gegnerKurz = "";
    boolean zuhause;
    String datum = "";
    String zeit = "";
    long beginnMillis;
    int spieltag;

    /* Letzte Partie */
    String letztesText = "";

    /* Tabelle */
    boolean hatTabelle;
    int platz;
    int teams;
    int punkte;
    int spitze;
    int siege;
    int niederlagen;
    int gesamt;
    String form = "";

    static Stand leer() {
        return new Stand();
    }

    static Stand ausJson(String json) {
        Stand s = new Stand();
        if (json == null || json.trim().isEmpty()) {
            return s;
        }
        try {
            JSONObject o = new JSONObject(json);

            JSONObject v = o.optJSONObject("verein");
            if (v != null) {
                s.verein = v.optString("name", "");
                s.vereinKurz = v.optString("kurz", "");
            }

            JSONObject l = o.optJSONObject("live");
            if (l != null) {
                s.live = true;
                s.liveHeim = l.optString("heim", "");
                s.liveGast = l.optString("gast", "");
                s.liveHeimTore = l.optInt("heimTore", 0);
                s.liveGastTore = l.optInt("gastTore", 0);
                s.liveDrittel = l.optInt("drittel", 0);
            }

            JSONObject n = o.optJSONObject("naechstes");
            if (n != null) {
                s.hatSpiel = true;
                s.gegner = n.optString("gegner", "");
                s.gegnerKurz = n.optString("gegnerKurz", "");
                s.zuhause = n.optBoolean("zuhause", false);
                s.datum = n.optString("datum", "");
                s.zeit = n.optString("zeit", "");
                s.spieltag = n.optInt("spieltag", 0);
                String beginn = n.optString("beginn", "");
                if (!beginn.isEmpty()) {
                    try {
                        SimpleDateFormat f = new SimpleDateFormat(
                                "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
                        f.setTimeZone(TimeZone.getTimeZone("UTC"));
                        s.beginnMillis = f.parse(beginn).getTime();
                    } catch (Exception e) {
                        s.beginnMillis = 0L;
                    }
                }
            }

            JSONObject lz = o.optJSONObject("letztes");
            if (lz != null) {
                s.letztesText = lz.optString("text", "");
            }

            JSONObject t = o.optJSONObject("tabelle");
            if (t != null) {
                s.hatTabelle = true;
                s.platz = t.optInt("platz", 0);
                s.teams = t.optInt("teams", 0);
                s.punkte = t.optInt("punkte", 0);
                s.spitze = t.optInt("spitze", 0);
                JSONObject b = t.optJSONObject("bilanz");
                if (b != null) {
                    s.siege = b.optInt("siege", 0);
                    s.niederlagen = b.optInt("niederlagen", 0);
                    s.gesamt = b.optInt("gesamt", 0);
                }
                JSONArray f = t.optJSONArray("form");
                StringBuilder sb = new StringBuilder();
                for (int i = 0; f != null && i < f.length(); i++) {
                    sb.append(f.optString(i, ""));
                }
                s.form = sb.toString();
            }

            s.verbunden = true;
        } catch (JSONException e) {
            return Stand.leer();
        }
        return s;
    }
}
