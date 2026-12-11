package com.sarkei.eishockey.widget;

import android.content.Context;

/**
 * Ein Takt der Live-Kette: Stand holen, Wappen bereithalten, Widgets zeichnen.
 *
 * Wecker, Vordergrunddienst und der Verteiler teilen sich diesen Weg. Zwei
 * Rechenwege gab es schon einmal — damals zeigten Widget und App verschiedene
 * Zahlen.
 *
 * Die Benachrichtigung bleibt Sache des Aufrufers: der Wecker lässt sie von
 * `LiveMeldung` pflegen, der Dienst setzt seine eigene Vordergrundmeldung.
 */
final class LiveTakt {

    private LiveTakt() {
    }

    /** Holt den Stand und zeichnet alle Widgets neu. Ergebnis ist der gezeichnete Stand. */
    static Stand einmal(Context context) {
        Context c = context.getApplicationContext();
        if (!WidgetDaten.verbunden(c)) {
            Stand leer = Stand.leer();
            WidgetAktualisierer.zeichne(c, leer);
            return leer;
        }
        Stand frisch = WidgetNetz.holeStatus(c);
        Stand stand = frisch != null ? frisch : Stand.ausJson(WidgetDaten.statusJson(c));
        /*
         * Wappen vor dem Zeichnen bereithalten: RemoteViews kann keine URL
         * laden, das Bild muss im Cache liegen. Ohne das erschiene die
         * Live-Ansicht beim ersten Takt ohne Wappen.
         */
        if (frisch != null) {
            WidgetBilder.vorladen(c, frisch);
        }
        WidgetAktualisierer.zeichne(c, stand);
        return stand;
    }
}
