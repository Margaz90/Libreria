# Dai tre disegni da 1024 px (scaffale.py) alle quattro icone dell'app. Uso, dalla cartella del progetto:
#   for v in reale-b3 reale-b3-piccola reale-b3-margine; do python design/icona3d/scaffale.py $v /tmp/icone/$v.png 1024 96; done
#   python design/icona3d/png.py /tmp/icone        (serve Pillow)
# Se cambia il disegno, cambia anche ?v= in index.html e manifest.webmanifest.
import sys
from PIL import Image
S = sys.argv[1].rstrip('/') + '/'
def fai(src, lato, out, pieno=False):
    im = Image.open(S + src + '.png').convert('RGB').resize((lato, lato), Image.LANCZOS)
    if not pieno:  # 256 colori sfumati: un terzo del peso
        q = im.quantize(256, method=Image.Quantize.MAXCOVERAGE, kmeans=3); im = im.quantize(palette=q, dither=Image.Dither.FLOYDSTEINBERG)
    im.save(out, optimize=True)
fai('reale-b3-piccola', 180, 'apple-touch-icon.png', True)   # iPhone e iPad: colori pieni
fai('reale-b3-piccola', 192, 'icon-192.png')
fai('reale-b3', 512, 'icon-512.png')
fai('reale-b3-margine', 512, 'icon-maskable-512.png')         # Android: disegno dentro l'80% centrale
