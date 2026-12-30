"""Erzeugt alle Icon-Quellen für Kveldo aus der Logo-Geometrie („K mit Punkt“).

Aufruf (im Ordner android-app):  python3 scripts/make-icon-sources.py
Schreibt:
  assets/icon-only.png        1024 px, klassisches Icon (Indigo-Fläche mit Logo)
  assets/icon-foreground.png  1024 px, adaptives Icon – Vordergrund (transparent)
  assets/icon-background.png  1024 px, adaptives Icon – Hintergrund (Indigo)
  assets/splash.png           2732 px, Startbild
  ../icon-192.png, ../icon-512.png   Web-App-Icons (randlos, „maskable“-tauglich)
Die Android-Größen erzeugt danach: npx capacitor-assets generate --android

Geometrie im 108er-Raster eines adaptiven Icons (liegt in der sicheren Zone):
  Stamm  Rechteck x=34 y=30 b=10 h=48, Radius 5   (weiß)
  Bein   Linie (46|57) → (69|76), Strich 10, runde Enden   (weiß)
  Punkt  Kreis (64|36), r=9   (#FFB86B)
  Fläche #5145E5
"""
from PIL import Image, ImageDraw
import os

INDIGO = (0x51, 0x45, 0xE5, 255)
WHITE = (255, 255, 255, 255)
DOT = (0xFF, 0xB8, 0x6B, 255)
SS = 4  # Supersampling für glatte Kanten
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'assets')
WEB = os.path.join(HERE, '..', '..')


def logo(size, view, bg):
    """view = (x0, y0, breite) – welcher Ausschnitt des 108er-Rasters auf das Bild abgebildet wird."""
    x0, y0, w = view
    S = size * SS
    k = S / w
    img = Image.new('RGBA', (S, S), bg)
    d = ImageDraw.Draw(img)
    P = lambda x, y: ((x - x0) * k, (y - y0) * k)
    # Stamm
    (ax, ay), (bx, by) = P(34, 30), P(44, 78)
    d.rounded_rectangle([ax, ay, bx, by], radius=5 * k, fill=WHITE)
    # Bein mit runden Enden
    (sx, sy), (ex, ey) = P(46, 57), P(69, 76)
    d.line([sx, sy, ex, ey], fill=WHITE, width=int(round(10 * k)))
    for cx, cy in ((sx, sy), (ex, ey)):
        d.ellipse([cx - 5 * k, cy - 5 * k, cx + 5 * k, cy + 5 * k], fill=WHITE)
    # Punkt
    cx, cy = P(64, 36)
    d.ellipse([cx - 9 * k, cy - 9 * k, cx + 9 * k, cy + 9 * k], fill=DOT)
    return img.resize((size, size), Image.LANCZOS)


os.makedirs(ASSETS, exist_ok=True)
logo(1024, (14, 14, 80), INDIGO).save(os.path.join(ASSETS, 'icon-only.png'))
# capacitor-assets/setup-android rücken den Vordergrund um 16,7 % ein → Bild = sichtbare Fläche (18…90)
logo(1024, (18, 18, 72), (0, 0, 0, 0)).save(os.path.join(ASSETS, 'icon-foreground.png'))
Image.new('RGBA', (1024, 1024), INDIGO).save(os.path.join(ASSETS, 'icon-background.png'))
logo(2732, (-71.5, -69, 246), INDIGO).save(os.path.join(ASSETS, 'splash.png'))
for px in (192, 512):
    logo(px, (0, 0, 108), INDIGO).convert('RGB').save(os.path.join(WEB, f'icon-{px}.png'))
print('Icon-Quellen geschrieben nach', os.path.abspath(ASSETS), 'und Web-Icons nach', os.path.abspath(WEB))
