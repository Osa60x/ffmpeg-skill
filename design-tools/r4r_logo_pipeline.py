#!/usr/bin/env python3
"""R4R logo pipeline: letterform-derived mark proofs + bitmap->SVG vectorization test.

Requires (recreate each session; /tmp is ephemeral):
    python3 -m venv /tmp/venv
    /tmp/venv/bin/pip install Pillow arabic-reshaper python-bidi potracer
    git clone --depth 1 https://github.com/aliftype/amiri /tmp/fonts/amiri
    git clone --depth 1 https://github.com/muhamed-maarouf/awrad /tmp/fonts/awrad

Run:  /tmp/venv/bin/python design-tools/r4r_logo_pipeline.py
Outputs (workspace): assets/r4r-logo-proofs.png, assets/r4r-mark-coin.svg,
                     assets/r4r-mark-gate.svg
NOTE: local SVG rasterization is NOT possible in this sandbox (no libcairo;
cairosvg and reportlab renderPM both fail). Verification = re-plot of the traced
path with Pillow + textual invariants (subpath count, coordinate range).
"""
from PIL import Image, ImageDraw, ImageFont
import arabic_reshaper
from bidi.algorithm import get_display
import math, os

GOLD = (217, 180, 105)
GOLD_HI = (240, 217, 160)
AMIRI_B = '/tmp/fonts/amiri/fonts/Amiri-Bold.ttf'
REEM = '/tmp/fonts/awrad/ReemKufi.ttf'   # known tofu for shaped Arabic in Pillow


def shape(t):
    return get_display(arabic_reshaper.reshape(t))


def diamond(d, cx, cy, s, fill):
    d.polygon([(cx, cy - s), (cx + s, cy), (cx, cy + s), (cx - s, cy)], fill=fill)


def tile(bg):
    im = Image.new('RGB', (320, 320), bg)
    return im, ImageDraw.Draw(im)


def label(d, txt):
    d.text((10, 8), txt, fill=(255, 255, 255))


def p1_gate():
    im, d = tile((18, 57, 47)); label(d, 'P1 GATE (alif-lam + hamza point)')
    d.rectangle([118, 66, 140, 252], fill=GOLD)
    d.rectangle([180, 108, 202, 252], fill=GOLD)
    diamond(d, 160, 150, 17, GOLD_HI)
    return im


def p2_hoops():
    im, d = tile((21, 34, 56)); label(d, 'P2 HOOPS (waw + raw loops)')
    d.ellipse([70, 90, 190, 210], outline=GOLD, width=10)
    d.ellipse([130, 120, 250, 240], outline=GOLD_HI, width=10)
    diamond(d, 160, 165, 10, GOLD)
    return im


def p3_coin():
    im, d = tile((110, 74, 68)); label(d, 'P3 COIN (teh round + 2 dots neg.)')
    d.ellipse([85, 90, 235, 240], fill=GOLD)
    d.ellipse([133, 122, 151, 140], fill=(110, 74, 68))
    d.ellipse([169, 122, 187, 140], fill=(110, 74, 68))
    return im


def p4_wire():
    im, d = tile((217, 224, 227)); label(d, 'P4 WIRE (ta head + raw sweep)')
    d.ellipse([100, 80, 180, 160], outline=(150, 118, 52), width=9)
    p0, p1, p2 = (140, 160), (150, 250), (245, 245)
    pts = []
    for i in range(41):
        t = i / 40
        x = (1-t)**2*p0[0] + 2*(1-t)*t*p1[0] + t**2*p2[0]
        y = (1-t)**2*p0[1] + 2*(1-t)*t*p1[1] + t**2*p2[1]
        pts.append((x, y))
    d.line(pts, fill=(150, 118, 52), width=9, joint='curve')
    return im


def p5_kufi():
    im, d = tile((42, 33, 41)); label(d, 'P5 KUFI WORDMARK (Reem Kufi)')
    try:
        f = ImageFont.truetype(REEM, 62)
        try:
            f.set_variation_by_axes([650])
        except Exception as e:
            print('  ReemKufi static:', e)
    except Exception as e:
        print('  ReemKufi load fail:', e); f = ImageFont.truetype(AMIRI_B, 58)
    txt = shape('الأسطورة')
    bb = d.textbbox((0, 0), txt, font=f)
    d.text((160 - (bb[2]-bb[0])/2 - bb[0], 160 - (bb[3]-bb[1])/2 - bb[1]), txt, font=f, fill=GOLD)
    return im


def p6_star():
    im, d = tile((234, 227, 211)); label(d, 'P6 STAR OF DOTS (8 letter dots)')
    for k in range(8):
        a = math.radians(k * 45 - 90)
        cx, cy = 160 + 82 * math.cos(a), 160 + 82 * math.sin(a)
        diamond(d, int(cx), int(cy), 15, (90, 74, 40))
    return im


def p7_arch():
    im, d = tile((78, 69, 59)); label(d, 'P7 ARCH (alif stems + keystone)')
    d.arc([105, 80, 215, 190], start=180, end=270, fill=GOLD, width=9)
    d.arc([105, 80, 215, 190], start=270, end=360, fill=GOLD, width=9)
    d.line([105, 135, 105, 252], fill=GOLD, width=9)
    d.line([215, 135, 215, 252], fill=GOLD, width=9)
    diamond(d, 160, 80, 11, GOLD_HI)
    return im


