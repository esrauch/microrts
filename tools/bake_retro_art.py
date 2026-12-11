#!/usr/bin/env python3
"""
Rebake painted structures, seamless terrain textures, and VFX flipbooks from
`public/art/` into 1:1 retro pixel-art resolution (`22 px/tile`) in `public/art/retro/`.

Applies Lanczos downsampling, mild crisp contrast pop, 4x4 Bayer ordered color
quantization, and (for static structures) hard alpha cutout + 1px dark silhouette
outlines so every asset matches the 22 px/tile retro framebuffer and unit sprites.
"""
import os
from PIL import Image, ImageEnhance

RETRO_TILE_PX = 22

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


def quantize_bayer(
    im: Image.Image,
    levels: int = 14,
    hard_alpha: bool = False,
    outline: bool = False,
    alpha_levels: int = 0,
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
            bayer = (row_b[x & 3] / 16.0 - 0.5) * dither_amp

            if hard_alpha:
                if a < 110:
                    continue
                na = 255
                solid[y][x] = True
            else:
                if a <= 4:
                    continue
                if alpha_levels > 0:
                    a_step = 255.0 / alpha_levels
                    a_dith = (row_b[x & 3] / 16.0 - 0.5) * 0.65 * a_step
                    na = clamp_byte(round(clamp_byte(a + a_dith) / a_step) * a_step)
                    if na <= 0:
                        continue
                else:
                    na = a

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
                    dst[x, y] = (14, 17, 24, 255)

    return out


def bake_one(
    src_path: str,
    dst_path: str,
    size: tuple[int, int],
    *,
    levels: int = 14,
    contrast: float = 1.08,
    sharpness: float = 1.25,
    hard_alpha: bool = False,
    outline: bool = False,
    alpha_levels: int = 0,
    rgb_only: bool = False,
) -> None:
    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    im = Image.open(src_path).convert("RGBA")
    im = im.resize(size, Image.LANCZOS)
    if sharpness != 1.0:
        im = ImageEnhance.Sharpness(im).enhance(sharpness)
    if contrast != 1.0:
        r, g, b, a = im.split()
        rgb = Image.merge("RGB", (r, g, b))
        rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
        r2, g2, b2 = rgb.split()
        im = Image.merge("RGBA", (r2, g2, b2, a))
    im = quantize_bayer(
        im,
        levels=levels,
        hard_alpha=hard_alpha,
        outline=outline,
        alpha_levels=alpha_levels,
    )
    if rgb_only:
        im = im.convert("RGB")
    im.save(dst_path, optimize=True)
    print(f"  baked {dst_path} ({size[0]}x{size[1]})")


def main() -> None:
    # 1. Painted 2.5D Structures -> exact 1:1 `tiles * 22 px` + crisp 1px dark pixel outline!
    struct_tiles = {
        "struct_prison_hq.png": 4.3,
        "struct_ally_hq.png": 4.1,
        "struct_bunker.png": 2.3,
        "struct_bunker_player.png": 2.3,
        "struct_factory.png": 3.1,
        "struct_starport.png": 3.1,
    }
    for name, tiles in struct_tiles.items():
        px = int(round(tiles * RETRO_TILE_PX))
        bake_one(
            f"public/art/{name}",
            f"public/art/retro/{name}",
            (px, px),
            levels=14,
            contrast=1.1,
            sharpness=1.35,
            hard_alpha=True,
            outline=True,
        )

    # 2. Seamless Terrain Tiles -> exact 1:1 22px/tile repeating patterns (6 tiles = 132px, lava 10.5 = 231px)!
    bake_one(
        "public/art/terrain_steel_deck.png",
        "public/art/retro/terrain_steel_deck.png",
        (132, 132),
        levels=14,
        contrast=1.12,
        sharpness=1.3,
        rgb_only=True,
    )
    bake_one(
        "public/art/terrain_volcanic_ash.png",
        "public/art/retro/terrain_volcanic_ash.png",
        (132, 132),
        levels=14,
        contrast=1.12,
        sharpness=1.3,
        rgb_only=True,
    )
    bake_one(
        "public/art/terrain_lava.png",
        "public/art/retro/terrain_lava.png",
        (231, 231),
        levels=12,
        contrast=1.14,
        sharpness=1.2,
        rgb_only=True,
    )

    # 3. VFX Flipbooks & Ground Decals -> crisp Metal Slug / SC1 pixel-art sheets!
    vfx_specs = [
        ("vfx_explosion_fire.png", (256, 128), 12, 10),
        ("vfx_nuke_blast.png", (320, 160), 12, 10),
        ("vfx_flamethrower.png", (256, 128), 12, 10),
        ("vfx_muzzle_and_hit.png", (128, 128), 12, 10),
        ("vfx_smoke_plume.png", (128, 128), 10, 8),
        ("vfx_crater_decal.png", (128, 128), 12, 8),
    ]
    for name, size, levels, a_levels in vfx_specs:
        bake_one(
            f"public/art/vfx/{name}",
            f"public/art/retro/vfx/{name}",
            size,
            levels=levels,
            contrast=1.12,
            sharpness=1.25,
            hard_alpha=False,
            outline=False,
            alpha_levels=a_levels,
        )

    print("Retro art rebake complete!")


if __name__ == "__main__":
    main()
