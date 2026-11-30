# Images bitmap du site, en formats modernes (Pillow) :
#  - capture d'accueil : design/captures/tableau-clair.png (2880 x 1800, test e2e
#    « image d'accueil claire ») -> web/public/captures/tableau-clair-{640,1120,1680}.avif/.webp
#    et un PNG de repli en 1120 ;
#  - vignettes du pied de page : web/public/kayzen/*.webp -> même nom en .avif.
# Usage : python scripts/images.py (compris dans npm run images).
from pathlib import Path

from PIL import Image

LARGEURS = (640, 1120, 1680)
SOURCE = Path("design/captures/tableau-clair.png")
SORTIE = Path("web/public/captures")


def capture() -> None:
    if not SOURCE.exists():
        print(f"{SOURCE} absent : lancez d'abord les tests e2e (captures).")
        return
    image = Image.open(SOURCE).convert("RGB")
    for largeur in LARGEURS:
        hauteur = round(image.height * largeur / image.width)
        reduite = image.resize((largeur, hauteur), Image.LANCZOS)
        reduite.save(SORTIE / f"tableau-clair-{largeur}.avif", quality=62, speed=4)
        reduite.save(SORTIE / f"tableau-clair-{largeur}.webp", quality=82, method=6)
        if largeur == 1120:
            reduite.save(SORTIE / "tableau-clair.png", optimize=True)
        print(f"captures/tableau-clair-{largeur} : {reduite.size}")


def vignettes() -> None:
    for webp in sorted(Path("web/public/kayzen").glob("*.webp")):
        if webp.stem == "logo":
            continue
        Image.open(webp).convert("RGB").save(webp.with_suffix(".avif"), quality=60, speed=4)
        print(f"kayzen/{webp.stem}.avif")


capture()
vignettes()