def p8_lockup():
    im, d = tile((18, 57, 47)); label(d, 'P8 LOCKUP (coin + Amiri name)')
    d.ellipse([132, 58, 188, 114], fill=GOLD)
    d.ellipse([148, 74, 160, 86], fill=(18, 57, 47))
    d.ellipse([162, 74, 174, 86], fill=(18, 57, 47))
    f = ImageFont.truetype(AMIRI_B, 54)
    txt = shape('الأسطورة')
    bb = d.textbbox((0, 0), txt, font=f)
    d.text((160 - (bb[2]-bb[0])/2 - bb[0], 200 - (bb[3]-bb[1])/2 - bb[1]), txt, font=f, fill=GOLD)
    return im


def small_strip():
    im = Image.new('RGB', (1280, 150), (18, 57, 47))
    d = ImageDraw.Draw(im)
    d.text((10, 8), 'SMALL-SIZE TEST (gate / coin / star at ~64px)', fill=(255, 255, 255))
    d.rectangle([180, 45, 190, 115], fill=GOLD); d.rectangle([206, 60, 216, 115], fill=GOLD)
    diamond(d, 198, 82, 6, GOLD_HI)
    d.ellipse([580, 50, 644, 114], fill=GOLD)
    d.ellipse([598, 64, 606, 72], fill=(18, 57, 47)); d.ellipse([614, 64, 622, 72], fill=(18, 57, 47))
    for k in range(8):
        a = math.radians(k * 45 - 90)
        cx, cy = 1000 + 26 * math.cos(a), 82 + 26 * math.sin(a)
        diamond(d, int(cx), int(cy), 5, GOLD)
    return im


# ---------------- vector pipeline (potracer) ----------------

def build_coin():
    img = Image.new('L', (400, 400), 255); dr = ImageDraw.Draw(img)
    dr.ellipse([80, 80, 320, 320], fill=0)
    dr.ellipse([160, 130, 184, 154], fill=255); dr.ellipse([216, 130, 240, 154], fill=255)
    return img


def build_gate():
    img = Image.new('L', (400, 400), 255); dr = ImageDraw.Draw(img)
    dr.rectangle([140, 70, 175, 320], fill=0)
    dr.rectangle([225, 120, 260, 320], fill=0)
    # diamond genuinely overlaps both stems -> clean single union silhouette.
    # (Floating elements are NOT foil-manufacturable: min foil gap ~0.3pt.)
    dr.polygon([(165, 190), (200, 150), (235, 190), (200, 230)], fill=0)
    return img


def trace_to_svg(img, fill='#D9B469'):
    import potrace
    path = potrace.Bitmap(img).trace()
    out = []
    for c in path:
        s = c.start_point
        d = [f'M {s.x:.2f} {s.y:.2f}']
        for seg in c.segments:
            e = seg.end_point
            if getattr(seg, 'is_corner', False) or seg.c1 is None:
                d.append(f'L {e.x:.2f} {e.y:.2f}')
            else:
                d.append(f'C {seg.c1.x:.2f} {seg.c1.y:.2f} {seg.c2.x:.2f} {seg.c2.y:.2f} {e.x:.2f} {e.y:.2f}')
        d.append('Z')
        out.append(' '.join(d))
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">'
           '<path fill-rule="evenodd" fill="' + fill + '" d="' + ' '.join(out) + '"/></svg>')
    return svg, len(out)


def plot_preview(path, out):
    im = Image.new('RGB', (400, 400), (18, 57, 47)); d = ImageDraw.Draw(im)
    for c in path:
        pts = [(c.start_point.x, c.start_point.y)]
        for seg in c.segments:
            e = seg.end_point
            if getattr(seg, 'is_corner', False) or seg.c1 is None:
                pts.append((e.x, e.y))
            else:
                x0, y0 = pts[-1]
                x1, y1 = seg.c1.x, seg.c1.y
                x2, y2 = seg.c2.x, seg.c2.y
                x3, y3 = e.x, e.y
                for i in range(1, 25):
                    t = i / 24
                    pts.append(((1-t)**3*x0 + 3*(1-t)**2*t*x1 + 3*(1-t)*t**2*x2 + t**3*x3,
                                (1-t)**3*y0 + 3*(1-t)**2*t*y1 + 3*(1-t)*t**2*y2 + t**3*y3))
        d.line(pts, fill=(240, 217, 160), width=3, joint='curve')
    im.save(out)


def main():
    os.makedirs('assets', exist_ok=True)
    tiles = [p1_gate(), p2_hoops(), p3_coin(), p4_wire(), p5_kufi(), p6_star(), p7_arch(), p8_lockup()]
    sheet = Image.new('RGB', (1280, 640 + 150), (24, 24, 24))
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % 4) * 320, (i // 4) * 320))
    sheet.paste(small_strip(), (0, 640))
    sheet.save('assets/r4r-logo-proofs.png')
    print('sheet saved', sheet.size)

    for name, builder in [('coin', build_coin), ('gate', build_gate)]:
        svg, nsub = trace_to_svg(builder())
        with open(f'assets/r4r-mark-{name}.svg', 'w') as fh:
            fh.write(svg)
        print(f'{name}: subpaths={nsub} bytes={len(svg)}')

    import potrace
    plot_preview(potrace.Bitmap(build_coin()).trace(), '/tmp/svg-coin-preview.png')
    plot_preview(potrace.Bitmap(build_gate()).trace(), '/tmp/svg-gate-preview.png')
    print('previews written to /tmp (inspect manually; no SVG rasterizer in sandbox)')


if __name__ == '__main__':
    main()