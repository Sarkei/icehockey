package com.sarkei.eishockey.widget;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.List;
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
    String liveSpielId = "";
    String liveHeim = "";
    String liveGast = "";
    int liveHeimTore;
    int liveGastTore;
    int liveDrittel;
    /* Anpfiff der laufenden Partie — Grundlage für die hochzählende Spielzeit. */
    long liveBeginnMillis;
    int liveSpieltag;
    boolean liveZuhause;

    /* Live-Details von der Spielseite: volle Namen, Wappen, Drittel, Uhr, Schüsse. */
    String liveHeimName = "";
    String liveGastName = "";
    String liveHeimLogo = "";
    String liveGastLogo = "";
    /** Verstrichene Sekunden im laufenden Drittel, -1 wenn die Quelle nichts liefert. */
    int liveUhrSekunden = -1;
    /** Länge des laufenden Drittels in Sekunden (0 = unbekannt). */
    int liveDauerSekunden;
    /** Wann der Server den Wert gelesen hat — Grundlage für die mitlaufende Uhr. */
    long liveAbgerufenMillis;
    boolean hatSchuesse;
    int liveSchuesseHeim;
    int liveSchuesseGast;
    /** Team in Überzahl: "heim", "gast" oder leer. */
    String liveUeberzahl = "";
    /** Restsekunden der Überzahl, -1 wenn unbekannt. */
    int liveUeberzahlSekunden = -1;

    /* Nächste Partie */
    boolean hatSpiel;
    String gegner = "";
    String gegnerKurz = "";
    boolean zuhause;
    String datum = "";
    String zeit = "";
    long beginnMillis;
    int spieltag;
    /* Beide Seiten der nächsten Partie für die Paarung im Widget. */
    String naechstesHeimName = "";
    String naechstesGastName = "";
    String naechstesHeimLogo = "";
    String naechstesGastLogo = "";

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

    /* Liga-Tabelle für das große Widget */
    String liga = "";
    boolean ligaLive;
    /* Live-Spalten der Tabelle: ab einer Stunde vor dem ersten Anpfiff des
       Tages bis zum letzten Abpfiff. Danach ist sie die normale Tabelle. */
    boolean ligaFenster;
    long ligaAnpfiffMillis;
    long standMillis;
    final List<Zeile> zeilen = new ArrayList<>();

    /** Eine Zeile der Liga-Tabelle, schon in Anzeigeform. */
    static final class Zeile {
        int rang;
        String team = "";
        String kurz = "";
        int spiele;
        int punkte;
        boolean live;
        /**
         * Partie heute, Anpfiff höchstens eine Stunde hin — der Verein trägt
         * eine Marke mit der Anpfiffzeit, aber noch keinen Stand.
         */
        boolean bald;
        /** Anpfiff der heutigen Partie („19:30"), leer außer bei `bald`. */
        String anpfiff = "";
        String stand = "";
        /** Punkte, die die laufende Partie gerade bringt (+3 bei Führung, sonst 0). */
        int zuwachs;
        /**
         * Partie am heutigen Spieltag — auch dann wahr, wenn der Anpfiff noch
         * länger als eine Stunde hin ist. Die Zuwachs-Spalte bleibt für alle
         * anderen Vereine leer, ohne dass die Spalten danach verrutschen.
         */
        boolean spieltHeute;
        /** „fuehrt", „zurueck", „gleich" — Farbe der Live-Marke. */
        String lage = "";
        /**
         * Saisonzone des Rangs („heimrecht", „playoffs", „pre", „playdown") —
         * kommt aus derselben Regel wie die Markierung in der App-Tabelle.
         * Leer bei DEL und NHL, dort gibt es diese Zonen nicht.
         */
        String zone = "";
        /**
         * Tore-Differenz („±") — steht am Spieltag bei jedem Verein, auch bei
         * spielfreien. Dieselbe Zahl wie „Differenz" in den Details der App.
         */
        int diff;
        /**
         * Plätze gegenüber dem Stand vor dem Spieltag: positiv heißt
         * aufgestiegen, negativ abgestiegen, 0 unverändert. Daraus macht das
         * Widget den Pfeil.
         */
        int plaetze;
        /** Ergebnis der heutigen Partie („3:2"), leer ohne Partie. */
        String ergebnis = "";
        /** S / N / U der heutigen Partie — leer, solange sie läuft. */
        String zeichen = "";
        /** Die heutige Partie ist beendet. */
        boolean beendet;
        boolean eigen;
    }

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

            s.liga = o.optString("liga", "");
            s.standMillis = o.optLong("stand", 0L);
            s.ligaLive = o.optBoolean("ligaLive", false);
            s.ligaFenster = o.optBoolean("ligaFenster", s.ligaLive);
            s.ligaAnpfiffMillis = zeitAus(o.optString("ligaAnpfiff", ""));

            JSONArray zeilen = o.optJSONArray("tabelleZeilen");
            for (int i = 0; zeilen != null && i < zeilen.length(); i++) {
                JSONObject z = zeilen.optJSONObject(i);
                if (z == null) {
                    continue;
                }
                Zeile eine = new Zeile();
                eine.rang = z.optInt("rang", 0);
                eine.team = z.optString("team", "");
                eine.kurz = z.optString("kurz", "");
                eine.spiele = z.optInt("spiele", 0);
                eine.punkte = z.optInt("punkte", 0);
                eine.live = z.optBoolean("live", false);
                eine.bald = z.optBoolean("bald", false);
                eine.anpfiff = z.optString("anpfiff", "");
                eine.stand = z.optString("stand", "");
                eine.zuwachs = z.optInt("zuwachs", 0);
                eine.spieltHeute = z.optBoolean("spieltHeute", eine.live || eine.bald);
                eine.lage = z.optString("lage", "");
                eine.zone = zoneName(z);
                eine.diff = z.optInt("diff", 0);
                eine.plaetze = z.optInt("plaetze", 0);
                eine.ergebnis = z.optString("ergebnis", "");
                eine.zeichen = z.optString("zeichen", "");
                eine.beendet = z.optBoolean("beendet", false);
                eine.eigen = z.optBoolean("eigen", false);
                s.zeilen.add(eine);
            }

            JSONObject v = o.optJSONObject("verein");
            if (v != null) {
                s.verein = v.optString("name", "");
                s.vereinKurz = v.optString("kurz", "");
            }

            JSONObject l = o.optJSONObject("live");
            if (l != null) {
                s.live = true;
                s.liveSpielId = l.optString("spielId", "");
                s.liveHeim = l.optString("heim", "");
                s.liveGast = l.optString("gast", "");
                s.liveHeimTore = l.optInt("heimTore", 0);
                s.liveGastTore = l.optInt("gastTore", 0);
                s.liveDrittel = l.optInt("drittel", 0);
                s.liveBeginnMillis = zeitAus(l.optString("beginn", ""));
                s.liveSpieltag = l.optInt("spieltag", 0);
                s.liveZuhause = l.optBoolean("zuhause", false);
                s.liveHeimName = l.optString("heimName", "");
                s.liveGastName = l.optString("gastName", "");
                s.liveHeimLogo = l.optString("heimLogo", "");
                s.liveGastLogo = l.optString("gastLogo", "");
                s.liveUhrSekunden = l.isNull("uhrSekunden") ? -1 : l.optInt("uhrSekunden", -1);
                s.liveDauerSekunden = l.optInt("dauerSekunden", 0);
                s.liveAbgerufenMillis = zeitAus(l.optString("abgerufen", ""));
                s.hatSchuesse = !l.isNull("schuesseHeim") && !l.isNull("schuesseGast");
                s.liveSchuesseHeim = l.optInt("schuesseHeim", 0);
                s.liveSchuesseGast = l.optInt("schuesseGast", 0);
                s.liveUeberzahl = l.optString("ueberzahl", "");
                s.liveUeberzahlSekunden = l.isNull("ueberzahlSekunden") ? -1 : l.optInt("ueberzahlSekunden", -1);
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
                s.beginnMillis = zeitAus(n.optString("beginn", ""));
                s.naechstesHeimName = n.optString("heimName", "");
                s.naechstesGastName = n.optString("gastName", "");
                s.naechstesHeimLogo = n.optString("heimLogo", "");
                s.naechstesGastLogo = n.optString("gastLogo", "");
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

    /**
     * Zonenname aus der Antwort — nur die vier bekannten Werte zählen. Ein
     * fehlendes Feld (DEL, NHL) oder ein JSON-null landet als leerer Text, dann
     * bleibt der Rang ohne Abzeichen.
     */
    static String zoneName(JSONObject z) {
        String zone = z.optString("zone", "");
        if ("heimrecht".equals(zone) || "playoffs".equals(zone) || "pre".equals(zone)
                || "playdown".equals(zone)) {
            return zone;
        }
        return "";
    }

    /*
     * ISO-Zeitstempel der Serverantwort → Millisekunden; 0, wenn nichts Brauchbares kam.
     * Beide Schreibweisen, weil `toISOString()` immer Millisekunden liefert, ein
     * von Hand gebauter Wert aber nicht — ein zweites Muster kostet nichts.
     */
    static long zeitAus(String iso) {
        if (iso == null || iso.isEmpty()) {
            return 0L;
        }
        String[] muster = {"yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", "yyyy-MM-dd'T'HH:mm:ss'Z'"};
        for (String m : muster) {
            try {
                SimpleDateFormat f = new SimpleDateFormat(m, Locale.US);
                f.setTimeZone(TimeZone.getTimeZone("UTC"));
                return f.parse(iso).getTime();
            } catch (Exception e) {
                /* nächstes Muster */
            }
        }
        return 0L;
    }
}
