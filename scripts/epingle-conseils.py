# Épingle Pinterest d'un article Conseils (medias/pinterest/<slug>.jpg, 1000 × 1500, sans métadonnées) : photo de notre
# pelouse en haut, saison et titre de l'article sur la bande verte, adresse du site en bas. À déposer ensuite dans le stockage
# (scripts/medias.mjs). Titre et saison lus dans l'en-tête de content/conseils/<slug>.md.
# Usage, depuis la racine du dépôt : /usr/bin/python3 scripts/epingle-conseils.py <slug> <photo> [x0,y0,x1,y1]
#   (cadrage de la photo en pixels, au format 1000 × 820 ; sans cadrage : le milieu de la photo)
import re
import sys
from PIL import Image, ImageDraw, ImageFont, ImageOps

VERT, CLAIR, BLANC = (28, 73, 52), (159, 208, 163), (255, 255, 255)
SAISONS = {"printemps": "PRINTEMPS", "ete": "ÉTÉ", "automne": "AUTOMNE", "hiver": "HIVER"}
LARGEUR, HAUTEUR, PHOTO, MARGE = 1000, 1500, 820, 72
POLICE = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf"
police = lambda taille, gras=True: ImageFont.truetype(POLICE % ("-Bold" if gras else ""), taille)

slug, source = sys.argv[1], sys.argv[2]
entete = open(f"content/conseils/{slug}.md", encoding="utf8").read().split("---")[1]
titre, saison = (re.search(rf"^{champ}: *(.+)$", entete, re.M).group(1) for champ in ("title", "saison"))

photo = ImageOps.exif_transpose(Image.open(source)).convert("RGB")
if len(sys.argv) > 3:
    photo = photo.crop(tuple(int(n) for n in sys.argv[3].split(",")))
image = Image.new("RGB", (LARGEUR, HAUTEUR), VERT)
image.paste(ImageOps.fit(photo, (LARGEUR, PHOTO), Image.LANCZOS), (0, 0))
dessin = ImageDraw.Draw(image)

x = MARGE
for lettre in SAISONS[saison]:
    dessin.text((x, 910), lettre, font=police(29), fill=CLAIR, anchor="ls")
    x += dessin.textlength(lettre, font=police(29)) + 2.5

# Titre : la plus grande taille qui tient en 4 lignes, le « : » et le « ? » jamais seuls en début de ligne
mots = re.sub(r" (?=[:?!])", "\u00a0", titre).split(" ")
for taille in (72, 66, 60, 54):
    lignes = [""]
    for mot in mots:
        essai = f"{lignes[-1]} {mot}".strip()
        if dessin.textlength(essai, font=police(taille)) > LARGEUR - 2 * MARGE:
            lignes.append(mot)
        else:
            lignes[-1] = essai
    if len(lignes) <= 4:
        break
for i, ligne in enumerate(lignes):
    dessin.text((MARGE, 1017 + round(i * taille * 1.17)), ligne, font=police(taille), fill=BLANC, anchor="ls")

logo = Image.open("public/icon-192.png").convert("RGBA").resize((64, 64), Image.LANCZOS)
coins = Image.new("L", (256, 256), 0)
ImageDraw.Draw(coins).rounded_rectangle((0, 0, 255, 255), 48, fill=255)
fond = Image.new("RGB", (64, 64), BLANC)
fond.paste(logo, (0, 0), logo)
image.paste(fond, (MARGE, 1364), coins.resize((64, 64), Image.LANCZOS))
dessin.text((158, 1407), "mongazon360.fr", font=police(32), fill=BLANC, anchor="ls")
suite = 158 + dessin.textlength("mongazon360.fr", font=police(32)) + 12
dessin.text((suite, 1407), "· Conseils gazon", font=police(25, False), fill=CLAIR, anchor="ls")

sortie = f"medias/pinterest/{slug}.jpg"
image.save(sortie, "JPEG", quality=86, optimize=True, progressive=True)
print("épingle :", sortie, image.size)
