"""Deterministic edge palettes from local artwork; no network or runtime canvas."""
from pathlib import Path
from PIL import Image
import json

root = Path(__file__).resolve().parents[1]
public = root / 'worlds-site/public'
result = {}
for source in sorted((public / 'media').rglob('*')):
    if source.suffix.lower() not in {'.webp', '.png', '.jpg', '.jpeg'}:
        continue
    with Image.open(source) as image:
        image = image.convert('RGB')
        image.thumbnail((120, 120))
        w, h = image.size
        pixels = [image.getpixel((x, y)) for y in range(h) for x in range(w)
                  if x < w*.12 or x >= w*.88 or y < h*.12 or y >= h*.88]
        rgb = [round(sum(p[i] for p in pixels)/len(pixels)) for i in range(3)]
        luminance = sum(a*b for a,b in zip(rgb, [.2126,.7152,.0722]))
        dark = luminance < 135
        mix = lambda target, weight: '#'+''.join(f'{round(c*(1-weight)+target*weight):02x}' for c in rgb)
        result['/'+source.relative_to(public).as_posix()] = {
            'edge': '#'+''.join(f'{c:02x}' for c in rgb),
            'back': mix(12 if dark else 250, .38 if dark else .64),
            'line': mix(220 if dark else 35, .28),
            'shadow': mix(0, .7),
            'ink': '#e9f3f0' if dark else '#263b3b',
            'dark': dark,
        }
destination = root/'worlds-site/src/artwork-palettes.json'
destination.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'Sampled edge palettes for {len(result)} local images.')
