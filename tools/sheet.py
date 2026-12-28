"""Puts captures side by side: python3 tools/sheet.py out.png cols file... [--crop x,y,w,h] [--width px]"""
import sys
from PIL import Image
args = sys.argv[1:]
crop = None
width = 640
if '--crop' in args:
    i = args.index('--crop'); crop = [int(v) for v in args[i + 1].split(',')]; del args[i:i + 2]
if '--width' in args:
    i = args.index('--width'); width = int(args[i + 1]); del args[i:i + 2]
out, cols, files = args[0], int(args[1]), args[2:]
tiles = []
for f in files:
    im = Image.open(f).convert('RGB')
    if crop: im = im.crop((crop[0], crop[1], crop[0] + crop[2], crop[1] + crop[3]))
    tiles.append(im.resize((width, round(im.height * width / im.width)), Image.LANCZOS))
h = tiles[0].height
sheet = Image.new('RGB', (cols * width, -(-len(tiles) // cols) * h))
for i, t in enumerate(tiles): sheet.paste(t, ((i % cols) * width, (i // cols) * h))
sheet.save(out)
