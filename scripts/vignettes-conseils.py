# Vignettes des articles Conseils pour la page de la rubrique (scripts/rubriqueConseils.mjs), à défaut d'une photo qui
# montre le sujet et la saison de l'article (notre pelouse, ou photo libre notée dans docs/suivi/photos-libres.md) : la photo
# du haut de l'épingle Pinterest de l'article (public/images/pinterest/<slug>.jpg, 1000 × 1500), en 480 × 300, WebP sans
# métadonnées, dans public/images/conseils/vignettes/<slug>.webp. Ne refait pas une vignette existante.
# Usage, depuis la racine du dépôt : /usr/bin/python3 scripts/vignettes-conseils.py
import os
from PIL import Image

EPINGLES, VIGNETTES = "public/images/pinterest", "public/images/conseils/vignettes"
os.makedirs(VIGNETTES, exist_ok=True)
for f in sorted(os.listdir(EPINGLES)):
    sortie = os.path.join(VIGNETTES, f.replace(".jpg", ".webp"))
    if not f.endswith(".jpg") or os.path.exists(sortie):
        continue
    im = Image.open(os.path.join(EPINGLES, f)).convert("RGB")
    w, h = im.size
    haut = int(h * 0.03)
    im.crop((0, haut, w, haut + int(w * 0.625))).resize((480, 300), Image.LANCZOS).save(sortie, "WEBP", quality=52, method=6)
    print("vignette :", sortie)
