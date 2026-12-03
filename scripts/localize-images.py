#!/usr/bin/env python3
"""Localize text baked into legacy images.

Spec files: scripts/image-l10n/*.json — each is a list of
  { "src": "/legacy/....jpeg",
    "boxes": [ { "box": [x0,y0,x1,y1],        # area to erase + write into
                 "bg": "auto" | "#rrggbb" | "inpaint",
                 "color": "#rrggbb", "size": 22, "weight": "regular|bold",
                 "align": "center|left|right", "valign": "center|top",
                 "eraseBox": [..]                 # optional: erase this instead of "box"
                 "erase": [[x0,y0,x1,y1], ...]   # optional extra areas to clear
                 "text": { "en": "...", "zh-CN": "...", "ja": "...", "vi": "...", "th": "..." } } ] }
Writes public/legacy-l10n/<lang>/<path> and src/data/image-l10n.json.
    python3 scripts/localize-images.py [--only SUBSTR]
"""
import json, sys, glob, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
LANGS = ['zh-CN', 'en', 'vi', 'th', 'ja']
CJK = '/usr/share/fonts/opentype/noto/NotoSansCJK-{w}.ttc'
FONTS = {
    'zh-CN': lambda w: (CJK.format(w='Bold' if w == 'bold' else 'Regular'), 2),
    'ja':    lambda w: (CJK.format(w='Bold' if w == 'bold' else 'Regular'), 0),
    'en':    lambda w: (f"/usr/share/fonts/opentype/inter/Inter-{'SemiBold' if w == 'bold' else 'Regular'}.otf", 0),
    'vi':    lambda w: (f"/usr/share/fonts/opentype/inter/Inter-{'SemiBold' if w == 'bold' else 'Regular'}.otf", 0),
    'th':    lambda w: (f"/usr/share/fonts/opentype/tlwg/Loma{'-Bold' if w == 'bold' else ''}.otf", 0),
}

def font(lang, weight, size):
    path, idx = FONTS['en' if lang == 'latin' else lang](weight)
    return ImageFont.truetype(path, size, index=idx, layout_engine=ImageFont.Layout.RAQM)

