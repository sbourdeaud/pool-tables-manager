#!/usr/bin/env python3
"""Generate the top-down Russian pyramid table background (1152x640 RGBA PNG).

Matches the other table overlays: mitred dark-walnut rails, green cloth with a soft
spotlight, tight brass-ringed netted pockets, mother-of-pearl sights, the head line
and the three spots. Standard library + ffmpeg only.

    python3 tools/table-animations/pyramid_table.py [output.png]
"""
import math
import os
import random
import shutil
import subprocess
import sys

W, H = 1152, 640
L, T, R, B = 76, 76, 1076, 564          # cushion noses (playing area)
RAIL = 52                                # rail width; cushion between RAIL and the bed
CORNER_RADIUS = 10
CLOTH = (20, 112, 80)
WOOD = (70, 40, 25)
BRASS = (150, 118, 64)

HERE = os.path.dirname(os.path.abspath(__file__))
# Written to frontend/public (the source Vite copies on build) and mirrored into backend/public.
OUT = os.path.join(HERE, '..', '..', 'frontend', 'public', 'table-backgrounds', 'table-pyramid.png')
BUILD_COPY = os.path.join(HERE, '..', '..', 'backend', 'public', 'table-backgrounds', 'table-pyramid.png')

rng = random.Random(7)
GRID = 64
NOISE = [[rng.random() for _ in range(GRID)] for _ in range(GRID)]


def noise(x, y):
    xi, yi = math.floor(x), math.floor(y)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a = NOISE[yi % GRID][xi % GRID]
    b = NOISE[yi % GRID][(xi + 1) % GRID]
    c = NOISE[(yi + 1) % GRID][xi % GRID]
    d = NOISE[(yi + 1) % GRID][(xi + 1) % GRID]
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy


def scale(c, k):
    return (c[0] * k, c[1] * k, c[2] * k)


def blend(a, b, k):
    return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)


