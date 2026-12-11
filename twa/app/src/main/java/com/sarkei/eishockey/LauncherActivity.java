/*
 * Copyright 2020 Google Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.sarkei.eishockey;

import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import com.sarkei.eishockey.update.Aktualisierung;
import com.sarkei.eishockey.widget.LivePlan;
import com.sarkei.eishockey.widget.LiveWecker;
import com.sarkei.eishockey.update.UpdateHinweis;

public class LauncherActivity
        extends com.google.androidbrowserhelper.trusted.LauncherActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Setting an orientation crashes the app due to the transparent background on Android 8.0
        // Oreo and below. We only set the orientation on Oreo and above. This only affects the
        // splash screen and Chrome will still respect the orientation.
        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.O) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        } else {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }
    }

    @Override
    protected Uri getLaunchingUrl() {
        Uri uri = super.getLaunchingUrl();

        /*
         * Das Web-Bundle kennt seine eigene Fassung, die installierte APK
         * nicht. Deshalb kommt sie als Parameter mit — nur so kann das Profil
         * „App 2.4.0 · Web 2.4.0" schreiben und das Update anbieten.
         */
        String version = Aktualisierung.eigeneVersion(this);
        if (version == null || version.isEmpty()) {
            return uri;
        }
        return uri.buildUpon()
                .appendQueryParameter("apk", version)
                .appendQueryParameter("apkc", String.valueOf(Aktualisierung.eigenerCode(this)))
                .build();
    }

    @Override
    protected void onStart() {
        super.onStart();
        /* Einmal still nachsehen, ob auf GitHub eine neuere Fassung liegt. */
        UpdateHinweis.pruefeLeise(this);
        /*
         * Live-Meldung auffrischen: ein Weckruf holt den Stand, aktualisiert
         * Meldung und Widgets und plant die Kette neu. Damit stimmt sie auch
         * dann, wenn Android die Wecker nach einem Neustart vergessen hat.
         *
         * `plane` zuerst: hier ist der Start des Live-Dienstes immer erlaubt
         * (die App ist sichtbar), im Hintergrund verweigert Android ihn
         * manchmal. Läuft eine Partie, übernimmt der Dienst den 15-Sekunden-
         * Takt, sobald Tim die App einmal offen hatte.
         */
        LivePlan.plane(this);
        LiveWecker.stosseAn(this);
    }
}
