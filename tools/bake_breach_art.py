#!/usr/bin/env python3
"""
Bake BREACH BOYZ side-view retro pixel art (`public/art/breach/`):
- 8 4-frame side-view animated character sheets (magenta chroma-key, valley-segmented,
  shared body scale, bottom-center ground alignment, 4x4 Bayer dither, 1px Brom-iron outline)
- 7 side-view contraption & prop sprites (same crisp pixel bake)
- 6 square 32x32 painted toybox ability icons (Bayer-dithered with Brom-iron bevel)
- 4 heavy-metal 256x144 parallax sky backdrops (Bayer-dithered)
- Optional 3x zoomed contact sheet (`scratch/breach_contact_sheet.png`) for visual QA
"""
import glob
import os
from collections import deque
from PIL import Image, ImageDraw, ImageEnhance

ART_DIR = "/home/esr/.gemini/antigravity/brain/2ef9b0db-8dd3-4492-8aa5-42298feff34c"
OUT_ROOT = "public/art/breach"

BAYER4 = (
    (0, 8, 2, 10),
    (12, 4, 14, 6),
    (3, 11, 1, 9),
    (15, 7, 13, 5),
)

# (artifact_prefix, output_name, frame_count, frame_px, preserve_purple)
UNIT_SHEETS: list[tuple[str, str, int, int, bool]] = [
    ("sheet_side_orc_boy", "side_orc_boy", 4, 24, False),
    ("sheet_side_orc_rokkit", "side_orc_rokkit", 4, 28, False),
    ("sheet_side_orc_nob_v2", "side_orc_nob", 4, 28, False),
    ("sheet_side_orc_drill_v2", "side_orc_drill", 4, 26, False),
    ("sheet_side_orc_squig", "side_orc_squig", 4, 26, False),
    ("sheet_side_orc_burna", "side_orc_burna", 4, 28, False),
    ("sheet_side_dir_trooper", "side_dir_trooper", 4, 26, False),
    ("sheet_side_dir_warden", "side_dir_warden", 4, 30, False),
    ("sheet_side_dir_walker", "side_dir_walker", 4, 44, False),
    ("sheet_side_void_maw", "side_void_maw", 4, 72, False),
]

# (artifact_prefix, output_name, width, height, preserve_purple)
PROP_SPECS: list[tuple[str, str, int, int, bool]] = [
    ("raw_breach_drop_pod", "drop_pod", 44, 44, False),
    ("raw_breach_reactor_core", "reactor_core", 48, 56, False),
    ("raw_breach_klona_vat", "klona_vat", 40, 48, False),
    ("raw_breach_tellyporta", "tellyporta", 36, 44, False),
    ("raw_breach_laser_turret", "laser_turret", 32, 32, False),
    ("raw_breach_loot_crate", "loot_crate", 24, 24, False),
    ("raw_breach_junk_heap", "junk_heap", 36, 28, False),
]

# (artifact_prefix, output_name)
ICON_SPECS: list[tuple[str, str]] = [
    ("raw_icon_rokkit", "icon_rokkit"),
    ("raw_icon_nob", "icon_nob"),
    ("raw_icon_junkpour", "icon_junkpour"),
    ("raw_icon_burna", "icon_burna"),
    ("raw_icon_drill", "icon_drill"),
    ("raw_icon_squig", "icon_squig"),
]

# (artifact_prefix, output_name)
BG_SPECS: list[tuple[str, str]] = [
    ("raw_bg_scrapyard", "bg_scrapyard"),
    ("raw_bg_foundry", "bg_foundry"),
    ("raw_bg_citadel", "bg_citadel"),
    ("raw_bg_void_maw", "bg_void_maw"),
]


def clamp_byte(v: float) -> int:
    if v <= 0:
        return 0
    if v >= 255:
        return 255
    return int(round(v))


def latest_artifact(prefix: str) -> str:
    matches = glob.glob(os.path.join(ART_DIR, f"{prefix}_*.jpg")) + glob.glob(
        os.path.join(ART_DIR, f"{prefix}_*.png")
    )
    if not matches:
        raise FileNotFoundError(f"Missing artifact matching {prefix}_*")
    matches.sort(key=os.path.getmtime)
    return matches[-1]


