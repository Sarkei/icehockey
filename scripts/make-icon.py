#!/usr/bin/env python3
"""
App-Icon und Push-Badge für Icehockey erzeugen.

Motiv nach Tims Vorlage: ein Eishockeyschläger, dessen Schaft von oben rechts nach
unten links läuft und am Knick in ein breites, flaches Blatt übergeht; davor ein
Puck in 3D-Perspektive.

Weiß auf grünem Grund — Grün ist die Hauptfarbe wie bei den anderen Apps, darin
sitzt das Motiv.

Zeichentechnik: Schaft und Blatt sind „Stadion"-Formen (Balken mit halbkreisförmigen
Enden). Dadurch schließen alle Enden sauber rund ab, ohne angeklebte Kreise —
frühere Fassungen mit einzelnen Kappen hatten sichtbare Knubbel an Blatt- und
Griffende. Der Puck wird massiv gezeichnet; ein weißer Trennstrich wirkte wie ein
Renderingfehler und ließ den Puck zweiteilig aussehen.

Erzeugt alle Größen für Android, iOS und Browser, eine maskable Variante mit
Sicherheitsrand und die beiden Push-Badges.
"""

from PIL import Image, ImageDraw
import hashlib
import math
import os

ZIEL = os.path.join(os.path.dirname(__file__), "..", "public")
os.makedirs(ZIEL, exist_ok=True)

GRUEN = (47, 125, 90)          # --accent #2f7d5a
GRUEN_RING = (39, 106, 75)
WEISS = (247, 250, 248)
# Puck weiß mit dunklem Rand: ein schwarzer Puck verschwand bei 32 px auf dem
# grünen Grund fast. Weiß mit Rand ist auch klein noch klar als Scheibe lesbar.
PUCK = (247, 250, 248)
PUCK_KANTE = (22, 31, 26)
SCHATTEN = (33, 92, 66)

# --- Geometrie im lokalen 0..100-Raster (y wächst nach unten) ---------------
GRIFF = (78.0, 8.0)            # Griffende oben rechts
FERSE = (48.0, 57.0)           # Knick zwischen Schaft und Blatt
TOE = (10.0, 65.0)             # Blattende links

SCHAFT_BREITE = 7.0            # volle Schaftbreite
BLATT_DICKE = 10.5             # volle Blattdicke — Blatt ist kräftiger als der Schaft

# Puck: liegt vor dem Blatt
PUCK_MITTE = (34.0, 45.0)
PUCK_RX = 13.0
PUCK_RY = 4.7
PUCK_HOEHE = 5.4


def _stadium(d, p1, p2, dicke, farbe):
    """Balken mit halbkreisförmigen Enden — saubere, runde Abschlüsse."""
    dx, dy = p2[0] - p1[0], p2[1] - p1[1]
    laenge = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / laenge * dicke / 2, dx / laenge * dicke / 2

    d.polygon(
        [
            (p1[0] + nx, p1[1] + ny),
            (p2[0] + nx, p2[1] + ny),
            (p2[0] - nx, p2[1] - ny),
            (p1[0] - nx, p1[1] - ny),
        ],
        fill=farbe,
    )
    r = dicke / 2
    for p in (p1, p2):
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=farbe)


