#!/usr/bin/env python3
"""Baut alle Symbole der Eishockey-App aus einer Geometrie.

Eine Quelle, alle Ausgaben: Web (Favicon, PWA), Desktop (EXE-Symbol) und
Android (Launcher, Adaptive Icon, Splash, Benachrichtigung). Aufruf:

    python3 scripts/icons-bauen.py

Anlass: im `twa`-Projekt lag noch der komplette Symbolsatz des Fitness-
Trackers (Hantel, Glut-Verlauf, Fitness-Splash). Deshalb zeigte die
installierte App das Fitness-Symbol. Marke heißt überall Marke: wer sie
ändert, ändert diese Datei und lässt das Skript laufen — sonst bleibt
irgendwo ein altes Symbol liegen.

Motiv: Eishockeyschläger mit Puck, dieselbe Form wie `PuckMark` in der App.
Grund: Eisblau-Verlauf der „Eiszeit"-Gestaltung, Motiv in Tinte.
"""
from __future__ import annotations

import hashlib
import json
import math
import pathlib
import re

from PIL import Image, ImageDraw, ImageFilter

WURZEL = pathlib.Path(__file__).resolve().parent.parent
PUBLIC = WURZEL / "public"
DESKTOP = WURZEL / "desktop"
RES = WURZEL / "twa" / "app" / "src" / "main" / "res"

# --- Marke „Eiszeit" --------------------------------------------------------
# Dieselben Werte wie src/styles/tokens.css: Eisblau als Akzent, Tinte als
# Schrift auf Akzentflächen. Das Symbol ist die einzige Stelle, an der der
# Verlauf als Bild entsteht — deshalb stehen die Farben hier und nicht in CSS.
LICHT = (0xBE, 0xEC, 0xFD)   # helles Eis oben links
EIS = (0x3F, 0xB2, 0xDF)     # Hauptton, zwischen --accent und --accent-hover
TIEFE = (0x0C, 0x4A, 0x6E)   # tiefer Schatten unten rechts
TINTE = (0x04, 0x12, 0x1A)   # --on-accent

SS = 4  # Supersampling: 4x zeichnen, einmal sauber runterskalieren.

DICHTEN = {
    "mdpi": 1.0,
    "hdpi": 1.5,
    "xhdpi": 2.0,
    "xxhdpi": 3.0,
    "xxxhdpi": 4.0,
}

# --- Geometrie im 512er Raum (y wächst nach unten) --------------------------
GRIFF = (402.0, 98.0)    # Griffende oben rechts
FERSE = (282.0, 272.0)   # Knick zwischen Schaft und Blatt
TOE = (176.0, 318.0)     # Blattende unten links
DICKE = 58.0             # Schaft und Blatt gleich dick: kein Knubbel am Knick

PUCK_CX, PUCK_CY = 248.0, 380.0
PUCK_RX, PUCK_RY, PUCK_H = 88.0, 28.0, 27.0

SCHATTEN_VERSATZ = (5.0, 12.0)
SCHATTEN_BLUR = 9.0
SCHATTEN_DECKUNG = 0.30

RADIUS = 116.0  # Ecken der Web-/Splash-Fassung, wie die anderen Apps


def mische(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def flaeche(groesse: int) -> Image.Image:
    """Diagonaler Eis-Verlauf mit Licht oben links und Tiefe unten rechts.

    Auf 256 px gerechnet und danach hochskaliert: ein Verlauf braucht die
    Auflösung nicht, und die Schleife wäre bei 2048 px je Kante zu langsam.
    """
    n = 256
    klein = Image.new("RGB", (n, n))
    px = klein.load()
    for y in range(n):
        for x in range(n):
            t = (x * 0.8 + y) / (n * 1.8)
            farbe = mische(LICHT, EIS, t**0.7)
            schatten = max(0.0, (t - 0.5) / 0.5)
            farbe = mische(farbe, TIEFE, schatten**1.3 * 0.9)
            d = math.hypot(x / n - 0.18, y / n - 0.10) / 0.8
            farbe = mische(farbe, (240, 252, 255), max(0.0, 1 - d) ** 2.4 * 0.4)
            px[x, y] = farbe
    return klein.resize((groesse, groesse), Image.LANCZOS)


def _stadium(d: ImageDraw.ImageDraw, p1, p2, dicke: float, farbe) -> None:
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


def _puck(d: ImageDraw.ImageDraw, cx, cy, rx, ry, h, farbe) -> None:
    """Puck als flacher Zylinder: Wand, Boden, Deckel."""
    d.rectangle([cx - rx, cy, cx + rx, cy + h], fill=farbe)
    d.ellipse([cx - rx, cy + h - ry, cx + rx, cy + h + ry], fill=farbe)
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=farbe)


