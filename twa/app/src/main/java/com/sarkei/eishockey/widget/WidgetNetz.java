package com.sarkei.eishockey.widget;

import android.content.Context;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Der Datenweg der Widgets: Aufrufe gegen `/api/widget`.
 *
 * Kein OkHttp, keine zusätzliche Abhängigkeit — HttpURLConnection reicht für
 * kleine JSON-Aufrufe und hält die APK klein. Alle Aufrufe laufen im
 * Hintergrundfaden; das Ergebnis ist `null`, wenn das Netz oder der Server
 * nicht mitspielt (Widgets zeigen dann den letzten bekannten Stand).
 */
final class WidgetNetz {

    private static final String TAG = "EisWidget";
    private static final int TIMEOUT_MS = 8000;

    private WidgetNetz() {
    }

    static Stand holeStatus(Context c) {
        String json = ruf(c, "GET", "/api/widget/status", null);
        if (json == null) {
            return null;
        }
        WidgetDaten.setzeStatusJson(c, json);
        WidgetDaten.setzeStand(c, System.currentTimeMillis());
        return Stand.ausJson(json);
    }

    /** Kopplungscode gegen ein Geräte-Token tauschen. */
    static String paare(Context c, String code, String geraet) {
        String body = "{\"code\":\"" + code + "\",\"geraet\":\"" + geraet.replace("\"", "") + "\"}";
        String json = ruf(c, "POST", "/api/widget/paar", body);
        if (json == null) {
            return null;
        }
        try {
            return new JSONObject(json).optString("token", "");
        } catch (Exception e) {
            return null;
        }
    }

    private static String ruf(Context c, String methode, String pfad, String body) {
        HttpURLConnection verbindung = null;
        try {
            verbindung = (HttpURLConnection) new URL(WidgetDaten.BASIS + pfad).openConnection();
            verbindung.setRequestMethod(methode);
            verbindung.setConnectTimeout(TIMEOUT_MS);
            verbindung.setReadTimeout(TIMEOUT_MS);
            verbindung.setRequestProperty("Accept", "application/json");
            String token = WidgetDaten.token(c);
            if (!token.isEmpty()) {
                verbindung.setRequestProperty("Authorization", "Bearer " + token);
            }
            if (body != null) {
                verbindung.setDoOutput(true);
                verbindung.setRequestProperty("Content-Type", "application/json");
                OutputStream aus = verbindung.getOutputStream();
                aus.write(body.getBytes(StandardCharsets.UTF_8));
                aus.close();
            }
            int code = verbindung.getResponseCode();
            /* 401 heißt: Token gilt nicht mehr. Widget zeigt „neu koppeln". */
            if (code == 401) {
                WidgetDaten.setzeToken(c, "");
                return null;
            }
            if (code != 200) {
                Log.w(TAG, pfad + ": HTTP " + code);
                return null;
            }
            return lies(verbindung.getInputStream());
        } catch (Exception e) {
            Log.w(TAG, pfad + " fehlgeschlagen", e);
            return null;
        } finally {
            if (verbindung != null) {
                verbindung.disconnect();
            }
        }
    }

    private static String lies(InputStream ein) throws Exception {
        StringBuilder sb = new StringBuilder();
        BufferedReader leser = new BufferedReader(new InputStreamReader(ein, StandardCharsets.UTF_8));
        String zeile;
        while ((zeile = leser.readLine()) != null) {
            sb.append(zeile);
        }
        leser.close();
        return sb.toString();
    }
}