CORNERS = [(58, 58), (W - 58, 58), (58, H - 58), (W - 58, H - 58)]
MIDDLES = [(W // 2, 47), (W // 2, H - 47)]
POCKETS = [(x, y, 17, 22) for x, y in CORNERS] + [(x, y, 15, 20) for x, y in MIDDLES]
CORNER_MOUTH = 11.5     # half-width of the corner mouth at the cushion nose (balls: r = 9.6)
MIDDLE_MOUTH = 13.0
SIGHTS = [(L + k * (R - L) / 8, y) for k in (1, 2, 3, 5, 6, 7) for y in (RAIL / 2, H - RAIL / 2)] + \
         [(x, T + k * (B - T) / 4) for k in (1, 2, 3) for x in (RAIL / 2, W - RAIL / 2)]
HEAD_X = L + (R - L) / 4
SPOTS = [(HEAD_X, (T + B) / 2), ((L + R) / 2, (T + B) / 2), (L + 3 * (R - L) / 4, (T + B) / 2)]


def wood(x, y):
    edges = (x, W - 1 - x, y, H - 1 - y)
    e = min(edges)
    vertical = e in (edges[0], edges[1])
    along, perp = (y, x) if vertical else (x, y)
    g = 0.5 + 0.5 * math.sin(perp * 0.85 + 7.0 * noise(along / 95.0, perp / 7.0))
    fine = noise(along / 2.5, perp / 1.3)
    k = 0.74 + 0.3 * g + 0.14 * (fine - 0.5)
    k *= 1.06 - 0.12 * (x + y) / (W + H)
    if e < 3:
        k *= 1.25 - 0.08 * e
    if RAIL - e < 3:
        k *= 0.62 + 0.12 * (RAIL - e)
    return scale(WOOD, k)


def cloth_light(x, y):
    u = (x - (L + R) / 2) / ((R - L) / 2)
    v = (y - (T + B) / 2) / ((B - T) / 2)
    return 1.12 - 0.22 * u * u - 0.3 * v * v


def cloth(x, y, grain):
    k = cloth_light(x, y) * (1 + grain)
    nose = min(x - L, R - 1 - x, y - T, B - 1 - y)
    if nose < 5:
        k *= 0.8 + 0.04 * nose
    return scale(CLOTH, k)


def cushion(x, y, grain):
    d = max(L - x, x - (R - 1), T - y, y - (B - 1))
    span = L - RAIL
    f = 1 - d / span                      # 1 at the nose, 0 at the rail
    k = (0.62 + 0.42 * f) * cloth_light(min(max(x, L), R), min(max(y, T), B)) * (1 + grain)
    if d <= 1.5:
        k *= 1.3
    elif span - d < 3:
        k *= 0.55 + 0.12 * (span - d)
    return scale(CLOTH, k)


def corner_cut(x, y):
    """Bed corner trimmed diagonally where the corner mouth drops away."""
    xx = x if x < W / 2 else W - 1 - x
    yy = y if y < H / 2 else H - 1 - y
    return (xx - L) + (yy - T) < 9


def in_opening(x, y):
    """Pocket mouths cut through the cushion, with slightly flared jaws."""
    xx = x if x < W / 2 else W - 1 - x
    yy = y if y < H / 2 else H - 1 - y
    if xx < L and yy < T:
        return True                       # the drop behind the corner mouth
    if xx < L + 40 and yy < T + 40:
        return abs(xx - yy) < CORNER_MOUTH * 1.4142
    if yy < T and abs(x + 0.5 - W / 2) < MIDDLE_MOUTH + (T - yy) * 0.3:
        return True
    return False


def pocket(x, y, base, in_bed, on_rail):
    if in_bed:
        return base
    for px, py, hole, ring in POCKETS:
        dx, dy = x + 0.5 - px, y + 0.5 - py
        d = math.hypot(dx, dy)
        if d < hole + 0.5:
            k = d / hole
            mesh = math.sin((x + y) * 1.3) > 0.8 or math.sin((x - y) * 1.3) > 0.8
            col = (66, 52, 38) if mesh else (16, 12, 10)
            col = scale(col, 0.35 + 0.65 * k)
            if k > 0.86:
                col = (48, 32, 22)
            cov = min(1.0, hole + 0.5 - d)
            return blend(base, col, cov)
        if d < ring + 0.5 and on_rail:
            t = (d - hole) / (ring - hole)
            sh = 0.72 + 0.42 * math.sin(math.pi * t) + 0.25 * max(0.0, -(dx + dy) / (d * 1.4142))
            col = scale(BRASS, sh)
            cov = min(1.0, ring + 0.5 - d)
            return blend(base, col, cov)
        if ring <= d < ring + 4 and on_rail:
            return scale(base, 0.72 + 0.07 * (d - ring))
    return base


def overlays(x, y, col, in_bed):
    for sx, sy in SIGHTS:
        d = math.hypot(x + 0.5 - sx, y + 0.5 - sy)
        if d < 4.5:
            pearl = scale((238, 233, 220), 1.02 - 0.1 * d / 4)
            return blend(col, pearl, min(1.0, 4.5 - d))
    if in_bed:
        if abs(x + 0.5 - HEAD_X) < 0.75:
            col = blend(col, (235, 240, 232), 0.55)
        for sx, sy in SPOTS:
            d = math.hypot(x + 0.5 - sx, y + 0.5 - sy)
            if d < 2.6:
                col = blend(col, (240, 244, 236), min(1.0, 2.6 - d))
    return col


def corner_alpha(x, y):
    cr = CORNER_RADIUS
    cx = cr if x < cr else (W - cr if x >= W - cr else None)
    cy = cr if y < cr else (H - cr if y >= H - cr else None)
    if cx is None or cy is None:
        return 255
    d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
    return int(255 * max(0.0, min(1.0, cr + 0.5 - d)))


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else OUT
    data = bytearray(W * H * 4)
    for y in range(H):
        for x in range(W):
            in_bed = L <= x < R and T <= y < B
            inner = RAIL <= x < W - RAIL and RAIL <= y < H - RAIL
            grain = (rng.random() - 0.5) * 0.09
            if in_bed and corner_cut(x, y):
                col = (14, 11, 9)
            elif in_bed:
                col = cloth(x, y, grain)
            elif inner and in_opening(x, y):
                col = (14, 11, 9)                       # throat falling into the pocket
            elif inner:
                col = cushion(x, y, grain)
                if any(in_opening(x + dx, y + dy) for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2))):
                    col = scale(col, 0.62)              # jaw facing
            else:
                col = wood(x, y)
            col = pocket(x, y, col, in_bed, not inner)
            col = overlays(x, y, col, in_bed)
            o = (y * W + x) * 4
            data[o] = max(0, min(255, int(col[0])))
            data[o + 1] = max(0, min(255, int(col[1])))
            data[o + 2] = max(0, min(255, int(col[2])))
            data[o + 3] = corner_alpha(x, y)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W}x{H}', '-i', '-',
                    '-frames:v', '1', '-pix_fmt', 'rgba', out], input=bytes(data), check=True)
    if os.path.abspath(out) == os.path.abspath(OUT):
        shutil.copyfile(out, BUILD_COPY)
    print(f'wrote {out} ({os.path.getsize(out) // 1024} KiB)')


if __name__ == '__main__':
    main()
