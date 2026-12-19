import random, math
from PIL import Image, ImageDraw, ImageFilter
def wall(path, W, H, tile=512, tint=(1,1,1)):
    im = Image.open(path).convert('RGB').resize((tile, tile), Image.LANCZOS)
    out = Image.new('RGB', (W, H)); px = out.load(); bx = im.load()
    for y in range(H):
        for x in range(W):
            r, g, b = bx[x % tile, y % tile]; px[x, y] = (min(255, int(r * tint[0])), min(255, int(g * tint[1])), min(255, int(b * tint[2])))
    return out
def save(name, d, r, h, strength=3.0):
    d.save(f'assets/tex/{name}_d.jpg', quality=91); r.save(f'assets/tex/{name}_r.jpg', quality=86)
    d.resize((1024, int(d.height * 1024 / d.width)), Image.LANCZOS).save(f'assets/tex1k/{name}_d.jpg', quality=86)
    S = d.size; hb = h.filter(ImageFilter.GaussianBlur(1.0)); px = hb.load(); n = Image.new('RGB', S); np = n.load()
    for y in range(S[1]):
        for x in range(S[0]):
            dx = (px[min(S[0]-1, x+1), y] - px[max(0, x-1), y]) / 255.0
            dy = (px[x, min(S[1]-1, y+1)] - px[x, max(0, y-1)]) / 255.0
            nx, ny, nz = -dx * strength, -dy * strength, 1.0; L = math.sqrt(nx*nx + ny*ny + nz*nz)
            np[x, y] = (int(127 + 128 * nx / L), int(127 + 128 * ny / L), int(127 + 128 * nz / L))
    n.save(f'assets/tex/{name}_n.jpg', quality=88)

