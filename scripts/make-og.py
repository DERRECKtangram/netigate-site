#!/usr/bin/env python3
"""Generates favicons and the per-locale Open Graph images (public/og/og-<lang>.jpg)."""
import os
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
logo = Image.open(P('public/images/logo_t.png')).convert('RGBA')
icon = logo.crop((0, 0, 131, 131)); icon = icon.crop(icon.getbbox())
def sq(size, pad, bg):
    c = Image.new('RGBA', (size, size), bg); w = size - 2 * pad
    ic = icon.copy(); ic.thumbnail((w, w), Image.LANCZOS)
    c.paste(ic, ((size - ic.width) // 2, (size - ic.height) // 2), ic); return c
sq(32, 2, (0, 0, 0, 0)).save(P('public/favicon-32.png'))
sq(180, 22, (255, 255, 255, 255)).convert('RGB').save(P('public/apple-touch-icon.png'))
sq(512, 60, (255, 255, 255, 255)).convert('RGB').save(P('public/icon-512.png'))
sq(48, 3, (0, 0, 0, 0)).save(P('public/favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)])

W, H = 1200, 630
lw = Image.open(P('public/images/logo_w.png')).convert('RGBA')
CJK_B = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'; CJK_R = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
INTER_B = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'; INTER_R = '/usr/share/fonts/opentype/inter/Inter-Regular.otf'
TH_B = '/usr/share/fonts/opentype/tlwg/Loma-Bold.otf'; TH_R = '/usr/share/fonts/opentype/tlwg/Loma.otf'
TXT = {
 'zh-TW': ('工業物聯網 × AI 能源管理', 'TANGRAM 一站式 IIoT 解決方案｜預知保養・碳盤查・智慧製造', (CJK_B, CJK_R, 3)),
 'zh-CN': ('工业物联网 × AI 能源管理', 'TANGRAM 一站式 IIoT 解决方案｜预知保养・碳盘查・智能制造', (CJK_B, CJK_R, 2)),
 'en': ('Industrial IoT × AI Energy Management', 'TANGRAM one-stop IIoT: predictive maintenance, carbon tracking, smart manufacturing', (INTER_B, INTER_R, 0)),
 'vi': ('IoT công nghiệp × Quản lý năng lượng AI', 'TANGRAM: bảo trì dự đoán, kiểm kê carbon, sản xuất thông minh', (INTER_B, INTER_R, 0)),
 'th': ('IoT อุตสาหกรรม × การจัดการพลังงานด้วย AI', 'TANGRAM: บำรุงรักษาเชิงคาดการณ์ บัญชีคาร์บอน การผลิตอัจฉริยะ', (TH_B, TH_R, 0)),
 'de': ('Industrielles IoT × KI-Energiemanagement', 'TANGRAM IIoT aus einer Hand: vorausschauende Wartung, CO2-Bilanz, Smart Manufacturing', (INTER_B, INTER_R, 0)),
 'ms': ('IoT Industri × Pengurusan Tenaga AI', 'TANGRAM IIoT sehenti: penyelenggaraan ramalan, jejak karbon, pembuatan pintar', (INTER_B, INTER_R, 0)),
 'id': ('IoT Industri × Manajemen Energi AI', 'TANGRAM IIoT terpadu: pemeliharaan prediktif, jejak karbon, manufaktur cerdas', (INTER_B, INTER_R, 0)),
 'ja': ('産業用 IoT × AI エネルギー管理', 'TANGRAM ワンストップ IIoT｜予知保全・CO2 算定・スマート製造', (CJK_B, CJK_R, 0)),
}
os.makedirs(P('public/og'), exist_ok=True)
for lang, (head, sub, (fb, fr, ix)) in TXT.items():
    im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H; d.line([(0, y), (W, y)], fill=(int(12 + 10 * t), int(32 + 40 * t), int(52 + 70 * t)))
    for i in range(14):
        x = W - 360 + i * 22; y = 70 + ((i * 53) % 150)
        d.ellipse([x, y, x + 8, y + 8], fill=(0, 169, 218))
    l = lw.copy(); l.thumbnail((380, 100)); im.paste(l, (80, 90), l)
    def fit(txt, path, size, maxw):
        while True:
            fo = ImageFont.truetype(path, size, index=ix if path.endswith('.ttc') else 0, layout_engine=ImageFont.Layout.RAQM)
            if d.textlength(txt, font=fo) <= maxw or size < 20: return fo
            size -= 2
    d.text((80, 270), head, font=fit(head, fb, 64, 1040), fill='white')
    d.text((80, 380), sub, font=fit(sub, fr, 32, 1040), fill=(170, 215, 235))
    d.rectangle([80, 480, 200, 486], fill=(0, 169, 218))
    d.text((80, 510), 'neti-gate.com', font=ImageFont.truetype(INTER_R, 28), fill=(200, 220, 230))
    im.save(P(f'public/og/og-{lang}.jpg'), quality=88)
print('ok')
