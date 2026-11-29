"""Prépare les déclinaisons du logo Sillage à partir de design/logo/sillage-logo-source.jpg.

Fond clair retiré par « couleur vers transparence », puis : symbole seul, logo
complet, variantes pour fond sombre, favicons (ICO, PNG 16 à 512, Apple,
maskable). Usage : python scripts/logo.py  (Pillow et numpy requis).
"""
import numpy as np
from PIL import Image
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SOURCE = RACINE / "design/logo/sillage-logo-source.jpg"
LOGO = RACINE / "design/logo"
PUBLIC = RACINE / "web/public"
MARINE = np.array([35, 44, 62])  # #232C3E, marine du logo
CLAIR = np.array([232, 238, 245])  # texte clair du thème sombre


def transparent(img):
    a = np.asarray(img.convert("RGB")).astype(float)
    fond = np.median(np.concatenate([a[:40, :40].reshape(-1, 3), a[-40:, -40:].reshape(-1, 3)]), axis=0)
    # Le fond est un léger dégradé plus clair au centre : seul ce qui est plus
    # sombre que lui est du dessin (marine et orange le sont tous les deux).
    ecart = np.clip((fond - a) / np.maximum(fond, 1), 0, 1)
    alpha = np.clip(ecart.max(axis=2), 0, 1)
    # 0,05 efface le grain du JPEG ; 0,78 est l'écart du marine et de l'orange,
    # qui doivent ressortir pleinement opaques.
    alpha = np.clip((alpha - 0.05) / 0.73, 0, 1)
    sur = np.maximum(alpha, 1e-6)[..., None]
    couleur = np.clip((a - fond * (1 - sur)) / sur, 0, 255)
    return np.dstack([couleur, alpha * 255]).astype(np.uint8)


def recadre(rgba, marge=0.0):
    ys, xs = np.where(rgba[..., 3] > 8)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    m = int(max(y1 - y0, x1 - x0) * marge)
    return rgba[max(y0 - m, 0):y1 + m, max(x0 - m, 0):x1 + m]


def sombre(rgba):
    """Variante pour fond sombre : le marine devient clair, l'orange reste."""
    out = rgba.copy()
    c = out[..., :3].astype(int)
    orange = (c[..., 0] - c[..., 2]) > 60
    out[..., :3] = np.where(orange[..., None], c, CLAIR).astype(np.uint8)
    return out


def carre(rgba, cote, fond=None, remplissage=1.0):
    im = Image.fromarray(rgba, "RGBA")
    cible = int(cote * remplissage)
    im.thumbnail((cible, cible), Image.LANCZOS)
    toile = Image.new("RGBA", (cote, cote), fond or (0, 0, 0, 0))
    toile.alpha_composite(im, ((cote - im.width) // 2, (cote - im.height) // 2))
    return toile


rgba = transparent(Image.open(SOURCE))
h = rgba.shape[0]
symbole = recadre(rgba[: int(h * 0.565)])  # S et étoile, au-dessus du mot
mot = recadre(rgba[int(h * 0.565): int(h * 0.68)])  # « Sillage » seul, sans « WEB ANALYTICS »
complet = recadre(rgba)

for nom, img in {"symbole": symbole, "mot": mot, "complet": complet}.items():
    Image.fromarray(img, "RGBA").save(LOGO / f"sillage-{nom}.png", optimize=True)
    Image.fromarray(sombre(img), "RGBA").save(LOGO / f"sillage-{nom}-sombre.png", optimize=True)

# Symbole pour l'interface (2x pour les écrans Retina), WebP léger.
for suffixe, img in {"": symbole, "-sombre": sombre(symbole)}.items():
    im = Image.fromarray(img, "RGBA")
    im.thumbnail((128, 128), Image.LANCZOS)
    im.save(PUBLIC / f"logo/sillage-symbole{suffixe}.webp", quality=92, method=6)
    im.save(PUBLIC / f"logo/sillage-symbole{suffixe}.png", optimize=True)

def pastille(cote):
    """Symbole sur pastille blanche arrondie : lisible dans un onglet clair comme sombre."""
    from PIL import ImageDraw
    grand = cote * 8
    toile = Image.new("RGBA", (grand, grand), (0, 0, 0, 0))
    ImageDraw.Draw(toile).rounded_rectangle((0, 0, grand - 1, grand - 1), radius=int(grand * 0.22), fill=BLANC)
    toile.alpha_composite(carre(symbole, grand, None, 0.8))
    return toile.resize((cote, cote), Image.LANCZOS)


# Favicons.
BLANC = (255, 255, 255, 255)
for cote in (16, 32, 48, 96):
    pastille(cote).save(PUBLIC / f"favicon-{cote}x{cote}.png", optimize=True)
pastille(256).save(PUBLIC / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
carre(symbole, 180, BLANC, 0.78).convert("RGB").save(PUBLIC / "apple-touch-icon.png", optimize=True)
for cote in (192, 512):
    carre(symbole, cote, BLANC, 0.82).save(PUBLIC / f"icon-{cote}.png", optimize=True)
    carre(symbole, cote, BLANC, 0.62).save(PUBLIC / f"icon-maskable-{cote}.png", optimize=True)
print("symbole", symbole.shape, "mot", mot.shape, "complet", complet.shape)
