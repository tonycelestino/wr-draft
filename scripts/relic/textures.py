"""Gera as texturas da caixa 3D da tela inicial a partir dos mapas PBR originais (4K, licenciados).

    python3 scripts/relic/textures.py <pasta-dos-mapas> <saida>

Espera LP_standardSurface4_{BaseColor,Normal,Roughness,Metallic,Emissive}.png e escreve
<saida>/hi e <saida>/lo com a.webp (cor), b.webp (relevo), c.webp (R oclusão, G rugosidade,
B metal) e d.webp (luz própria). O nível "lo" vai para telas de toque. Precisa do Pillow.
"""
import os
import sys

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
src, out = sys.argv[1], sys.argv[2]
# lado em pixels de: cor, relevo, oclusão/rugosidade/metal, luz própria
TIERS = {'hi': (2048, 2048, 1024, 512), 'lo': (1024, 1024, 512, 256)}


def load(name):
    return Image.open(os.path.join(src, 'LP_standardSurface4_%s.png' % name))


def gray(im):
    # rugosidade e metal vêm em 16 bits
    return im.point(lambda v: v / 257.0).convert('L') if im.mode in ('I;16', 'I') else im.convert('L')


def fit(im, side):
    return im.resize((side, side), Image.LANCZOS)


for tier, (base, normal, orm, emissive) in TIERS.items():
    d = os.path.join(out, tier)
    os.makedirs(d, exist_ok=True)
    fit(load('BaseColor').convert('RGB'), base).save(os.path.join(d, 'a.webp'), quality=78, method=6)
    fit(load('Normal').convert('RGB'), normal).save(os.path.join(d, 'b.webp'), quality=84, method=6)
    rough, metal = fit(gray(load('Roughness')), orm), fit(gray(load('Metallic')), orm)
    Image.merge('RGB', (Image.new('L', (orm, orm), 255), rough, metal)).save(os.path.join(d, 'c.webp'), quality=82, method=6)
    fit(load('Emissive').convert('RGB'), emissive).save(os.path.join(d, 'd.webp'), quality=80, method=6)
    print(tier, {f: os.path.getsize(os.path.join(d, f)) for f in sorted(os.listdir(d))})