def _motiv_fest(farbe) -> Image.Image:
    """Schläger und Puck ohne Schatten, im 512er Raum."""
    s = 512 * SS
    T = lambda p: (p[0] * SS, p[1] * SS)
    bild = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(bild)
    _puck(d, PUCK_CX * SS, PUCK_CY * SS, PUCK_RX * SS, PUCK_RY * SS, PUCK_H * SS, farbe)
    _stadium(d, T(GRIFF), T(FERSE), DICKE * SS, farbe)
    _stadium(d, T(FERSE), T(TOE), DICKE * SS, farbe)
    return bild


def _mit_schatten(fest: Image.Image) -> Image.Image:
    s = fest.width
    ebene = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    sch = fest.copy()
    sch.putalpha(fest.split()[3].point(lambda v: int(v * SCHATTEN_DECKUNG)))
    sch = sch.filter(ImageFilter.GaussianBlur(SCHATTEN_BLUR * SS))
    ebene.alpha_composite(sch, (int(SCHATTEN_VERSATZ[0] * SS), int(SCHATTEN_VERSATZ[1] * SS)))
    ebene.alpha_composite(fest)
    return ebene


def _einpassen(kante: int, anteil: float, farbe, schatten: bool = True) -> Image.Image:
    """Motiv zentriert auf `kante` px, mit `anteil` Füllung der festen Form.

    Maßgeblich ist die Form ohne Schatten: sonst schiebt der weiche Schatten
    das Motiv nach oben links aus der Mitte.
    """
    fest = _motiv_fest(farbe)
    voll = _mit_schatten(fest) if schatten else fest
    box = fest.getbbox()
    skala = anteil * kante / max(box[2] - box[0], box[3] - box[1])
    breite = max(1, round(voll.width * skala))
    klein = voll.resize((breite, breite), Image.LANCZOS)
    raus = Image.new("RGBA", (kante, kante), (0, 0, 0, 0))
    links = (kante - (box[2] - box[0]) * skala) / 2 - box[0] * skala
    oben = (kante - (box[3] - box[1]) * skala) / 2 - box[1] * skala
    raus.alpha_composite(klein, (round(links), round(oben)))
    return raus


def icon(anteil: float = 0.70, rand: bool = True, schatten: bool = True,
         farbe=TINTE) -> Image.Image:
    """Vollständiges Symbol: Eisfläche plus Motiv, in 512 px."""
    s = 512 * SS
    bild = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    maske = Image.new("L", (s, s), 0)
    md = ImageDraw.Draw(maske)
    if rand:
        md.rounded_rectangle([0, 0, s - 1, s - 1], radius=RADIUS * SS, fill=255)
    else:
        md.rectangle([0, 0, s, s], fill=255)
    bild.paste(flaeche(s).convert("RGBA"), (0, 0), maske)
    if rand:
        # Lichtkante: haucht dem Symbol Tiefe ein, ohne bunt zu werden.
        ImageDraw.Draw(bild).rounded_rectangle(
            [5 * SS, 5 * SS, s - 5 * SS, s - 5 * SS],
            radius=(RADIUS - 4) * SS,
            outline=(255, 255, 255, 52),
            width=2 * SS,
        )
    bild.alpha_composite(_einpassen(s, anteil, farbe, schatten))
    return bild


def speichern(bild: Image.Image, ziel: pathlib.Path, groesse: int) -> None:
    ziel.parent.mkdir(parents=True, exist_ok=True)
    bild.resize((groesse, groesse), Image.LANCZOS).save(ziel, "PNG", optimize=True)
    print(f"{ziel.relative_to(WURZEL)}  {groesse}x{groesse}")


