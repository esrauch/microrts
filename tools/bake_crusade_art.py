#!/usr/bin/env python3
"""
Bake Vallejo / Norem / Ken Kelly / Michael Whelan / Gerald Brom / Frank Frazetta
paintings into unified SC1-era retro pixel art (`public/art/crusade/`):
- 320x180 Title / Reincarnation Altar Splash (Bayer ordered dithered)
- 64x64 War-God & 3 Space Orc Hero Portraits (Bayer ordered dithered)
- Chroma-keyed, tight-cropped, 1px dark-outlined 22px/tile Space Orc Structures & Void-Maw Boss
"""
import glob
import os
from collections import deque
from PIL import Image, ImageEnhance

ART_DIR = "/home/esr/.gemini/antigravity/brain/2ef9b0db-8dd3-4492-8aa5-42298feff34c"
OUT_DIR = "public/art/crusade"

BAYER4 = (
    (0, 8, 2, 10),
    (12, 4, 14, 6),
    (3, 11, 1, 9),
    (15, 7, 13, 5),
)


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
        raise FileNotFoundError(f"Missing artifact for {prefix}")
    matches.sort(key=os.path.getmtime)
    return matches[-1]


def remove_magenta_bg(im: Image.Image) -> Image.Image:
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()

    def is_bg(r: int, g: int, b: int) -> bool:
        # Magenta chroma key (high R and B, low G) or very bright pinkish fringe
        return (r > 160 and b > 145 and g < 115 and (r - g) > 65 and (b - g) > 55) or (
            r > 200 and b > 190 and g < 150
        )

    visited = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_bg(r, g, b) and not visited[y][x]:
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Also clear interior pure-magenta holes (e.g. between iron totem struts) and despill pinkish fringe
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r > 170 and b > 155 and g < 85 and (r - g) > 95 and (b - g) > 85:
                px[x, y] = (0, 0, 0, 0)
                continue
            if r > 120 and b > 110 and g < 90 and (r - g) > 35 and (b - g) > 30:
                touches_empty = any(
                    0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
                )
                if touches_empty:
                    px[x, y] = (0, 0, 0, 0)
                else:
                    # Neutralize magenta tint into warm dark iron
                    avg = (r + b) // 2
                    px[x, y] = (min(r, g + 22), g, min(b, g + 18), a)

    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    return im


def quantize_bayer(
    im: Image.Image,
    levels: int = 14,
    hard_alpha: bool = False,
    outline: bool = False,
) -> Image.Image:
    im = im.convert("RGBA")
    w, h = im.size
    src = im.load()
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    dst = out.load()

    solid = [[False] * w for _ in range(h)]
    step = 255.0 / levels
    dither_amp = 0.72 * step

    for y in range(h):
        row_b = BAYER4[y & 3]
        for x in range(w):
            r, g, b, a = src[x, y]
            if hard_alpha:
                if a < 110:
                    continue
                na = 255
                solid[y][x] = True
            else:
                if a <= 4:
                    continue
                na = a
            bayer = (row_b[x & 3] / 16.0 - 0.5) * dither_amp
            qr = clamp_byte(round(clamp_byte(r + bayer) / step) * step)
            qg = clamp_byte(round(clamp_byte(g + bayer) / step) * step)
            qb = clamp_byte(round(clamp_byte(b + bayer) / step) * step)
            dst[x, y] = (qr, qg, qb, na)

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


def bake_plate(src_path: str, dst_name: str, size: tuple[int, int], levels: int = 14) -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    im = Image.open(src_path).convert("RGB")
    im = im.resize(size, Image.LANCZOS)
    im = ImageEnhance.Sharpness(im).enhance(1.3)
    im = ImageEnhance.Contrast(im).enhance(1.12)
    im = ImageEnhance.Color(im).enhance(1.08)
    im = quantize_bayer(im, levels=levels, hard_alpha=False, outline=False).convert("RGB")
    out_path = os.path.join(OUT_DIR, dst_name)
    im.save(out_path, optimize=True)
    print(f"  baked {out_path} ({size[0]}x{size[1]})")


