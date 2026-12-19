import random, os, math
from PIL import Image, ImageDraw, ImageFilter
S = 1024
def load_wall(path, tint=(1, 1, 1), scale=2):
    im = Image.open(path).convert('RGB').resize((512, 512), Image.LANCZOS)
    t = Image.new('RGB', (S, S))
    for y in range(scale):
        for x in range(scale): t.paste(im, (x * 512, y * 512))
    px = t.load()
    for y in range(S):
        for x in range(S):
            r, g, b = px[x, y]; px[x, y] = (min(255, int(r * tint[0])), min(255, int(g * tint[1])), min(255, int(b * tint[2])))
    return t

def glass(dr, rnd, x0, y0, x1, y1, base=(96, 132, 168), var=0.15, depth=True, blinds=0.35, frame=(52, 56, 62)):
    # 窗洞：外框
    dr.rectangle([x0 - 3, y0 - 3, x1 + 3, y1 + 3], fill=frame)
    top = tuple(min(255, int(c * (1 + rnd.uniform(-var, var)))) for c in (base[0] + 34, base[1] + 36, base[2] + 40))
    bot = tuple(min(255, int(c * (1 + rnd.uniform(-var, var)))) for c in (base[0] - 46, base[1] - 42, base[2] - 36))
    h = y1 - y0
    for yy in range(y0, y1):
        t = (yy - y0) / max(1, h - 1); c = tuple(int(top[k] + (bot[k] - top[k]) * t) for k in range(3))
        dr.line([(x0, yy), (x1, yy)], fill=c)
    # 反光斜带
    if rnd.random() < 0.5:
        w = rnd.randint(8, 26); sx = rnd.randint(x0, x1 - w)
        dr.polygon([(sx, y0), (sx + w, y0), (min(x1, sx + w + int(h * 0.5)), y1), (min(x1, sx + int(h * 0.5)), y1)], fill=tuple(min(255, top[k] + 46) for k in range(3)))
    # 百叶/窗帘
    if rnd.random() < blinds:
        if rnd.random() < 0.55:
            bh = rnd.randint(int(h * 0.2), int(h * 0.75)); c1 = tuple(rnd.randint(150, 190) for _ in range(3))
            dr.rectangle([x0, y0, x1, y0 + bh], fill=c1)
            for yy in range(y0 + 3, y0 + bh, 5): dr.line([(x0, yy), (x1, yy)], fill=tuple(max(0, c - 26) for c in c1))
        else:
            cw2 = rnd.randint(int((x1 - x0) * 0.25), int((x1 - x0) * 0.6)); c1 = tuple(rnd.randint(170, 215) for _ in range(3))
            if rnd.random() < 0.5: dr.rectangle([x0, y0, x0 + cw2, y1], fill=c1)
            else: dr.rectangle([x1 - cw2, y0, x1, y1], fill=c1)
    # 凹进阴影
    if depth:
        dr.rectangle([x0, y0, x1, y0 + 5], fill=tuple(int(c * 0.55) for c in bot))
        dr.rectangle([x0, y0, x0 + 4, y1], fill=tuple(int(c * 0.6) for c in bot))
    return top, bot

def save(name, d, hgt, rough):
    d = d.filter(ImageFilter.SMOOTH)
    d.save(f'assets/tex/{name}_d.jpg', quality=91)
    rough.save(f'assets/tex/{name}_r.jpg', quality=86)
    im = d.resize((1024, 1024), Image.LANCZOS); im.save(f'assets/tex1k/{name}_d.jpg', quality=86)
    # 法线：由高度图求梯度
    h = hgt.filter(ImageFilter.GaussianBlur(1.0)); px = h.load(); n = Image.new('RGB', (S, S)); np = n.load()
    for y in range(S):
        for x in range(S):
            dx = (px[min(S - 1, x + 1), y] - px[max(0, x - 1), y]) / 255.0
            dy = (px[x, min(S - 1, y + 1)] - px[x, max(0, y - 1)]) / 255.0
            nx, ny, nz = -dx * 3.2, -dy * 3.2, 1.0; L = math.sqrt(nx * nx + ny * ny + nz * nz)
            np[x, y] = (int(127 + 128 * nx / L), int(127 + 128 * ny / L), int(127 + 128 * nz / L))
    n.save(f'assets/tex/{name}_n.jpg', quality=88)

def base_maps():
    return Image.new('L', (S, S), 210), Image.new('L', (S, S), 120)