def svg(symbol: float = 1.0) -> str:
    """Dieselbe Geometrie als SVG — für icon.svg und favicon.svg."""
    def farbe(c) -> str:
        return "#%02x%02x%02x" % tuple(c)

    f = lambda v: f"{v:.2f}"
    teile = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">',
        "  <defs>",
        '    <linearGradient id="eis" x1="0" y1="0" x2="0.85" y2="1">',
        f'      <stop offset="0" stop-color="{farbe(LICHT)}"/>',
        f'      <stop offset="0.5" stop-color="{farbe(EIS)}"/>',
        f'      <stop offset="1" stop-color="{farbe(TIEFE)}"/>',
        "    </linearGradient>",
        "  </defs>",
        f'  <rect width="512" height="512" rx="{RADIUS:.0f}" fill="url(#eis)"/>',
        f'  <rect x="5" y="5" width="502" height="502" rx="{RADIUS - 4:.0f}" fill="none" '
        'stroke="#ffffff" stroke-opacity="0.20" stroke-width="2"/>',
    ]
    versatz = 512 * (1 - symbol) / 2
    teile.append(
        f'  <g transform="translate({versatz:.2f} {versatz:.2f}) scale({symbol:.4f})" '
        f'fill="{farbe(TINTE)}" stroke="{farbe(TINTE)}" stroke-linecap="round">'
    )
    teile.append(
        f'    <path d="M{f(GRIFF[0])} {f(GRIFF[1])} L{f(FERSE[0])} {f(FERSE[1])} '
        f'L{f(TOE[0])} {f(TOE[1])}" fill="none" stroke-width="{DICKE:.0f}"/>'
    )
    teile.append(
        f'    <ellipse cx="{PUCK_CX:.0f}" cy="{PUCK_CY:.0f}" rx="{PUCK_RX:.0f}" ry="{PUCK_RY:.0f}" '
        'stroke="none"/>'
    )
    teile.append(
        f'    <path d="M{PUCK_CX - PUCK_RX:.0f} {PUCK_CY:.0f} v{PUCK_H:.0f} '
        f'a{PUCK_RX:.0f} {PUCK_RY:.0f} 0 0 0 {2 * PUCK_RX:.0f} 0 v-{PUCK_H:.0f} z" stroke="none"/>'
    )
    teile.append("  </g>")
    teile.append("</svg>")
    return "\n".join(teile) + "\n"


def _hash(pfad: pathlib.Path) -> str:
    return hashlib.sha256(pfad.read_bytes()).hexdigest()[:8]


def _alte_hashes_raeumen(behalten: set[str]) -> None:
    """Frühere gehashte Fassungen löschen — sonst bleibt das alte Symbol liegen."""
    muster = (
        "icon-192.*.png", "icon-512.*.png", "apple-touch-icon.*.png",
        "favicon-16.*.png", "favicon-32.*.png", "favicon.*.ico",
        "icon-512-maskable.*.png", "icon-maskable-192.*.png", "icon-maskable-512.*.png",
    )
    for m in muster:
        for p in PUBLIC.glob(m):
            if p.name not in behalten:
                p.unlink()
                print(f"entfernt: public/{p.name}")