def bake_sprite(src_path: str, dst_name: str, target_px: int) -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    im = remove_magenta_bg(Image.open(src_path))
    # Fit inside (target_px - 4) square preserving aspect ratio, centered in target_px canvas
    inner = target_px - 4
    w, h = im.size
    scale = min(inner / max(1, w), inner / max(1, h))
    nw, nh = max(8, int(round(w * scale))), max(8, int(round(h * scale)))
    im = im.resize((nw, nh), Image.LANCZOS)
    r, g, b, a = im.split()
    rgb = ImageEnhance.Contrast(ImageEnhance.Sharpness(Image.merge("RGB", (r, g, b))).enhance(1.3)).enhance(1.12)
    r2, g2, b2 = rgb.split()
    im = Image.merge("RGBA", (r2, g2, b2, a))
    canvas = Image.new("RGBA", (target_px, target_px), (0, 0, 0, 0))
    canvas.paste(im, ((target_px - nw) // 2, (target_px - nh) // 2))
    out_im = quantize_bayer(canvas, levels=13, hard_alpha=True, outline=True)
    out_path = os.path.join(OUT_DIR, dst_name)
    out_im.save(out_path, optimize=True)
    print(f"  baked {out_path} ({target_px}x{target_px})")


def bake_vfx_black_grid(
    src_path: str,
    dst_name: str,
    cols: int,
    rows: int,
    cell_px: int,
) -> None:
    """Slice a black-backed retro VFX grid, luminosity-key black to transparent,
    tight-center each effect, and Bayer-dither into a crisp pixel VFX sheet."""
    os.makedirs(OUT_DIR, exist_ok=True)
    raw = Image.open(src_path).convert("RGB")
    rw, rh = raw.size
    cw = rw / cols
    ch = rh / rows
    sheet = Image.new("RGBA", (cols * cell_px, rows * cell_px), (0, 0, 0, 0))

    for row in range(rows):
        for col in range(cols):
            sub = raw.crop(
                (int(round(col * cw)), int(round(row * ch)), int(round((col + 1) * cw)), int(round((row + 1) * ch)))
            )
            sw, sh = sub.size
            rgba = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
            spx = sub.load()
            dpx = rgba.load()
            for y in range(sh):
                for x in range(sw):
                    r, g, b = spx[x, y]
                    lum = max(r, g, b)
                    if lum < 24:
                        continue
                    # Crisp retro fire/energy alpha ramp (boosts RGB to remove dark black fringe)
                    a = min(255, int(round((lum - 20) * 1.45)))
                    if a < 45:
                        continue
                    boost = 255.0 / max(1, lum)
                    # Blend original color with un-premultiplied luminance so glow edges stay vivid
                    br = clamp_byte(r * (0.65 + 0.35 * min(1.8, boost)))
                    bg = clamp_byte(g * (0.65 + 0.35 * min(1.8, boost)))
                    bb = clamp_byte(b * (0.65 + 0.35 * min(1.8, boost)))
                    dpx[x, y] = (br, bg, bb, 255 if a > 125 else a)
            bb = rgba.getbbox()
            if bb:
                rgba = rgba.crop(bb)
            inner = cell_px - 2
            scale = min(inner / max(1, rgba.width), inner / max(1, rgba.height))
            nw = max(6, int(round(rgba.width * scale)))
            nh = max(6, int(round(rgba.height * scale)))
            rs = rgba.resize((nw, nh), Image.LANCZOS)
            cell = Image.new("RGBA", (cell_px, cell_px), (0, 0, 0, 0))
            cell.paste(rs, ((cell_px - nw) // 2, (cell_px - nh) // 2))
            # Crisp retro Bayer quantization without dark border around bright fire
            baked = quantize_bayer(cell, levels=13, hard_alpha=False, outline=False)
            sheet.paste(baked, (col * cell_px, row * cell_px))

    out_path = os.path.join(OUT_DIR, dst_name)
    sheet.save(out_path, optimize=True)
    print(f"  baked {out_path} ({cols * cell_px}x{rows * cell_px}, {cols}x{rows} @ {cell_px}px)")


def bake_biome_tile(src_path: str, dst_name: str, size: int = 128) -> None:
    out_dir = os.path.join(OUT_DIR, "biomes")
    os.makedirs(out_dir, exist_ok=True)
    im = Image.open(src_path).convert("RGB")
    im = im.resize((size, size), Image.LANCZOS)
    im = ImageEnhance.Sharpness(im).enhance(1.25)
    im = ImageEnhance.Contrast(im).enhance(1.08)
    # Darken slightly so vivid unit silhouettes pop cleanly on phone screens
    im = ImageEnhance.Brightness(im).enhance(0.84)
    im = quantize_bayer(im, levels=12, hard_alpha=False, outline=False).convert("RGB")
    out_path = os.path.join(out_dir, dst_name)
    im.save(out_path, optimize=True)
    print(f"  baked {out_path} ({size}x{size})")


def main() -> None:
    bake_plate(latest_artifact("raw_splash"), "crusade_splash.png", (320, 180), levels=15)
    bake_plate(latest_artifact("raw_portrait_wargod"), "portrait_wargod.png", (64, 64), levels=14)
    bake_plate(latest_artifact("raw_portrait_megaboss"), "portrait_megaboss.png", (64, 64), levels=14)
    bake_plate(latest_artifact("raw_portrait_kommando"), "portrait_kommando.png", (64, 64), levels=14)
    bake_plate(latest_artifact("raw_portrait_scrapmek"), "portrait_scrapmek.png", (64, 64), levels=14)

    bake_sprite(latest_artifact("raw_struct_orc_camp"), "struct_orc_camp.png", 92)
    bake_sprite(latest_artifact("raw_struct_orc_outpost"), "struct_orc_outpost.png", 66)
    bake_sprite(latest_artifact("raw_boss_void_maw"), "boss_void_maw.png", 84)

    # New M1b Orc Base Pads & Scrap Node
    bake_sprite(latest_artifact("raw_pad_empty"), "pad_empty.png", 52)
    bake_sprite(latest_artifact("raw_pad_boyz_hut"), "pad_boyz_hut.png", 60)
    bake_sprite(latest_artifact("raw_pad_mek_shop"), "pad_mek_shop.png", 64)
    bake_sprite(latest_artifact("raw_pad_waaagh_totem"), "pad_waaagh_totem.png", 56)
    bake_sprite(latest_artifact("raw_pad_scrap_turret"), "pad_scrap_turret.png", 52)
    bake_sprite(latest_artifact("raw_node_scrap"), "node_scrap.png", 54)

    # New M1b Iron Directorate & Void Structures
    bake_sprite(latest_artifact("raw_struct_dir_bunker"), "struct_dir_bunker.png", 64)
    bake_sprite(latest_artifact("raw_struct_dir_sensor"), "struct_dir_sensor.png", 50)
    bake_sprite(latest_artifact("raw_struct_dir_citadel"), "struct_dir_citadel.png", 104)
    bake_sprite(latest_artifact("raw_struct_void_nest"), "struct_void_nest.png", 68)

    # New M1b 3 Planetary Biome Tilesets
    bake_biome_tile(latest_artifact("raw_biome_volcanic"), "biome_volcanic_ground.png", 128)
    bake_biome_tile(latest_artifact("raw_biome_foundry"), "biome_foundry_deck.png", 128)
    bake_biome_tile(latest_artifact("raw_biome_void_crater"), "biome_void_crater.png", 128)

    # Retro Pixel Attack, Projectile, Slash & Shockwave Ring VFX Sheets
    bake_vfx_black_grid(latest_artifact("raw_vfx_projectiles"), "vfx_projectiles.png", 4, 2, 32)
    bake_vfx_black_grid(latest_artifact("raw_vfx_rings"), "vfx_rings.png", 2, 2, 64)


if __name__ == "__main__":
    main()