def hexrgb(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def ring_color(arr, x0, y0, x1, y1):
    H, W = arr.shape[:2]
    xs0, ys0, xs1, ys1 = max(0, x0-4), max(0, y0-4), min(W, x1+4), min(H, y1+4)
    region = arr[ys0:ys1, xs0:xs1].reshape(-1, 3)
    inner = arr[max(0,y0):min(H,y1), max(0,x0):min(W,x1)].reshape(-1, 3)
    # most common colour in the ring (outer minus inner)
    ring = np.concatenate([arr[ys0:y0, xs0:xs1].reshape(-1,3), arr[y1:ys1, xs0:xs1].reshape(-1,3),
                           arr[ys0:ys1, xs0:x0].reshape(-1,3), arr[ys0:ys1, x1:xs1].reshape(-1,3)]) if True else region
    if len(ring) == 0: ring = region
    q = (ring // 8) * 8
    vals, counts = np.unique(q, axis=0, return_counts=True)
    c = vals[counts.argmax()]
    sel = ring[(q == c).all(axis=1)]
    return tuple(int(v) for v in np.median(sel, axis=0))

THAI_MARKS = set(chr(c) for c in list(range(0x0E31, 0x0E32)) + list(range(0x0E34, 0x0E3B)) + list(range(0x0E47, 0x0E4F)))

def clusters(word):
    out = []
    for ch in word:
        if out and ch in THAI_MARKS: out[-1] += ch
        else: out.append(ch)
    return out

def split_long(draw, tk, f, maxw):
    parts, cur = [], ''
    for c in clusters(tk):
        if cur and draw.textlength(cur + c, font=f) > maxw:
            parts.append(cur); cur = c
        else:
            cur += c
    return parts + [cur]

def wrap(draw, text, f, maxw, lang):
    lines = []
    for para in text.split('\n'):
        if lang in ('zh-CN', 'ja'):
            tokens, sep = list(para), ''
        else:
            # break opportunities: spaces, and U+200B (used between Thai words)
            tokens, sep = [t for t in para.replace(' ', ' \u200b').split('\u200b') if t], ''
        cur = ''
        if lang not in ('zh-CN', 'ja'):
            tokens = [p for tk in tokens for p in (split_long(draw, tk, f, maxw) if draw.textlength(tk, font=f) > maxw else [tk])]
        for tk in tokens:
            cand = (cur + sep + tk) if cur else tk
            if draw.textlength(cand, font=f) <= maxw or not cur:
                cur = cand
            else:
                lines.append(cur.strip()); cur = tk.lstrip()
        lines.append(cur.strip())
    return lines

def render(spec):
    src = ROOT / 'public' / spec['src'].lstrip('/')
    raw = Image.open(src)
    if raw.mode in ('RGBA', 'LA', 'P'):
        rgba = raw.convert('RGBA'); base = Image.new('RGB', raw.size, 'white'); base.paste(rgba, mask=rgba.split()[3])
    else:
        base = raw.convert('RGB')
    out = {}
    for lang in LANGS:
        im = base.copy(); arr = np.array(base)
        d = ImageDraw.Draw(im)
        for b in spec['boxes']:
            x0, y0, x1, y1 = b['box']
            areas = [b.get('eraseBox', b['box'])] + b.get('erase', [])
            for (a0, b0, a1, b1) in areas:
                bg = b.get('bg', 'auto')
                if bg == 'inpaint':
                    import cv2
                    mask = np.zeros(arr.shape[:2], np.uint8); mask[b0:b1, a0:a1] = 255
                    cur = np.array(im); cur = cv2.inpaint(cur, mask, 5, cv2.INPAINT_TELEA)
                    im.paste(Image.fromarray(cur)); d = ImageDraw.Draw(im)
                elif bg == 'rows':
                    # fill each row with the colour found at column sampleX (vertical gradients)
                    sx = b['sampleX']
                    for yy in range(b0, b1 + 1):
                        d.line([(a0, yy), (a1, yy)], fill=tuple(int(v) for v in arr[yy, sx]))
                else:
                    col = ring_color(arr, a0, b0, a1, b1) if bg == 'auto' else hexrgb(bg)
                    d.rectangle([a0, b0, a1, b1], fill=col)
            # put back pixels of a given colour (e.g. a decorative numeral the text overlapped)
            for rb in b.get('restore', []):
                rx0, ry0, rx1, ry1 = rb['box']; tc = np.array(hexrgb(rb['color'])); tol = rb.get('tol', 40)
                cur = np.array(im)
                reg = arr[ry0:ry1, rx0:rx1].astype(int)
                m = (np.abs(reg - tc).sum(axis=2) <= tol)
                cur[ry0:ry1, rx0:rx1][m] = arr[ry0:ry1, rx0:rx1][m]
                im.paste(Image.fromarray(cur)); d = ImageDraw.Draw(im)
            if b.get('eraseOnly'): continue
            text = b['text'].get(lang) or b['text'].get('en')
            if lang == 'th': text = text.replace('\u2212', '-')
            text = text.replace('\u2082', '2')
            if lang in ('en', 'vi', 'th'): text = text.replace('・', '• ')
            flang = b.get('font', lang)
            size = b.get('size', 20); w = b.get('weight', 'regular')
            maxw, maxh = x1 - x0, y1 - y0
            while True:
                f = font(flang, w, size)
                lines = wrap(d, text, f, maxw, flang if flang != 'latin' else 'en')
                lh = int(size * (1.5 if flang == 'th' else 1.3))
                total = lh * len(lines)
                widest = max(d.textlength(l, font=f) for l in lines)
                if (total <= maxh * b.get('grow', 1.15) and widest <= maxw) or size <= b.get('min', max(10, int(b.get('size', 20) * 0.55))):
                    break
                size -= 1
            y = y0 + (0 if b.get('valign') == 'top' else (maxh - total) / 2)
            for l in lines:
                tw = d.textlength(l, font=f)
                x = x0 if b.get('align') == 'left' else x1 - tw if b.get('align') == 'right' else x0 + (maxw - tw) / 2
                d.text((x, y + (lh - size) / 2 - size * 0.1), l, font=f, fill=hexrgb(b.get('color', '#333333')))
                y += lh
        rel = spec['src'].replace('/legacy/', '', 1)
        dest = ROOT / 'public' / 'legacy-l10n' / lang / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        im.save(dest, quality=88)
        out[lang] = '/legacy-l10n/' + lang + '/' + rel
    return out

def main():
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    manifest_path = ROOT / 'src' / 'data' / 'image-l10n.json'
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    for fp in sorted(glob.glob(str(ROOT / 'scripts' / 'image-l10n' / '*.json'))):
        for spec in json.loads(Path(fp).read_text()):
            if only and only not in spec['src'] and only not in fp: continue
            manifest[spec['src']] = render(spec)
            print('ok', spec['src'])
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + '\n')

if __name__ == '__main__':
    main()