def _zeichne_motiv(skala, off_x, off_y, stick_farbe, puck_farbe, mit_schatten, dr, puck_kante=None):
    """Schläger und Puck in das übergebene Zeichenobjekt malen."""
    def T(p):
        return (p[0] * skala + off_x, p[1] * skala + off_y)

    griff = T(GRIFF)
    ferse = T(FERSE)
    toe = T(TOE)
    schaft_d = SCHAFT_BREITE * skala
    blatt_d = BLATT_DICKE * skala

    pc = T(PUCK_MITTE)
    rx, ry = PUCK_RX * skala, PUCK_RY * skala
    hoehe = PUCK_HOEHE * skala

    def puck_zeichnen(farbe, dx=0.0, dy=0.0, kante=None):
        """Puck als flacher Zylinder: Wand, Boden, Deckel — optional mit Rand."""
        cx, cy = pc[0] + dx, pc[1] + dy
        # Wand
        dr.rectangle([cx - rx, cy, cx + rx, cy + hoehe], fill=farbe)
        # Boden
        dr.ellipse([cx - rx, cy + hoehe - ry, cx + rx, cy + hoehe + ry], fill=farbe)
        # Deckel
        dr.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=farbe)
        if kante:
            """Dunkle Kante als Umriss, damit der Puck auf Grün Kontur hat."""
            w = max(1, int(skala * 0.8))
            dr.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=kante, width=w)
            dr.ellipse([cx - rx, cy + hoehe - ry, cx + rx, cy + hoehe + ry], outline=kante, width=w)
            dr.line([cx - rx, cy, cx - rx, cy + hoehe], fill=kante, width=w)
            dr.line([cx + rx, cy, cx + rx, cy + hoehe], fill=kante, width=w)

    if mit_schatten:
        sch = skala * 1.2
        _stadium(dr, (griff[0] + sch, griff[1] + sch * 1.4),
                 (ferse[0] + sch, ferse[1] + sch * 1.4), schaft_d, SCHATTEN)
        _stadium(dr, (ferse[0] + sch, ferse[1] + sch * 1.4),
                 (toe[0] + sch, toe[1] + sch * 1.4), blatt_d, SCHATTEN)
        puck_zeichnen(SCHATTEN, sch, sch * 1.4)

    puck_zeichnen(puck_farbe, kante=puck_kante)

    # Schläger: Schaft und Blatt überlappen an der Ferse, gleiche Farbe → eine Form
    _stadium(dr, griff, ferse, schaft_d, stick_farbe)
    _stadium(dr, ferse, toe, blatt_d, stick_farbe)

    return pc, rx, ry, hoehe


def _feld(s, anteil=0.78):
    """
    Skalierung und Versatz so wählen, dass das Motiv mittig sitzt.

    `anteil` ist der Anteil der Kantenlänge, den das Motiv einnehmen soll. Vorher
    waren es 62 % — im Install-Dialog wirkte das Icon dadurch leer und billig,
    weil das Motiv in der Fläche verloren ging.
    """
    punkte = [
        GRIFF, FERSE, TOE,
        (PUCK_MITTE[0] - PUCK_RX, PUCK_MITTE[1] - PUCK_RY),
        (PUCK_MITTE[0] + PUCK_RX, PUCK_MITTE[1] + PUCK_RY + PUCK_HOEHE),
    ]
    rand_puffer = BLATT_DICKE / 2
    xs = [p[0] for p in punkte]
    ys = [p[1] for p in punkte]
    min_x, max_x = min(xs) - rand_puffer, max(xs) + rand_puffer
    min_y, max_y = min(ys) - rand_puffer, max(ys) + rand_puffer
    bw, bh = max_x - min_x, max_y - min_y

    feld = s * anteil
    skala = feld / max(bw, bh)
    off_x = (s - bw * skala) / 2 - min_x * skala
    off_y = (s - bh * skala) / 2 - min_y * skala
    return skala, off_x, off_y


def icon(size: int, maskable: bool = False) -> Image.Image:
    """Icon mit grünem Grund und weißem Motiv."""
    s = size * 4
    img = Image.new("RGBA", (s, s), GRUEN + (255,))
    d = ImageDraw.Draw(img)

    # Maskable: Android schneidet bis zu 33 % weg. Das Motiv darf deshalb nur
    # 70 % einnehmen, sonst wird der Schläger angeschnitten.
    anteil = 0.66 if maskable else 0.80

    # Kein Zier-Ring mehr: bei 48 px und 32 px verschwand er zu einem grauen
    # Matsch und ließ das Icon unruhig wirken. Die Fläche trägt jetzt allein
    # das Motiv — das bleibt auch als Favicon klar.

    skala, off_x, off_y = _feld(s, anteil)
    _zeichne_motiv(skala, off_x, off_y, WEISS, PUCK, True, d, puck_kante=PUCK_KANTE)
    return img.resize((size, size), Image.LANCZOS)


def badge(size: int) -> Image.Image:
    """
    Push-Badge: reine Silhouette, weiß auf transparentem Grund.

    Android färbt das Badge selbst ein — es dürfen nur Formen mit Alpha drin sein.
    """
    s = size * 8
    ebene = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(ebene)
    skala, off_x, off_y = _feld(s, 0.86)
    _zeichne_motiv(skala, off_x, off_y, (255, 255, 255, 255), (255, 255, 255, 255), False, d)
    return ebene.resize((size, size), Image.LANCZOS)