def window(dr, rr, hd, rnd, x0, y0, x1, y1, shutter=(70, 110, 80), frame=(236, 234, 226), glass=(70, 96, 122), flower=False):
    # 窗套
    dr.rectangle([x0-8, y0-8, x1+8, y1+8], fill=frame); hd.rectangle([x0-8, y0-8, x1+8, y1+8], fill=160)
    # 玻璃渐变
    for yy in range(y0, y1):
        t = (yy - y0) / max(1, y1 - y0)
        c = tuple(int(glass[k] * (1.35 - 0.55 * t) + 16 * t) for k in range(3)); dr.line([(x0, yy), (x1, yy)], fill=c)
    # 窗格
    mx, my = (x0 + x1) // 2, (y0 + y1) // 2
    dr.line([(mx, y0), (mx, y1)], fill=frame, width=6); dr.line([(x0, my), (x1, my)], fill=frame, width=6)
    hd.rectangle([x0, y0, x1, y1], fill=80); rr.rectangle([x0, y0, x1, y1], fill=40)
    # 百叶窗（两侧）
    sw = max(14, (x1 - x0) // 4)
    for sx0, sx1 in [(x0 - 8 - sw, x0 - 8), (x1 + 8, x1 + 8 + sw)]:
        dr.rectangle([sx0, y0 - 8, sx1, y1 + 8], fill=shutter); hd.rectangle([sx0, y0 - 8, sx1, y1 + 8], fill=150); rr.rectangle([sx0, y0 - 8, sx1, y1 + 8], fill=170)
        for yy in range(y0 - 4, y1 + 8, 14): dr.line([(sx0 + 2, yy), (sx1 - 2, yy)], fill=tuple(max(0, c - 28) for c in shutter), width=2)
    if flower:
        # 花箱
        dr.rectangle([x0 - 6, y1 + 12, x1 + 6, y1 + 26], fill=(104, 76, 52)); hd.rectangle([x0 - 6, y1 + 12, x1 + 6, y1 + 26], fill=170)
        for q in range(x0, x1, 12):
            c = rnd.choice([(206, 60, 70), (232, 130, 150), (250, 210, 90), (120, 180, 90), (238, 238, 232)])
            dr.ellipse([q, y1 + 2, q + 12, y1 + 14], fill=c)
            dr.rectangle([q + 2, y1 + 10, q + 10, y1 + 18], fill=(70, 120, 60))

def door(dr, rr, hd, x0, y0, x1, y1, col=(96, 62, 40), frame=(220, 214, 200)):
    dr.rectangle([x0-9, y0-9, x1+9, y1+9], fill=frame); hd.rectangle([x0-9, y0-9, x1+9, y1+9], fill=158)
    dr.rectangle([x0, y0, x1, y1], fill=col); hd.rectangle([x0, y0, x1, y1], fill=140); rr.rectangle([x0, y0, x1, y1], fill=178)
    for k in range(1, 4):
        xx = x0 + (x1 - x0) * k // 4; dr.line([(xx, y0 + 6), (xx, y1 - 6)], fill=tuple(max(0, c - 22) for c in col), width=3)
    dr.rectangle([x0 + 6, y0 + 18, x1 - 6, (y0 + y1) // 2 - 6], outline=tuple(max(0, c - 24) for c in col), width=4)
    dr.rectangle([x0 + 6, (y0 + y1) // 2 + 6, x1 - 6, y1 - 18], outline=tuple(max(0, c - 24) for c in col), width=4)
    dr.ellipse([x1 - 22, (y0 + y1) // 2 - 5, x1 - 12, (y0 + y1) // 2 + 5], fill=(210, 190, 110))
    # 台阶
    dr.rectangle([x0 - 16, y1 + 4, x1 + 16, y1 + 20], fill=(168, 162, 152)); hd.rectangle([x0 - 16, y1 + 4, x1 + 16, y1 + 20], fill=175)

def house_a():
    W, H = 1024, 416; rnd = random.Random(3)
    d = wall('assets/tex/white_stucco_d.jpg', W, H, 512, (1.02, 0.99, 0.94)); r = Image.new('L', (W, H), 208); h = Image.new('L', (W, H), 124)
    dr, rr, hd = ImageDraw.Draw(d), ImageDraw.Draw(r), ImageDraw.Draw(h)
    # 石基
    dr.rectangle([0, H - 64, W, H], fill=(150, 142, 130)); hd.rectangle([0, H - 64, W, H], fill=160); rr.rectangle([0, H - 64, W, H], fill=210)
    for x in range(0, W, 70):
        dr.line([(x, H - 64), (x, H)], fill=(120, 112, 100), width=3)
        if (x // 70) % 2: dr.line([(x, H - 34), (min(W, x + 70), H - 34)], fill=(120, 112, 100), width=3)
    # 屋檐阴影
    dr.rectangle([0, 0, W, 14], fill=(120, 118, 112))
    # 窗 & 门
    window(dr, rr, hd, rnd, 90, 90, 230, 250, shutter=(74, 112, 82), flower=True)
    window(dr, rr, hd, rnd, W - 240, 90, W - 100, 250, shutter=(74, 112, 82), flower=True)
    door(dr, rr, hd, W // 2 - 58, 130, W // 2 + 58, H - 40)
    save('house_a', d, r, h)

def house_b():
    W, H = 1024, 458; rnd = random.Random(4)
    d = wall('assets/tex/weathered_brown_planks_d.jpg', W, H, 512, (1.06, 0.96, 0.86)); r = Image.new('L', (W, H), 200); h = Image.new('L', (W, H), 126)
    dr, rr, hd = ImageDraw.Draw(d), ImageDraw.Draw(r), ImageDraw.Draw(h)
    dr.rectangle([0, H - 56, W, H], fill=(140, 132, 120)); hd.rectangle([0, H - 56, W, H], fill=162)
    dr.rectangle([0, 0, W, 12], fill=(80, 66, 52))
    # 谷仓大双门
    door(dr, rr, hd, W // 2 - 150, 160, W // 2 - 8, H - 30, col=(120, 86, 58))
    door(dr, rr, hd, W // 2 + 8, 160, W // 2 + 150, H - 30, col=(120, 86, 58))
    # 门上的斜撑 X
    for (x0, x1) in [(W // 2 - 150, W // 2 - 8), (W // 2 + 8, W // 2 + 150)]:
        dr.line([(x0 + 6, 172), (x1 - 6, H - 42)], fill=(84, 58, 38), width=9); dr.line([(x1 - 6, 172), (x0 + 6, H - 42)], fill=(84, 58, 38), width=9); hd.line([(x0 + 6, 172), (x1 - 6, H - 42)], fill=150, width=9)
    # 草料阁小窗
    window(dr, rr, hd, rnd, W // 2 - 45, 40, W // 2 + 45, 120, shutter=(90, 74, 58), frame=(210, 198, 176), flower=False)
    # 侧窗
    window(dr, rr, hd, rnd, 90, 150, 190, 250, shutter=(96, 78, 60), frame=(210, 198, 176))
    window(dr, rr, hd, rnd, W - 200, 150, W - 100, 250, shutter=(96, 78, 60), frame=(210, 198, 176))
    save('house_b', d, r, h)

def house_c():
    W, H = 1024, 768; rnd = random.Random(5)
    d = wall('assets/tex/white_stucco_d.jpg', W, H, 512, (0.97, 0.95, 0.9)); r = Image.new('L', (W, H), 208); h = Image.new('L', (W, H), 124)
    dr, rr, hd = ImageDraw.Draw(d), ImageDraw.Draw(r), ImageDraw.Draw(h)
    dr.rectangle([0, H - 70, W, H], fill=(142, 134, 122)); hd.rectangle([0, H - 70, W, H], fill=162); rr.rectangle([0, H - 70, W, H], fill=210)
    for x in range(0, W, 78):
        dr.line([(x, H - 70), (x, H)], fill=(112, 104, 92), width=3)
    dr.rectangle([0, 0, W, 16], fill=(112, 110, 104))
    # 楼层线
    dr.line([(0, H // 2 + 20), (W, H // 2 + 20)], fill=(190, 184, 172), width=6); hd.line([(0, H // 2 + 20), (W, H // 2 + 20)], fill=150, width=6)
    for cx in [150, W - 150]:
        window(dr, rr, hd, rnd, cx - 80, 100, cx + 80, 260, shutter=(78, 96, 128), flower=True)
        window(dr, rr, hd, rnd, cx - 80, H // 2 + 110, cx + 80, H // 2 + 260, shutter=(78, 96, 128), flower=True)
    door(dr, rr, hd, W // 2 - 62, H // 2 + 130, W // 2 + 62, H - 40, col=(70, 96, 130))
    save('house_c', d, r, h)

house_a(); house_b(); house_c(); print('houses ok')
