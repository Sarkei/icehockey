#!/usr/bin/env python3
"""
App-Icon für Icehockey erzeugen.

Motiv: ein Puck von schräg oben mit zwei Schlägerblättern — ohne Text, damit es
auch als 48-px-Favicon lesbar bleibt. Farben aus dem Design-System der anderen
Apps: dunkler Grund (#101312), Grün als Akzent (#3f9c6f auf dunkel), Puck in
Anthrazit mit heller Kante.

Erzeugt werden alle Größen, die Android, iOS und Browser erwarten, plus eine
maskable Variante mit Sicherheitsrand (Android schneidet sonst das Motiv an).
"""

from PIL import Image, ImageDraw
import os

ZIEL = os.path.join(os.path.dirname(__file__), "..", "public")
os.makedirs(ZIEL, exist_ok=True)

# Farben — bewusst wenige, damit das Icon auf dem Homescreen nicht bunt wirkt
GRUND = (16, 19, 18)          # #101312 wie theme_color
GRUEN = (63, 156, 111)        # Akzent
GRUEN_HELL = (92, 190, 140)
PUCK = (28, 33, 31)
PUCK_KANTE = (58, 66, 62)
WEISS = (240, 245, 242)


def icon(size: int, maskable: bool = False) -> Image.Image:
    """
    Icon in der gewünschten Größe zeichnen.

    `maskable` lässt rundum 20 % Rand frei — Android schneidet Icons sonst
    kreisförmig zu und das Motiv wäre angeschnitten.
    """
    # Vierfach zeichnen und am Ende verkleinern: glatte Kanten ohne Extra-Bibliothek
    s = size * 4
    img = Image.new("RGBA", (s, s), GRUND + (255,))
    d = ImageDraw.Draw(img)

    rand = s * 0.22 if maskable else s * 0.10
    feld = s - 2 * rand
    cx, cy = s / 2, s / 2

    # Hintergrund-Scheibe: leichter radialer Anklang über zwei Ringe
    d.ellipse([cx - feld * 0.52, cy - feld * 0.52, cx + feld * 0.52, cy + feld * 0.52],
              fill=(22, 27, 25))

    # Puck: Ellipse (Draufsicht) mit Rand — wirkt wie ein Puck von schräg oben
    puck_w = feld * 0.62
    puck_h = feld * 0.40
    links, oben = cx - puck_w / 2, cy - puck_h / 2 + feld * 0.10
    rechts, unten = cx + puck_w / 2, cy + puck_h / 2 + feld * 0.10

    # Schatten unter dem Puck
    d.ellipse([links, oben + feld * 0.045, rechts, unten + feld * 0.045], fill=(10, 12, 11))
    # Puck-Körper
    d.ellipse([links, oben, rechts, unten], fill=PUCK, outline=PUCK_KANTE, width=int(s * 0.012))
    # Puck-Oberseite etwas heller
    d.ellipse(
        [links + puck_w * 0.09, oben + puck_h * 0.10, rechts - puck_w * 0.09, unten - puck_h * 0.16],
        fill=(36, 42, 39),
    )

    # Zwei Schlägerblätter: schräge Balken, die auf den Puck zielen
    def schlaeger(winkel_grad: float, farbe):
        """Ein Schlägerblatt als Linie mit runder Kappe, um den Puck gedreht."""
        import math
        w = math.radians(winkel_grad)
        laenge = feld * 0.44
        start = feld * 0.30
        x1 = cx + math.cos(w) * start
        y1 = cy + math.sin(w) * start
        x2 = cx + math.cos(w) * (start + laenge)
        y2 = cy + math.sin(w) * (start + laenge)
        d.line([x1, y1, x2, y2], fill=farbe, width=int(s * 0.045))
        r = s * 0.0225
        d.ellipse([x2 - r, y2 - r, x2 + r, y2 + r], fill=farbe)

    schlaeger(-145, GRUEN)
    schlaeger(-35, GRUEN_HELL)

    # Puck-Mitte: kleine helle Markierung
    r = feld * 0.055
    d.ellipse([cx - r, cy + feld * 0.10 - r * 0.7, cx + r, cy + feld * 0.10 + r * 0.7], fill=WEISS)

    return img.resize((size, size), Image.LANCZOS)


def main():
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
        print(f"{name}: {os.path.getsize(pfad)} B")

    # favicon.ico mit mehreren Größen
    ico = os.path.join(ZIEL, "favicon.ico")
    icon(64).save(ico, sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
    print(f"favicon.ico: {os.path.getsize(ico)} B")


if __name__ == "__main__":
    main()