def remove_magenta_bg(im: Image.Image, preserve_purple: bool = False) -> Image.Image:
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()

    def is_outer_bg(r: int, g: int, b: int) -> bool:
        if preserve_purple:
            return r > 185 and b > 175 and g < 100 and (r - g) > 95 and (b - g) > 85
        return (r > 155 and b > 140 and g < 118 and (r - g) > 60 and (b - g) > 50) or (
            r > 200 and b > 190 and g < 150
        )

    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_outer_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_outer_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_outer_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r > 190 and b > 175 and g < 90 and (r - g) > 105 and (b - g) > 95:
                px[x, y] = (0, 0, 0, 0)
                continue
            if r > 130 and b > 120 and g < 105 and (r - g) > 36 and (b - g) > 30:
                touches_empty = any(
                    0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                )
                if touches_empty:
                    px[x, y] = (0, 0, 0, 0)
                elif not preserve_purple:
                    px[x, y] = (min(r, g + 20), g, min(b, g + 16), a)

    return im


def segment_horizontal_frames(im: Image.Image, n: int) -> list[Image.Image]:
    w, h = im.size
    px = im.load()
    col_counts = [0] * w
    for x in range(w):
        cnt = 0
        for y in range(h):
            if px[x, y][3] > 32:
                cnt += 1
        col_counts[x] = cnt

    spans: list[tuple[int, int]] = []
    in_span = False
    start = 0
    for x in range(w):
        if col_counts[x] >= 2 and not in_span:
            in_span = True
            start = x
        elif col_counts[x] < 2 and in_span:
            in_span = False
            spans.append((start, x))
    if in_span:
        spans.append((start, w))

    merged: list[tuple[int, int]] = []
    for sp in spans:
        if sp[1] - sp[0] < max(4, int(w * 0.012)):
            if merged and sp[0] - merged[-1][1] < int(w * 0.04):
                merged[-1] = (merged[-1][0], sp[1])
            continue
        if merged and sp[0] - merged[-1][1] < max(3, int(w * 0.012)):
            merged[-1] = (merged[-1][0], sp[1])
        else:
            merged.append(sp)
    spans = merged

    while len(spans) > n:
        best_i = 0
        best_gap = 10**9
        for i in range(len(spans) - 1):
            gap = spans[i + 1][0] - spans[i][1]
            if gap < best_gap:
                best_gap = gap
                best_i = i
        spans[best_i : best_i + 2] = [(spans[best_i][0], spans[best_i + 1][1])]

    while len(spans) < n and len(spans) > 0:
        widest_i = max(range(len(spans)), key=lambda i: spans[i][1] - spans[i][0])
        x0, x1 = spans[widest_i]
        margin = max(4, (x1 - x0) // 5)
        split_x = (x0 + x1) // 2
        if x1 - x0 > margin * 2:
            split_x = min(range(x0 + margin, x1 - margin), key=lambda x: col_counts[x])
        spans[widest_i : widest_i + 1] = [(x0, split_x), (split_x, x1)]

    if len(spans) != n:
        step = w // n
        spans = [(i * step, (i + 1) * step) for i in range(n)]

    frames: list[Image.Image] = []
    for x0, x1 in spans:
        sub = im.crop((x0, 0, x1, h))
        bb = sub.getbbox()
        if bb:
            sub = sub.crop(bb)
        frames.append(sub)
    return frames


def quantize_bayer(
    im: Image.Image,
    levels: int = 13,
    hard_alpha: bool = True,
    outline: bool = True,
) -> Image.Image:
    im = im.convert("RGBA")
    w, h = im.size
    src = im.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dst = out.load()

    solid = [[False] * w for _ in range(h)]
    step = 255.0 / levels
    dither_amp = 0.68 * step

    for y in range(h):
        row_b = BAYER4[y & 3]
        for x in range(w):
            r, g, b, a = src[x, y]
            if hard_alpha:
                if a < 105:
                    continue
                solid[y][x] = True
                na = 255
            else:
                if a <= 4:
                    continue
                na = a
            bayer = (row_b[x & 3] / 16.0 - 0.5) * dither_amp
            qr = clamp_byte(round(clamp_byte(r + bayer) / step) * step)
            qg = clamp_byte(round(clamp_byte(g + bayer) / step) * step)
            qb = clamp_byte(round(clamp_byte(b + bayer) / step) * step)
            dst[x, y] = (qr, qg, qb, na)

    if hard_alpha:
        for y in range(h):
            for x in range(w):
                if not solid[y][x]:
                    continue
                neighbors = sum(
                    1
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                    if 0 <= nx < w and 0 <= ny < h and solid[ny][nx]
                )
                if neighbors == 0:
                    solid[y][x] = False
                    dst[x, y] = (0, 0, 0, 0)

    if outline and hard_alpha:
        for y in range(h):
            for x in range(w):
                if solid[y][x]:
                    continue
                touches = (
                    (x > 0 and solid[y][x - 1])
                    or (x < w - 1 and solid[y][x + 1])
                    or (y > 0 and solid[y - 1][x])
                    or (y < h - 1 and solid[y + 1][x])
                )
                if touches:
                    dst[x, y] = (14, 15, 22, 255)

    return out


def bake_unit_sheet(prefix: str, out_name: str, count: int, frame_px: int, preserve_purple: bool) -> str:
    out_dir = os.path.join(OUT_ROOT, "sprites")
    os.makedirs(out_dir, exist_ok=True)
    src_path = latest_artifact(prefix)
    cleaned = remove_magenta_bg(Image.open(src_path), preserve_purple=preserve_purple)
    frames = segment_horizontal_frames(cleaned, count)

    max_dim = max(max(f.size[0], f.size[1]) for f in frames)
    inner = frame_px - 4
    scale = inner / max(1, max_dim)

    sheet = Image.new("RGBA", (frame_px * count, frame_px), (0, 0, 0, 0))
    sizes = []
    for idx, f in enumerate(frames):
        nw = max(6, int(round(f.size[0] * scale)))
        nh = max(6, int(round(f.size[1] * scale)))
        sizes.append(f"{nw}x{nh}")
        rs = f.resize((nw, nh), Image.LANCZOS)
        r, g, b, a = rs.split()
        rgb = ImageEnhance.Contrast(
            ImageEnhance.Sharpness(Image.merge("RGB", (r, g, b))).enhance(1.34)
        ).enhance(1.14)
        r2, g2, b2 = rgb.split()
        rs = Image.merge("RGBA", (r2, g2, b2, a))

        cell = Image.new("RGBA", (frame_px, frame_px), (0, 0, 0, 0))
        px_x = (frame_px - nw) // 2
        px_y = max(2, frame_px - 2 - nh)
        cell.paste(rs, (px_x, px_y))
        baked_cell = quantize_bayer(cell, levels=13, hard_alpha=True, outline=True)
        sheet.paste(baked_cell, (idx * frame_px, 0))

    out_path = os.path.join(out_dir, f"{out_name}.png")
    sheet.save(out_path, optimize=True)
    print(f"  baked sprite {out_path} ({frame_px * count}x{frame_px}, {count}f: {', '.join(sizes)})")
    return out_path


def bake_prop(prefix: str, out_name: str, tw: int, th: int, preserve_purple: bool) -> str:
    out_dir = os.path.join(OUT_ROOT, "props")
    os.makedirs(out_dir, exist_ok=True)
    src_path = latest_artifact(prefix)
    im = remove_magenta_bg(Image.open(src_path), preserve_purple=preserve_purple)
    bb = im.getbbox()
    if bb:
        im = im.crop(bb)
    inner_w = tw - 4
    inner_h = th - 4
    scale = min(inner_w / max(1, im.width), inner_h / max(1, im.height))
    nw = max(6, int(round(im.width * scale)))
    nh = max(6, int(round(im.height * scale)))
    rs = im.resize((nw, nh), Image.LANCZOS)
    r, g, b, a = rs.split()
    rgb = ImageEnhance.Contrast(
        ImageEnhance.Sharpness(Image.merge("RGB", (r, g, b))).enhance(1.32)
    ).enhance(1.12)
    r2, g2, b2 = rgb.split()
    rs = Image.merge("RGBA", (r2, g2, b2, a))

    canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    canvas.paste(rs, ((tw - nw) // 2, max(2, th - 2 - nh)))
    out_im = quantize_bayer(canvas, levels=13, hard_alpha=True, outline=True)
    out_path = os.path.join(out_dir, f"{out_name}.png")
    out_im.save(out_path, optimize=True)
    print(f"  baked prop   {out_path} ({tw}x{th})")
    return out_path


def bake_icon(prefix: str, out_name: str) -> str:
    out_dir = os.path.join(OUT_ROOT, "icons")
    os.makedirs(out_dir, exist_ok=True)
    src_path = latest_artifact(prefix)
    im = Image.open(src_path).convert("RGB")
    side = min(im.width, im.height)
    left = (im.width - side) // 2
    top = (im.height - side) // 2
    im = im.crop((left, top, left + side, top + side))
    im = im.resize((32, 32), Image.LANCZOS)
    im = ImageEnhance.Sharpness(im).enhance(1.4)
    im = ImageEnhance.Contrast(im).enhance(1.16)
    im = ImageEnhance.Color(im).enhance(1.14)
    out_im = quantize_bayer(im, levels=13, hard_alpha=False, outline=False).convert("RGB")
    # Crisp 1px Brom-iron bevel border
    draw = ImageDraw.Draw(out_im)
    draw.rectangle((0, 0, 31, 31), outline=(22, 18, 24))
    draw.line((1, 1, 30, 1), fill=(120, 102, 86))
    draw.line((1, 1, 1, 30), fill=(96, 80, 68))
    draw.line((1, 30, 30, 30), fill=(36, 28, 30))
    draw.line((30, 1, 30, 30), fill=(36, 28, 30))
    out_path = os.path.join(out_dir, f"{out_name}.png")
    out_im.save(out_path, optimize=True)
    print(f"  baked icon   {out_path} (32x32)")
    return out_path


def bake_backdrop(prefix: str, out_name: str) -> str:
    out_dir = os.path.join(OUT_ROOT, "bg")
    os.makedirs(out_dir, exist_ok=True)
    src_path = latest_artifact(prefix)
    im = Image.open(src_path).convert("RGB")
    # Center-crop to 16:9 before resizing to 256x144
    target_ratio = 256.0 / 144.0
    cur_ratio = im.width / max(1, im.height)
    if cur_ratio > target_ratio:
        nw = int(round(im.height * target_ratio))
        x0 = (im.width - nw) // 2
        im = im.crop((x0, 0, x0 + nw, im.height))
    else:
        nh = int(round(im.width / target_ratio))
        y0 = (im.height - nh) // 2
        im = im.crop((0, y0, im.width, y0 + nh))
    im = im.resize((256, 144), Image.LANCZOS)
    im = ImageEnhance.Sharpness(im).enhance(1.25)
    im = ImageEnhance.Contrast(im).enhance(1.1)
    im = ImageEnhance.Brightness(im).enhance(0.84)
    out_im = quantize_bayer(im, levels=14, hard_alpha=False, outline=False).convert("RGB")
    out_path = os.path.join(out_dir, f"{out_name}.png")
    out_im.save(out_path, optimize=True)
    print(f"  baked bg     {out_path} (256x144)")
    return out_path


def build_contact_sheet(
    sprite_paths: list[str], prop_paths: list[str], icon_paths: list[str], bg_paths: list[str]
) -> str:
    scratch_dir = os.path.join(ART_DIR, "scratch")
    os.makedirs(scratch_dir, exist_ok=True)
    scale = 3
    sheet = Image.new("RGB", (1120, 960), (26, 22, 30))
    draw = ImageDraw.Draw(sheet)

    # Column 1: Animated unit sheets @ 3x (Void Maw @ 2x)
    y = 14
    for p in sprite_paths:
        im = Image.open(p).convert("RGBA")
        s = 2 if im.height >= 64 else scale
        rs = im.resize((im.width * s, im.height * s), Image.NEAREST)
        draw.rectangle((12, y - 2, 16 + rs.width, y + rs.height + 2), fill=(42, 36, 48))
        sheet.paste(rs, (14, y), rs)
        draw.text((22 + rs.width, y + 4), os.path.basename(p), fill=(245, 220, 175))
        y += rs.height + 14

    # Column 2: Props + Icons @ 3x
    px_x = 590
    py = 14
    for p in prop_paths:
        im = Image.open(p).convert("RGBA")
        rs = im.resize((im.width * 2, im.height * 2), Image.NEAREST)
        draw.rectangle((px_x - 2, py - 2, px_x + rs.width + 2, py + rs.height + 2), fill=(42, 36, 48))
        sheet.paste(rs, (px_x, py), rs)
        draw.text((px_x + rs.width + 8, py + 8), os.path.basename(p), fill=(245, 220, 175))
        py += rs.height + 10

    # Icons row
    ix = px_x
    iy = py + 12
    for p in icon_paths:
        im = Image.open(p).convert("RGB")
        rs = im.resize((64, 64), Image.NEAREST)
        sheet.paste(rs, (ix, iy))
        ix += 72

    # Backdrops 2x2
    bx0 = px_x
    by0 = iy + 84
    for idx, p in enumerate(bg_paths):
        im = Image.open(p).convert("RGB")
        rs = im.resize((240, 135), Image.NEAREST)
        col = idx % 2
        row = idx // 2
        sheet.paste(rs, (bx0 + col * 252, by0 + row * 147))

    out_path = os.path.join(scratch_dir, "breach_contact_sheet.png")
    sheet.save(out_path)
    print(f"  contact sheet -> {out_path}")
    return out_path


def main() -> None:
    sprite_paths = [bake_unit_sheet(*spec) for spec in UNIT_SHEETS]
    prop_paths = [bake_prop(*spec) for spec in PROP_SPECS]
    icon_paths = [bake_icon(*spec) for spec in ICON_SPECS]
    bg_paths = [bake_backdrop(*spec) for spec in BG_SPECS]
    build_contact_sheet(sprite_paths, prop_paths, icon_paths, bg_paths)


if __name__ == "__main__":
    main()
