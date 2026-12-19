#!/usr/bin/env python3
"""
Bake IRON VANGUARD Heavy Metal (1981) 4-frame animated hero, boss, and arena prop
sprite sheets into public/art/raid/ using border + pure-#FF00FF flood-fill chroma-keying.
"""
from collections import deque
from pathlib import Path
from PIL import Image

ARTIFACT_DIR = Path("/home/esr/.gemini/antigravity/brain/2ef9b0db-8dd3-4492-8aa5-42298feff34c")
OUT_DIR = Path("/home/esr/Code/microrts/public/art/raid")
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

    # 2-pass gentle edge de-fringe for clean transparent silhouettes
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


def fit_centered(
    rgba: Image.Image,
    target_w: int,
    target_h: int,
    pad: int = 6,
    bottom_align: bool = True,
) -> Image.Image:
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
    oy = (target_h - pad - nh) if bottom_align else (target_h - nh) // 2
    out.paste(resized, (ox, oy), resized)
    return out


def bake_grid(
    src_name: str,
    out_name: str,
    cols: int,
    rows: int,
    cell_w: int,
    cell_h: int,
    bottom_align: bool = True,
) -> None:
    src = Image.open(ARTIFACT_DIR / src_name).convert("RGBA")
    sw, sh = src.size
    fw = sw / cols
    fh = sh / rows
    sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h), (0, 0, 0, 0))
    for r in range(rows):
        for c in range(cols):
            box = (
                int(round(c * fw)),
                int(round(r * fh)),
                int(round((c + 1) * fw)),
                int(round((r + 1) * fh)),
            )
            cell = key_cell_floodfill(src.crop(box))
            fitted = fit_centered(cell, cell_w, cell_h, pad=6, bottom_align=bottom_align)
            sheet.paste(fitted, (c * cell_w, r * cell_h), fitted)
    sheet.save(OUT_DIR / out_name, optimize=True)
    print(f"Baked {out_name}: {sheet.size}")


if __name__ == "__main__":
    bake_grid("grimgor_astra_spritesheet_v3_1797699356757.jpg", "raid_heroes_1.png", 4, 2, 128, 128)
    bake_grid("zoltar_vex9_spritesheet_1797699252426.jpg", "raid_heroes_2.png", 4, 2, 128, 128)
    bake_grid("boss_sprite_sheet_4x2_v2_1797699275890.jpg", "raid_bosses.png", 4, 2, 192, 192)
    bake_grid(
        "boss_spritesheet_pyrox_voidmaw_v2_1797721039232.jpg",
        "raid_bosses_2.png",
        4,
        2,
        192,
        192,
    )
    bake_grid(
        "archon_spritesheet_1797721020037.jpg",
        "raid_bosses_3.png",
        4,
        2,
        192,
        192,
    )
    bake_grid(
        "arena_props_spritesheet_1797699252952.jpg",
        "raid_props.png",
        4,
        2,
        128,
        128,
        bottom_align=False,
    )
