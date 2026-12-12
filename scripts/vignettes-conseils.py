# Vignette et photo d'en-tête des articles Conseils (page de la rubrique : scripts/rubriqueConseils.mjs ; en-tête de chaque
# article : scripts/conseils-template.mjs), à défaut d'une photo qui montre le sujet et la saison de l'article (notre pelouse,
# ou photo libre notée dans docs/suivi/photos-libres.md) : la photo du haut de l'épingle Pinterest de l'article
# (public/images/pinterest/<slug>.jpg, 1000 × 1500), en WebP sans métadonnées : vignette 480 × 300 dans
# public/images/conseils/vignettes/<slug>.webp, en-tête 1200 × 750 dans public/images/conseils/bandeaux/<slug>.webp.
# Ne refait pas une image existante.
# Usage, depuis la racine du dépôt : /usr/bin/python3 scripts/vignettes-conseils.py
import os
from PIL import Image

EPINGLES = "public/images/pinterest"
SORTIES = [("public/images/conseils/vignettes", (480, 300), 52), ("public/images/conseils/bandeaux", (1200, 750), 52)]
for dossier, _, _ in SORTIES:
    os.makedirs(dossier, exist_ok=True)
for f in sorted(os.listdir(EPINGLES)):
    if not f.endswith(".jpg"):
        continue
    for dossier, taille, qualite in SORTIES:
        sortie = os.path.join(dossier, f.replace(".jpg", ".webp"))
        if os.path.exists(sortie):
            continue
        im = Image.open(os.path.join(EPINGLES, f)).convert("RGB")
        w, h = im.size
        haut = int(h * 0.03)
        photo = im.crop((0, haut, w, haut + int(w * 0.625))).resize(taille, Image.LANCZOS)
        neuve = Image.new("RGB", taille)
        neuve.paste(photo)
        neuve.save(sortie, "WEBP", quality=qualite, method=6)
        print("image :", sortie)