def _hash(pfad: str) -> str:
    """Kurzer Inhalts-Hash für den Dateinamen (8 Zeichen genügen)."""
    with open(pfad, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()[:8]


def main():
    import json
    import re

    groessen = {
        "icon-192.png": (192, False),
        "icon-512.png": (512, False),
        "icon-maskable-192.png": (192, True),
        "icon-maskable-512.png": (512, True),
        "apple-touch-icon.png": (180, True),
        "favicon-32.png": (32, False),
        "favicon-16.png": (16, False),
    }
    for name, (groesse, mask) in groessen.items():
        bild = icon(groesse, mask)
        pfad = os.path.join(ZIEL, name)
        bild.save(pfad, "PNG", optimize=True)

    ico = os.path.join(ZIEL, "favicon.ico")
    icon(64).save(ico, sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

    for name, groesse in (("badge-96.png", 96), ("badge-24.png", 24)):
        badge(groesse).save(os.path.join(ZIEL, name), "PNG", optimize=True)

    # Dateien zusätzlich unter gehashtem Namen ablegen.
    # Chrome hält Manifest-Icons und Favicons sehr lange (4 h HTTP-Cache, teils
    # dauerhaft pro Domain). Unter dem gleichen Dateinamen sah der Install-Dialog
    # nach dem Icon-Wechsel weiter das alte Bild — auch nach dem Löschen aller
    # Cookies. Ein neuer Dateiname ist eine neue URL und wird sicher geladen.
    def mit_hash(name: str) -> str:
        quell = os.path.join(ZIEL, name)
        stamm, endung = os.path.splitext(name)
        ziel_name = f"{stamm}.{_hash(quell)}{endung}"
        with open(quell, "rb") as f:
            daten = f.read()
        with open(os.path.join(ZIEL, ziel_name), "wb") as f:
            f.write(daten)
        return ziel_name

    icon_dateien = {n: mit_hash(n) for n in groessen}
    ico_name = mit_hash("favicon.ico")

    manifest = {
        "name": "Icehockey",
        "short_name": "Icehockey",
        "description": "DEL2, DEL und NHL: Tabelle, Spiele, Live-Ergebnisse und News zum Lieblingsverein.",
        "start_url": "/",
        "scope": "/",
        "display": "standalone",
        "orientation": "portrait",
        "background_color": "#101312",
        "theme_color": "#101312",
        "lang": "de",
        "categories": ["sports", "news"],
        "icons": [
            {"src": f"/{icon_dateien['icon-192.png']}", "sizes": "192x192", "type": "image/png", "purpose": "any"},
            {"src": f"/{icon_dateien['icon-512.png']}", "sizes": "512x512", "type": "image/png", "purpose": "any"},
            {"src": f"/{icon_dateien['icon-maskable-192.png']}", "sizes": "192x192", "type": "image/png", "purpose": "maskable"},
            {"src": f"/{icon_dateien['icon-maskable-512.png']}", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
    }
    with open(os.path.join(ZIEL, "manifest.webmanifest"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")

    # index.html auf die gehashten Favicons umstellen
    html_pfad = os.path.join(os.path.dirname(__file__), "..", "index.html")
    with open(html_pfad, encoding="utf-8") as f:
        html = f.read()

    html = re.sub(
        r'<link rel="apple-touch-icon"[^>]*>',
        f'<link rel="apple-touch-icon" sizes="180x180" href="/{icon_dateien["apple-touch-icon.png"]}" />',
        html,
    )
    html = re.sub(
        r'<link rel="icon" type="image/png" sizes="32x32"[^>]*>',
        f'<link rel="icon" type="image/png" sizes="32x32" href="/{icon_dateien["favicon-32.png"]}" />',
        html,
    )
    html = re.sub(
        r'<link rel="icon" type="image/png" sizes="16x16"[^>]*>',
        f'<link rel="icon" type="image/png" sizes="16x16" href="/{icon_dateien["favicon-16.png"]}" />',
        html,
    )
    html = re.sub(
        r'<link rel="shortcut icon"[^>]*>',
        f'<link rel="shortcut icon" href="/{ico_name}" />',
        html,
    )
    with open(html_pfad, "w", encoding="utf-8") as f:
        f.write(html)

    for datei in list(icon_dateien.values()) + [ico_name]:
        print(f"{datei}: {os.path.getsize(os.path.join(ZIEL, datei))} B")


if __name__ == "__main__":
    main()
