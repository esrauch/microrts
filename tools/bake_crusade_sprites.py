#!/usr/bin/env python3
"""
Auto-segment, chroma-key, baseline-align, and Bayer-dither animated RTS sprite
sheets from generated magenta-backed strips into crisp SC1-era retro pixel sheets
in `public/art/crusade/sprites/`.

Every output sheet has exact dimensions `(frame_count * frame_px, frame_px)` with
zero frame-to-frame jitter, shared scale across all frames, and 1px Brom-iron outlines.
"""
import glob
import os
from collections import deque
from PIL import Image, ImageEnhance

ART_DIR = "/home/esr/.gemini/antigravity/brain/2ef9b0db-8dd3-4492-8aa5-42298feff34c"
OUT_DIR = "public/art/crusade/sprites"

BAYER4 = (
    (0, 8, 2, 10),
    (12, 4, 14, 6),
    (3, 11, 1, 9),
    (15, 7, 13, 5),
)

# (artifact_prefix, output_name, frame_count, frame_px, preserve_purple, center_pivot)
SPRITE_SPECS: list[tuple[str, str, int, int, bool, bool]] = [
    ("sheet_hero_megaboss", "hero_megaboss", 4, 46, False, False),
    ("sheet_hero_kommando", "hero_kommando", 4, 38, True, False),
    ("sheet_hero_scrapmek", "hero_scrapmek", 4, 38, False, False),
    ("sheet_orc_choppa", "orc_choppa", 4, 30, False, False),
    ("sheet_orc_shoota", "orc_shoota", 4, 30, False, False),
    ("sheet_orc_burna", "orc_burna", 4, 30, False, False),
    ("sheet_orc_buggy_topdown", "orc_buggy", 4, 44, False, True),
    ("sheet_orc_meganob", "orc_meganob", 4, 38, False, False),
    ("sheet_orc_battlewagon_topdown", "orc_battlewagon", 4, 56, False, True),
    ("sheet_orc_grot_turret", "orc_grot_turret", 2, 32, False, False),
    ("sheet_dir_trooper", "dir_trooper", 4, 28, False, False),
    ("sheet_dir_warden", "dir_warden", 4, 34, False, False),
    ("sheet_dir_walker", "dir_walker", 4, 52, False, False),
    ("sheet_dir_drone", "dir_drone", 2, 28, False, False),
    ("sheet_void_brood", "void_brood", 4, 30, False, False),
    ("sheet_boss_void_maw", "boss_void_maw", 4, 84, False, False),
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
            # Strict bright neon magenta (#ff00ff) so dark/mid purple camo paint stays intact!
            return r > 185 and b > 175 and g < 100 and (r - g) > 95 and (b - g) > 85
        return (r > 160 and b > 145 and g < 115 and (r - g) > 65 and (b - g) > 55) or (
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

    # Clear interior bright magenta holes (between legs/weapons) & despill edge fringe
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r > 195 and b > 180 and g < 85 and (r - g) > 115 and (b - g) > 100:
                px[x, y] = (0, 0, 0, 0)
                continue
            if r > 130 and b > 120 and g < 100 and (r - g) > 38 and (b - g) > 32:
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

    # Build raw occupied spans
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

    # Merge tiny adjacent fragments (e.g. muzzle sparks / floating pixels) into nearest neighbor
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

    # If too many spans, merge closest gap until exact N spans
    while len(spans) > n:
        best_i = 0
        best_gap = 10**9
        for i in range(len(spans) - 1):
            gap = spans[i + 1][0] - spans[i][1]
            if gap < best_gap:
                best_gap = gap
                best_i = i
        spans[best_i : best_i + 2] = [(spans[best_i][0], spans[best_i + 1][1])]

    # If too few spans (two frames touched), split the widest span at its minimum column valley
    while len(spans) < n and len(spans) > 0:
        widest_i = max(range(len(spans)), key=lambda i: spans[i][1] - spans[i][0])
        x0, x1 = spans[widest_i]
        margin = max(4, (x1 - x0) // 5)
        split_x = (x0 + x1) // 2
        if x1 - x0 > margin * 2:
            split_x = min(range(x0 + margin, x1 - margin), key=lambda x: col_counts[x])
        spans[widest_i : widest_i + 1] = [(x0, split_x), (split_x, x1)]

    # Fallback if image was empty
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


def quantize_bayer_outline(im: Image.Image, levels: int = 13) -> Image.Image:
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
            if a < 105:
                continue
            solid[y][x] = True
            bayer = (row_b[x & 3] / 16.0 - 0.5) * dither_amp
            qr = clamp_byte(round(clamp_byte(r + bayer) / step) * step)
            qg = clamp_byte(round(clamp_byte(g + bayer) / step) * step)
            qb = clamp_byte(round(clamp_byte(b + bayer) / step) * step)
            dst[x, y] = (qr, qg, qb, 255)

    # Remove tiny 1-2px isolated dust specs before outlining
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


def bake_sheet(
    prefix: str,
    out_name: str,
    count: int,
    frame_px: int,
    preserve_purple: bool,
    center_pivot: bool = False,
) -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    src_path = latest_artifact(prefix)
    cleaned = remove_magenta_bg(Image.open(src_path), preserve_purple=preserve_purple)
    frames = segment_horizontal_frames(cleaned, count)

    # Shared scale across all frames so character body size stays rock-steady!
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
            ImageEnhance.Sharpness(Image.merge("RGB", (r, g, b))).enhance(1.32)
        ).enhance(1.12)
        r2, g2, b2 = rgb.split()
        rs = Image.merge("RGBA", (r2, g2, b2, a))

        cell = Image.new("RGBA", (frame_px, frame_px), (0, 0, 0, 0))
        px_x = (frame_px - nw) // 2
        # Top-down vehicles center on both axes so 16-dir rotation never wobbles!
        px_y = (frame_px - nh) // 2 if center_pivot else max(2, frame_px - 2 - nh)
        cell.paste(rs, (px_x, px_y))
        baked_cell = quantize_bayer_outline(cell, levels=13)
        sheet.paste(baked_cell, (idx * frame_px, 0))

    out_path = os.path.join(OUT_DIR, f"{out_name}.png")
    sheet.save(out_path, optimize=True)
    print(f"  baked {out_path} ({frame_px * count}x{frame_px}, {count}f: {', '.join(sizes)})")


def main() -> None:
    for prefix, out_name, count, frame_px, preserve_purple, center_pivot in SPRITE_SPECS:
        bake_sheet(prefix, out_name, count, frame_px, preserve_purple, center_pivot)


if __name__ == "__main__":
    main()