# ---------- 1 混凝土办公楼
def facade_concrete():
    rnd = random.Random(21); d = load_wall('assets/tex/concrete_d.jpg', (1.06, 1.08, 1.11)); r, h = base_maps(); dr, rr, hd = ImageDraw.Draw(d), ImageDraw.Draw(r), ImageDraw.Draw(h)
    N, cs = 8, S / 8
    for j in range(N):
        dr.line([(0, j * cs), (S, j * cs)], fill=(118, 118, 120), width=5); hd.line([(0, j * cs), (S, j * cs)], fill=165, width=5)
        for i in range(N):
            x0, y0, x1, y1 = int(i * cs + 24), int(j * cs + 24), int((i + 1) * cs - 24), int((j + 1) * cs - 20)
            glass(dr, rnd, x0, y0, x1, y1, (92, 128, 166), 0.14, True, 0.4, (48, 52, 58))
            dr.line([((x0 + x1) // 2, y0), ((x0 + x1) // 2, y1)], fill=(58, 62, 68), width=4)
            dr.rectangle([x0 - 5, y1 + 4, x1 + 5, y1 + 10], fill=(198, 196, 190)); hd.rectangle([x0 - 5, y1 + 4, x1 + 5, y1 + 10], fill=200)
            rr.rectangle([x0, y0, x1, y1], fill=38); hd.rectangle([x0, y0, x1, y1], fill=70)
            # 墙面雨渍
            if rnd.random() < 0.5:
                sx = rnd.randint(x0, x1); dr.line([(sx, y1 + 10), (sx, y1 + 10 + rnd.randint(10, 50))], fill=(118, 116, 112), width=rnd.randint(2, 5))
    save('facade_concrete', d, h, r)

# ---------- 2 红砖老楼
def facade_brick():
    rnd = random.Random(22); d = load_wall('assets/tex/brick_d.jpg', (1.04, 1.0, 0.96)); r, h = base_maps(); dr, rr, hd = ImageDraw.Draw(d), ImageDraw.Draw(r), ImageDraw.Draw(h)
    N, cs = 8, S / 8
    for j in range(N):
        for i in range(N):
            x0, y0, x1, y1 = int(i * cs + 28), int(j * cs + 22), int((i + 1) * cs - 28), int((j + 1) * cs - 24)
            dr.rectangle([x0 - 11, y0 - 11, x1 + 11, y1 + 14], fill=(224, 218, 204)); hd.rectangle([x0 - 11, y0 - 11, x1 + 11, y1 + 14], fill=155)
            glass(dr, rnd, x0, y0, x1, y1, (84, 116, 148), 0.15, True, 0.45, (214, 208, 194))
            dr.line([((x0 + x1) // 2, y0), ((x0 + x1) // 2, y1)], fill=(222, 216, 202), width=5)
            dr.line([(x0, (y0 + y1) // 2), (x1, (y0 + y1) // 2)], fill=(222, 216, 202), width=5)
            dr.rectangle([x0 - 14, y1 + 10, x1 + 14, y1 + 20], fill=(204, 198, 186)); hd.rectangle([x0 - 14, y1 + 10, x1 + 14, y1 + 20], fill=205)
            dr.rectangle([x0, y1 + 20, x1, y1 + 30], fill=(86, 54, 42))
            rr.rectangle([x0, y0, x1, y1], fill=46); hd.rectangle([x0, y0, x1, y1], fill=72)
    save('facade_brick', d, h, r)

# ---------- 3 玻璃幕墙塔楼
def facade_glass():
    rnd = random.Random(23); d = Image.new('RGB', (S, S), (44, 54, 66)); r = Image.new('L', (S, S), 120); h = Image.new('L', (S, S), 120)
    dr, rr, hd = ImageDraw.Draw(d), ImageDraw.Draw(r), ImageDraw.Draw(h)
    NX, NY = 10, 14; cw, ch = S / NX, S / NY
    for j in range(NY):
        for i in range(NX):
            x0, y0, x1, y1 = int(i * cw + 4), int(j * ch + 7), int((i + 1) * cw - 4), int((j + 1) * ch - 9)
            b = 60 + rnd.randint(-14, 26); base = (b + 14, b + 46, b + 78)
            top = tuple(min(255, int(c * (1 + rnd.uniform(-0.12, 0.16)))) for c in (base[0] + 40, base[1] + 42, base[2] + 44))
            bot = tuple(max(0, int(c * (1 + rnd.uniform(-0.14, 0.14)))) for c in (base[0] - 30, base[1] - 26, base[2] - 18))
            for yy in range(y0, y1):
                t = (yy - y0) / max(1, y1 - y0); dr.line([(x0, yy), (x1, yy)], fill=tuple(int(top[k] + (bot[k] - top[k]) * t) for k in range(3)))
            if rnd.random() < 0.22:
                dr.polygon([(x0, y0), (x1, y0), (x1, y0 + int((y1 - y0) * 0.35)), (x0, y0 + int((y1 - y0) * 0.42))], fill=tuple(min(255, c + 60) for c in top))
            rr.rectangle([x0, y0, x1, y1], fill=rnd.randint(20, 42)); hd.rectangle([x0, y0, x1, y1], fill=86)
        dr.rectangle([0, int((j + 1) * ch - 9), S, int((j + 1) * ch)], fill=(50, 58, 68)); hd.rectangle([0, int((j + 1) * ch - 9), S, int((j + 1) * ch)], fill=150); rr.rectangle([0, int((j + 1) * ch - 9), S, int((j + 1) * ch)], fill=110)
        dr.line([(0, int((j + 1) * ch - 9)), (S, int((j + 1) * ch - 9))], fill=(120, 134, 148), width=2)
    for i in range(NX + 1):
        x = int(i * cw); dr.line([(x, 0), (x, S)], fill=(52, 60, 70), width=5); hd.line([(x, 0), (x, S)], fill=150, width=5)
    save('facade_glass', d, h, r)

# ---------- 4 米色石材带形窗
def facade_stone():
    rnd = random.Random(24); d = load_wall('assets/tex/concrete_d.jpg', (1.12, 1.05, 0.93)); r, h = base_maps(); dr, rr, hd = ImageDraw.Draw(d), ImageDraw.Draw(r), ImageDraw.Draw(h)
    N, cs = 8, S / 8
    for j in range(N):
        y0, y1 = int(j * cs + 34), int(j * cs + 84)
        dr.rectangle([0, y0 - 8, S, y1 + 8], fill=(206, 198, 184)); hd.rectangle([0, y0 - 8, S, y1 + 8], fill=150)
        for i in range(N):
            x0, x1 = int(i * cs + 8), int((i + 1) * cs - 8)
            glass(dr, rnd, x0, y0, x1, y1, (82, 114, 146), 0.16, True, 0.35, (188, 180, 166))
            dr.line([(x0, y0), (x0, y1)], fill=(214, 206, 192), width=7)
            rr.rectangle([x0, y0, x1, y1], fill=42); hd.rectangle([x0, y0, x1, y1], fill=78)
    save('facade_stone', d, h, r)

# ---------- 5 底商门面
def facade_shop():
    rnd = random.Random(25); d = Image.new('RGB', (S, S), (40, 42, 46)); r = Image.new('L', (S, S), 200); h = Image.new('L', (S, S), 120)
    dr, rr, hd = ImageDraw.Draw(d), ImageDraw.Draw(r), ImageDraw.Draw(h)
    signcols = [(178, 44, 44), (36, 84, 150), (44, 120, 86), (196, 140, 36), (60, 60, 68), (120, 60, 130)]
    for k in range(2):
        y0 = k * 512
        # 招牌带
        sc = signcols[(k * 3 + 1) % len(signcols)]
        dr.rectangle([0, y0 + 20, S, y0 + 128], fill=sc)
        dr.rectangle([0, y0 + 128, S, y0 + 148], fill=(30, 32, 36))
        for b in range(5):
            bx = rnd.randint(40, 840); bw = rnd.randint(50, 120); bh = rnd.randint(34, 58); col = (236, 232, 220) if rnd.random() < 0.7 else (250, 214, 80)
            dr.rectangle([bx, y0 + 74 - bh // 2, bx + bw, y0 + 74 + bh // 2], fill=col)
            if bw > 80: dr.rectangle([bx + bw // 2 - 4, y0 + 50, bx + bw // 2 + 4, y0 + 98], fill=sc)
        # 橱窗
        wx0, wy0, wx1, wy1 = 24, y0 + 170, S - 24, y0 + 470
        dr.rectangle([wx0 - 8, wy0 - 8, wx1 + 8, wy1 + 8], fill=(26, 28, 32))
        for yy in range(wy0, wy1):
            t = (yy - wy0) / max(1, wy1 - wy0)
            c = (int(40 + 60 * t), int(54 + 66 * t), int(66 + 64 * t)); dr.line([(wx0, yy), (wx1, yy)], fill=c)
        for q in range(9):   # 橱窗内货架/灯光剪影
            sx = rnd.randint(wx0 + 10, wx1 - 90); sy = rnd.randint(wy0 + 60, wy1 - 70)
            dr.rectangle([sx, sy, sx + rnd.randint(30, 80), sy + rnd.randint(28, 70)], fill=tuple(rnd.randint(70, 130) for _ in range(3)))
        for m in range(wx0, wx1, 250):
            dr.rectangle([m, wy0, m + 10, wy1], fill=(24, 26, 30)); hd.rectangle([m, wy0, m + 10, wy1], fill=150)
        # 门
        dx = rnd.randint(300, 700); dr.rectangle([dx, y0 + 260, dx + 130, wy1], fill=(30, 34, 40)); dr.rectangle([dx + 10, y0 + 272, dx + 120, wy1 - 10], fill=(58, 82, 104))
        # 人行道上檐口
        dr.rectangle([0, y0 + 486, S, S if k else y0 + 512], fill=(196, 190, 178))
        rr.rectangle([wx0, wy0, wx1, wy1], fill=40); rr.rectangle([0, y0 + 20, S, y0 + 148], fill=120)
        hd.rectangle([0, y0 + 20, S, y0 + 148], fill=160); hd.rectangle([wx0, wy0, wx1, wy1], fill=80)
    save('facade_shop', d, h, r)

facade_concrete(); facade_brick(); facade_glass(); facade_stone(); facade_shop()
print('facades v2 ok')
