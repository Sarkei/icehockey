package com.sarkei.eishockey.widget;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * Vereinswappen für das Live-Widget.
 *
 * RemoteViews kann keine URL laden — das Bild muss als Bitmap mitgegeben
 * werden. Deshalb lädt der Hintergrundfaden die beiden Wappen der laufenden
 * Partie einmal herunter und legt sie im Cache der App ab; beim Zeichnen wird
 * nur noch von der Platte gelesen. Ohne Cache wäre jeder Widget-Takt ein
 * Netzabruf und das Bild beim ersten Zeichnen noch nicht da.
 *
 * Nur Rasterbilder: die NHL liefert ihre Wappen als SVG, das kann Android nicht
 * dekodieren — solche Adressen werden übersprungen, das Widget zeigt dann nur
 * die Namen.
 */
final class WidgetBilder {

    private static final String TAG = "EisWidget";
    /** Ein Wappen ändert sich nicht; eine Woche Vorhalt reicht und hält den Speicher klein. */
    private static final long HALTBAR_MS = 7L * 24 * 60 * 60 * 1000;
    private static final int TIMEOUT_MS = 8000;

    private WidgetBilder() {
    }

    /** Bitmap aus dem Cache, sonst null. */
    static Bitmap bild(Context c, String url) {
        if (url == null || url.isEmpty()) {
            return null;
        }
        File datei = datei(c, url);
        if (!datei.exists()) {
            return null;
        }
        return BitmapFactory.decodeFile(datei.getAbsolutePath());
    }

    /**
     * Wappen der laufenden Partie **und** der nächsten bereithalten
     * (Hintergrundfaden). Das Vorbericht-Widget zeigt beide Vereine mit
     * Wappen, nicht nur die Live-Ansicht.
     */
    static void vorladen(Context c, Stand s) {
        if (s == null) {
            return;
        }
        if (s.live) {
            lade(c, s.liveHeimLogo);
            lade(c, s.liveGastLogo);
        }
        if (s.hatSpiel) {
            lade(c, s.naechstesHeimLogo);
            lade(c, s.naechstesGastLogo);
        }
    }

    private static void lade(Context c, String url) {
        if (url == null || url.isEmpty() || url.toLowerCase().endsWith(".svg")) {
            return;
        }
        File ziel = datei(c, url);
        if (ziel.exists() && System.currentTimeMillis() - ziel.lastModified() < HALTBAR_MS) {
            return;
        }
        HttpURLConnection verbindung = null;
        try {
            verbindung = (HttpURLConnection) new URL(url).openConnection();
            verbindung.setRequestMethod("GET");
            verbindung.setConnectTimeout(TIMEOUT_MS);
            verbindung.setReadTimeout(TIMEOUT_MS);
            verbindung.setRequestProperty("User-Agent", "icehockey-widget/1.0");
            if (verbindung.getResponseCode() != HttpURLConnection.HTTP_OK) {
                return;
            }
            try (InputStream ein = verbindung.getInputStream();
                 FileOutputStream aus = new FileOutputStream(ziel)) {
                byte[] puffer = new byte[8192];
                int gelesen;
                while ((gelesen = ein.read(puffer)) > 0) {
                    aus.write(puffer, 0, gelesen);
                }
            }
            /* Unvollständige Datei wäre bei jedem Zeichnen ein leeres Bild. */
            if (BitmapFactory.decodeFile(ziel.getAbsolutePath()) == null) {
                ziel.delete();
            }
        } catch (Exception e) {
            Log.w(TAG, "Wappen nicht ladbar: " + url);
            ziel.delete();
        } finally {
            if (verbindung != null) {
                verbindung.disconnect();
            }
        }
    }

    private static File datei(Context c, String url) {
        return new File(c.getCacheDir(), "wappen_" + kurzerName(url) + ".img");
    }

    private static String kurzerName(String url) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            byte[] hash = md.digest(url.getBytes("UTF-8"));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 8; i++) {
                sb.append(String.format("%02x", hash[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(url.hashCode());
        }
    }
}
