package com.sarkei.eishockey.widget;

import android.content.Intent;
import android.widget.RemoteViewsService;

/**
 * Liefert dem Tabellen-Widget seine Zeilen.
 *
 * Ein Widget kann nur scrollen, wenn seine Liste eine echte Sammlung ist:
 * ListView plus `RemoteViewsService`, die die Zeilen baut. Vorher setzte
 * `LiveTabelleWidget` so viele Zeilen, wie in die gemeldete Widget-Höhe passten
 * — bei 230 dp waren das zehn von vierzehn Vereinen, der Rest war nicht
 * erreichbar. Tim: „ich will immer die volle tabelle oder das widget scrollbar
 * machen damit man alle irgendwie ansehen kann".
 *
 * Der Dienst läuft im App-Prozess und liest denselben Stand aus den
 * Einstellungen wie die übrigen Widgets (`WidgetDaten.statusJson`); er holt
 * nichts aus dem Netz.
 */
public class TabellenListeDienst extends RemoteViewsService {

    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new TabellenZeilenFabrik(getApplicationContext());
    }
}