def main() -> None:
    voll = icon(anteil=0.70)

    web = {
        "icon-192.png": (voll, 192),
        "icon-512.png": (voll, 512),
        "icon-maskable-192.png": (icon(anteil=0.58, rand=False), 192),
        "icon-maskable-512.png": (icon(anteil=0.58, rand=False), 512),
        "apple-touch-icon.png": (icon(anteil=0.62, rand=False), 180),
        "favicon-32.png": (icon(anteil=0.80), 32),
        "favicon-16.png": (icon(anteil=0.84), 16),
    }
    for name, (bild, groesse) in web.items():
        speichern(bild, PUBLIC / name, groesse)

    # favicon.ico als echtes ICO mit mehreren Größen
    icon(anteil=0.74).resize((64, 64), Image.LANCZOS).save(
        PUBLIC / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)]
    )

    badge = _einpassen(512 * SS, 0.86, (255, 255, 255), schatten=False)
    for name, groesse in (("badge-96.png", 96), ("badge-24.png", 24)):
        speichern(badge, PUBLIC / name, groesse)

    speichern(voll, DESKTOP / "icon.png", 512)

    (PUBLIC / "icon.svg").write_text(svg(), encoding="utf-8")
    (PUBLIC / "favicon.svg").write_text(svg(symbol=0.88), encoding="utf-8")

    # Gehashte Namen: Chrome hält Manifest-Icons und Favicons sehr lange. Unter
    # demselben Dateinamen sieht der Install-Dialog nach einem Wechsel weiter das
    # alte Bild. Eine neue URL ist sicher neu.
    gehasht = {}
    for name in list(web) + ["favicon.ico"]:
        quelle = PUBLIC / name
        stamm, endung = name.rsplit(".", 1)
        ziel = f"{stamm}.{_hash(quelle)}.{endung}"
        (PUBLIC / ziel).write_bytes(quelle.read_bytes())
        gehasht[name] = ziel
    _alte_hashes_raeumen(set(gehasht.values()))

    manifest = {
        "name": "Eishockey",
        "short_name": "Eishockey",
        "description": "DEL2, DEL und NHL: Tabelle, Spiele, Live-Ergebnisse und News zum Lieblingsverein.",
        "start_url": "/",
        "scope": "/",
        "display": "standalone",
        "orientation": "portrait",
        "background_color": "#080b10",
        "theme_color": "#080b10",
        "lang": "de",
        "categories": ["sports", "news"],
        "icons": [
            {"src": f"/{gehasht['icon-192.png']}", "sizes": "192x192", "type": "image/png", "purpose": "any"},
            {"src": f"/{gehasht['icon-512.png']}", "sizes": "512x512", "type": "image/png", "purpose": "any"},
            {"src": f"/{gehasht['icon-maskable-192.png']}", "sizes": "192x192", "type": "image/png", "purpose": "maskable"},
            {"src": f"/{gehasht['icon-maskable-512.png']}", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
    }
    (PUBLIC / "manifest.webmanifest").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    # index.html auf die gehashten Favicons umstellen
    html_pfad = WURZEL / "index.html"
    html = html_pfad.read_text(encoding="utf-8")
    html = re.sub(
        r'<link rel="apple-touch-icon"[^>]*>',
        f'<link rel="apple-touch-icon" sizes="180x180" href="/{gehasht["apple-touch-icon.png"]}" />',
        html,
    )
    html = re.sub(
        r'<link rel="icon" type="image/png" sizes="32x32"[^>]*>',
        f'<link rel="icon" type="image/png" sizes="32x32" href="/{gehasht["favicon-32.png"]}" />',
        html,
    )
    html = re.sub(
        r'<link rel="icon" type="image/png" sizes="16x16"[^>]*>',
        f'<link rel="icon" type="image/png" sizes="16x16" href="/{gehasht["favicon-16.png"]}" />',
        html,
    )
    html = re.sub(
        r'<link rel="shortcut icon"[^>]*>',
        f'<link rel="shortcut icon" href="/{gehasht["favicon.ico"]}" />',
        html,
    )
    html_pfad.write_text(html, encoding="utf-8")

    # --- Android ------------------------------------------------------------
    # 48 dp Launcher, 108 dp Adaptive Icon (72 dp sichtbar), 24 dp
    # Benachrichtigung, 300 dp Splash.
    rund = icon(anteil=0.70)
    randlos = icon(anteil=0.60, rand=False)
    vordergrund = _einpassen(512 * SS, 0.54, TINTE, schatten=False)
    einfarbig = _einpassen(512 * SS, 0.54, (255, 255, 255), schatten=False)
    benachrichtigung = _einpassen(512 * SS, 0.88, (255, 255, 255), schatten=False)
    splash = icon(anteil=0.74)
    grund = flaeche(512 * SS).convert("RGBA")  # randlos: der Launcher beschneidet

    for dichte, faktor in DICHTEN.items():
        speichern(rund, RES / f"mipmap-{dichte}" / "ic_launcher.png", round(48 * faktor))
        speichern(randlos, RES / f"mipmap-{dichte}" / "ic_maskable.png", round(82 * faktor))
        speichern(vordergrund, RES / f"mipmap-{dichte}" / "ic_foreground.png", round(108 * faktor))
        speichern(einfarbig, RES / f"mipmap-{dichte}" / "ic_monochrome.png", round(108 * faktor))
        speichern(grund, RES / f"mipmap-{dichte}" / "ic_background.png", round(108 * faktor))
        speichern(benachrichtigung, RES / f"drawable-{dichte}" / "ic_notification_icon.png",
                  round(24 * faktor))
        speichern(splash, RES / f"drawable-{dichte}" / "splash.png", round(300 * faktor))

    # Bubblewrap-Rest: die Manifest-Kopie im APK sprach noch von „Fitness".
    (RES / "raw" / "web_app_manifest.json").write_text(
        json.dumps({k: v for k, v in manifest.items() if k != "icons"}, ensure_ascii=False),
        encoding="utf-8",
    )

    print("Symbole gebaut")


if __name__ == "__main__":
    main()
