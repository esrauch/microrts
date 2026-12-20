#!/usr/bin/env python3
"""
Bake CHOPPA BLITZ bespoke hazards & War-God altar 4x1 pixel-art sheet into public/art/blitz/.
"""
from collections import deque
from pathlib import Path
from PIL import Image

ARTIFACT_DIR = Path("/home/esr/.gemini/antigravity/brain/2ef9b0db-8dd3-4492-8aa5-42298feff34c")
OUT_DIR = Path("/home/esr/Code/microrts/public/art/blitz")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def is_bg_magenta(r: int, g: int, b: int) -> bool:
    return r >= 165 and b >= 155 and g <= 115 and (r - g) >= 75 and (b - g) >= 65


def is_pure_bg_magenta(r: int, g: int, b: int) -> bool:
    return r >= 220 and b >= 210 and g <= 60


def key_cell_floodfill(cell: Image.Image) -> Image.Image:
    rgba = cell.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            on_edge = x == 0 or x == w - 1 or y == 0 or y == h - 1
            if (on_edge and is_bg_magenta(r, g, b)) or is_pure_bg_magenta(r, g, b):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_bg_magenta(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    for _ in range(2):
        to_clear: list[tuple[int, int]] = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_alpha = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        touches_alpha = True
                        break
                if touches_alpha and r > 145 and b > 135 and g < 120 and (r - g) > 45:
                    to_clear.append((x, y))
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    return rgba


def fit_centered(rgba: Image.Image, target_w: int, target_h: int, pad: int = 6) -> Image.Image:
    bbox = rgba.getbbox()
    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    if not bbox:
        return out
    crop = rgba.crop(bbox)
    cw, ch = crop.size
    avail_w = target_w - pad * 2
    avail_h = target_h - pad * 2
    scale = min(avail_w / max(1, cw), avail_h / max(1, ch))
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crop.resize((nw, nh), Image.LANCZOS)
    ox = (target_w - nw) // 2
    oy = (target_h - nh) // 2
    out.paste(resized, (ox, oy), resized)
    return out


def bake_strip(src_name: str, out_name: str, cols: int, cell_w: int, cell_h: int) -> None:
    src = Image.open(ARTIFACT_DIR / src_name).convert("RGBA")
    sw, sh = src.size
    fw = sw / cols
    sheet = Image.new("RGBA", (cols * cell_w, cell_h), (0, 0, 0, 0))
    for c in range(cols):
        box = (int(round(c * fw)), 0, int(round((c + 1) * fw)), sh)
        cell = key_cell_floodfill(src.crop(box))
        fitted = fit_centered(cell, cell_w, cell_h, pad=6)
        sheet.paste(fitted, (c * cell_w, 0), fitted)
    sheet.save(OUT_DIR / out_name, optimize=True)
    print(f"Baked {out_name}: {sheet.size}")


if __name__ == "__main__":
    bake_strip("sci_fantasy_props_4x1_spritesheet_1797730112109.jpg", "blitz_hazards.png", 4, 128, 128)
