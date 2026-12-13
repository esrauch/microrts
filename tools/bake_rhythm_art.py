#!/usr/bin/env python3
"""
Retro Neo Geo / Metal Slug Pixel-Art Baker for Space Orc Rhythm Commander.
Processes generated high-res sprite strips, biome lanes, horizons, and props into
crisp 1:1 pixel-art PNGs under `public/art/rhythm/` with:
- Clean #FF00FF magenta chroma-keying + edge magenta despill (zero pink halos!)
- Connected-column auto-slicing & bottom-foot alignment (zero frame-to-frame jitter!)
- Hard binary alpha + uniform 1px dark silhouette outline
- Vibrant adaptive retro palette quantization
"""
from pathlib import Path
from PIL import Image, ImageEnhance

ARTIFACT_DIR = Path(
    "/home/esr/.gemini/antigravity/brain/2ef9b0db-8dd3-4492-8aa5-42298feff34c"
)
OUT_DIR = Path("public/art/rhythm")
OUT_DIR.mkdir(parents=True, exist_ok=True)


def is_magenta(r: int, g: int, b: int) -> bool:
    """Detect pure magenta (#FF00FF) including JPEG compression artifacts."""
    return r > 150 and b > 150 and g < min(r, b) - 52


def chroma_key_and_despill(img: Image.Image) -> Image.Image:
    """Remove magenta background cleanly and despill magenta fringe on edge pixels."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    assert px is not None

    # Pass 1: hard magenta removal
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if is_magenta(r, g, b):
                px[x, y] = (0, 0, 0, 0)

    # Pass 2: remove isolated 1px magenta-tinted fringe touching transparent pixels
    to_clear = []
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            touches_bg = False
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                        touches_bg = True
                        break
                if touches_bg:
                    break
            if touches_bg:
                # Aggressive magenta fringe cleanup on silhouette rim
                if r > 120 and b > 120 and g < min(r, b) - 24:
                    to_clear.append((x, y))
                elif r > 90 and b > 90 and g < min(r, b) - 16:
                    # Despill pink tint toward dark outline color
                    nr = min(r, g + 10)
                    nb = min(b, g + 10)
                    px[x, y] = (int(nr * 0.45), int(g * 0.45), int(nb * 0.45), 255)
    for x, y in to_clear:
        px[x, y] = (0, 0, 0, 0)
    return rgba


def find_frame_x_ranges(rgba: Image.Image, expected_frames: int) -> list[tuple[int, int]]:
    """Find horizontal spans for N frames by locating exact low-density vertical valleys."""
    w, h = rgba.size
    px = rgba.load()
    assert px is not None

    col_counts = [0] * w
    for x in range(w):
        c = 0
        for y in range(h):
            if px[x, y][3] > 0:
                c += 1
        col_counts[x] = c

    # Find expected_frames - 1 cut points near k * w / expected_frames at minimum pixel density
    cuts = [0]
    step = w / expected_frames
    search_r = max(12, int(step * 0.24))
    for k in range(1, expected_frames):
        ideal = int(round(k * step))
        lo = max(cuts[-1] + 16, ideal - search_r)
        hi = min(w - 16, ideal + search_r)

        # Find widest contiguous zero-column valley inside [lo, hi], else lowest-density column
        best_val = min(col_counts[lo : hi + 1])
        best_x = ideal
        if best_val <= 2:
            # Prefer the middle of the widest near-zero valley closest to ideal
            runs: list[tuple[int, int]] = []
            in_run = False
            rs = lo
            for x in range(lo, hi + 1):
                if col_counts[x] <= best_val + 1 and not in_run:
                    in_run = True
                    rs = x
                elif col_counts[x] > best_val + 1 and in_run:
                    in_run = False
                    runs.append((rs, x - 1))
            if in_run:
                runs.append((rs, hi))
            if runs:
                # Score by valley width minus small distance penalty from ideal
                best_run = max(
                    runs,
                    key=lambda r: (r[1] - r[0]) - abs((r[0] + r[1]) * 0.5 - ideal) * 0.15,
                )
                best_x = (best_run[0] + best_run[1]) // 2
        else:
            best_x = min(
                range(lo, hi + 1),
                key=lambda x: (col_counts[x], abs(x - ideal)),
            )
        cuts.append(best_x)
    cuts.append(w)

    return [(cuts[i], cuts[i + 1]) for i in range(expected_frames)]


def strip_edge_bleed_islands(slice_img: Image.Image) -> Image.Image:
    """Remove tiny detached opaque specks clipped from an adjacent frame along left/right edges."""
    w, h = slice_img.size
    px = slice_img.load()
    assert px is not None
    visited = bytearray(w * h)
    components: list[tuple[list[tuple[int, int]], int, int]] = []
    total_opaque = 0

    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0 or visited[y * w + x]:
                continue
            stack = [(x, y)]
            visited[y * w + x] = 1
            pts: list[tuple[int, int]] = []
            min_x = x
            max_x = x
            while stack:
                cx, cy = stack.pop()
                pts.append((cx, cy))
                if cx < min_x:
                    min_x = cx
                if cx > max_x:
                    max_x = cx
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny * w + nx] and px[nx, ny][3] > 0:
                        visited[ny * w + nx] = 1
                        stack.append((nx, ny))
            total_opaque += len(pts)
            components.append((pts, min_x, max_x))

    if total_opaque == 0:
        return slice_img

    edge_margin = max(6, int(w * 0.04))
    for pts, min_x, max_x in components:
        frac = len(pts) / total_opaque
        touches_cut_edge = min_x <= edge_margin or max_x >= w - 1 - edge_margin
        if touches_cut_edge and frac < 0.045:
            for cx, cy in pts:
                px[cx, cy] = (0, 0, 0, 0)
    return slice_img


def quantize_opaque_colors(rgba: Image.Image, colors: int = 44) -> Image.Image:
    """Quantize RGB cleanly while preserving binary alpha (zero alpha bleeding)."""
    w, h = rgba.size
    rgb = Image.new("RGB", (w, h), (16, 18, 24))
    rgb.paste(rgba, mask=rgba.split()[3])
    q_rgb = rgb.quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.NONE).convert("RGB")
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sp = rgba.load()
    qp = q_rgb.load()
    op = out.load()
    assert sp is not None and qp is not None and op is not None
    for y in range(h):
        for x in range(w):
            if sp[x, y][3] >= 128:
                r, g, b = qp[x, y]
                op[x, y] = (r, g, b, 255)
    return out


def add_pixel_outline(rgba: Image.Image, outline_rgb: tuple[int, int, int] = (14, 15, 20)) -> Image.Image:
    """Add crisp 1px dark retro arcade outline around opaque pixels."""
    w, h = rgba.size
    out = rgba.copy()
    sp = rgba.load()
    op = out.load()
    assert sp is not None and op is not None
    for y in range(h):
        for x in range(w):
            if sp[x, y][3] > 0:
                continue
            has_neighbor = False
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and sp[nx, ny][3] > 0:
                    has_neighbor = True
                    break
            if has_neighbor:
                op[x, y] = (*outline_rgb, 255)
    return out


def extract_frames_by_components(rgba: Image.Image, expected_frames: int) -> list[Image.Image]:
    """Separate N non-touching sprite figures via 2D connected components (handles X-overhangs cleanly)."""
    w, h = rgba.size
    px = rgba.load()
    assert px is not None
    visited = bytearray(w * h)
    comps: list[tuple[list[tuple[int, int]], float, float]] = []

    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0 or visited[y * w + x]:
                continue
            stack = [(x, y)]
            visited[y * w + x] = 1
            pts: list[tuple[int, int]] = []
            sx = 0
            sy = 0
            while stack:
                cx, cy = stack.pop()
                pts.append((cx, cy))
                sx += cx
                sy += cy
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny * w + nx] and px[nx, ny][3] > 0:
                        visited[ny * w + nx] = 1
                        stack.append((nx, ny))
            comps.append((pts, sx / len(pts), sy / len(pts)))

    # Top N largest components are the N main sprite bodies, sorted left-to-right
    comps.sort(key=lambda c: len(c[0]), reverse=True)
    mains = sorted(comps[:expected_frames], key=lambda c: c[1])
    extras = comps[expected_frames:]

    buckets: list[list[tuple[int, int]]] = [list(m[0]) for m in mains]
    for pts, cx, cy in extras:
        best_i = min(range(len(mains)), key=lambda i: (mains[i][1] - cx) ** 2 + (mains[i][2] - cy) ** 2)
        buckets[best_i].extend(pts)

    crops: list[Image.Image] = []
    for pts in buckets:
        if not pts:
            crops.append(Image.new("RGBA", (8, 8), (0, 0, 0, 0)))
            continue
        min_x = min(p[0] for p in pts)
        max_x = max(p[0] for p in pts)
        min_y = min(p[1] for p in pts)
        max_y = max(p[1] for p in pts)
        crop = Image.new("RGBA", (max_x - min_x + 1, max_y - min_y + 1), (0, 0, 0, 0))
        cp = crop.load()
        assert cp is not None
        for x, y in pts:
            cp[x - min_x, y - min_y] = px[x, y]
        crops.append(crop)
    return crops


def bake_sprite_strip(
    src_name: str,
    out_name: str,
    num_frames: int,
    frame_size: int,
    colors: int = 44,
    bottom_pad: int = 2,
    use_components: bool = False,
) -> None:
    src = Image.open(ARTIFACT_DIR / src_name)
    keyed = chroma_key_and_despill(src)

    # Crop each frame's tight bounding box first to normalize scale across all frames
    crops: list[Image.Image] = []
    max_dim = 1
    if use_components:
        crops = extract_frames_by_components(keyed, num_frames)
        for tight in crops:
            max_dim = max(max_dim, tight.width, tight.height)
    else:
        x_ranges = find_frame_x_ranges(keyed, num_frames)
        for x0, x1 in x_ranges:
            slice_img = strip_edge_bleed_islands(keyed.crop((x0, 0, x1, keyed.height)))
            bbox = slice_img.getbbox()
            if not bbox:
                crops.append(Image.new("RGBA", (frame_size, frame_size), (0, 0, 0, 0)))
                continue
            tight = slice_img.crop(bbox)
            crops.append(tight)
            max_dim = max(max_dim, tight.width, tight.height)

    # Fit largest frame inside (frame_size - 4) so 1px outline never clips
    usable = frame_size - 4
    scale = usable / max(1, max_dim)

    sheet = Image.new("RGBA", (frame_size * num_frames, frame_size), (0, 0, 0, 0))
    for i, tight in enumerate(crops):
        nw = max(1, round(tight.width * scale))
        nh = max(1, round(tight.height * scale))
        resized = tight.resize((nw, nh), Image.LANCZOS)
        # Hard binary alpha threshold before outline
        rp = resized.load()
        assert rp is not None
        for y in range(nh):
            for x in range(nw):
                r, g, b, a = rp[x, y]
                if a < 140 or is_magenta(r, g, b):
                    rp[x, y] = (0, 0, 0, 0)
                else:
                    # Extra magenta despill on downscaled edge pixels
                    if r > 130 and b > 130 and g < min(r, b) - 35:
                        rp[x, y] = (0, 0, 0, 0)
                    else:
                        rp[x, y] = (r, g, b, 255)

        cell = Image.new("RGBA", (frame_size, frame_size), (0, 0, 0, 0))
        ox = (frame_size - nw) // 2
        oy = max(2, frame_size - bottom_pad - nh)
        cell.paste(resized, (ox, oy), resized)
        cell = add_pixel_outline(cell)
        sheet.paste(cell, (i * frame_size, 0))

    sheet = quantize_opaque_colors(sheet, colors=colors)
    out_path = OUT_DIR / f"{out_name}.png"
    sheet.save(out_path, optimize=True)
    print(f"  baked {out_path} ({sheet.width}x{sheet.height}, {num_frames} frames @ {frame_size}px)")


def bake_biome(src_name: str, out_name: str, size: int = 224, colors: int = 48) -> None:
    src = Image.open(ARTIFACT_DIR / src_name).convert("RGB")
    resized = src.resize((size, size), Image.LANCZOS)
    # Cross-fade top/bottom 12px seam gently so vertical scrolling is 100% seamless!
    seam = 12
    px = resized.load()
    assert px is not None
    orig = resized.copy().load()
    assert orig is not None
    for y in range(seam):
        t = y / seam  # 0 at top edge -> 1 at seam interior
        for x in range(size):
            r1, g1, b1 = orig[x, y]
            r2, g2, b2 = orig[x, size - seam + y]
            w_top = 0.5 + 0.5 * t
            w_bot = 1.0 - w_top
            px[x, y] = (
                int(r1 * w_top + r2 * w_bot),
                int(g1 * w_top + g2 * w_bot),
                int(b1 * w_top + b2 * w_bot),
            )
    quant = resized.quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG).convert("RGB")
    out_path = OUT_DIR / f"{out_name}.png"
    quant.save(out_path, optimize=True)
    print(f"  baked {out_path} ({quant.width}x{quant.height})")


def bake_tier1_plate(
    src_name: str,
    out_name: str,
    width: int,
    height: int,
    colors: int = 72,
) -> None:
    """Bake Tier 1 Frazetta/Bell/Kelly/Jusko x Cowabunga key art & portraits into high-bit pixel art."""
    src = Image.open(ARTIFACT_DIR / src_name).convert("RGB")
    # Center-crop to target aspect ratio before Lanczos downscale
    sw, sh = src.size
    target_ar = width / height
    src_ar = sw / sh
    if src_ar > target_ar:
        nw = int(round(sh * target_ar))
        x0 = (sw - nw) // 2
        src = src.crop((x0, 0, x0 + nw, sh))
    elif src_ar < target_ar:
        nh = int(round(sw / target_ar))
        y0 = (sh - nh) // 2
        src = src.crop((0, y0, sw, y0 + nh))
    resized = src.resize((width, height), Image.LANCZOS)
    resized = ImageEnhance.Contrast(resized).enhance(1.08)
    resized = ImageEnhance.Sharpness(resized).enhance(1.25)
    quant = resized.quantize(colors=colors, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG).convert("RGB")
    out_path = OUT_DIR / f"{out_name}.png"
    quant.save(out_path, optimize=True)
    print(f"  baked Tier 1 {out_path} ({quant.width}x{quant.height}, {colors} colors)")


def bake_horizons(src_name: str, width: int = 224, height: int = 56) -> None:
    src = Image.open(ARTIFACT_DIR / src_name).convert("RGB")
    w, h = src.size
    band_h = h // 3
    for idx, name in enumerate(("horizon_s1", "horizon_s2", "horizon_s3")):
        crop = src.crop((0, idx * band_h, w, (idx + 1) * band_h))
        resized = crop.resize((width, height), Image.LANCZOS)
        quant = resized.quantize(colors=44, method=Image.MEDIANCUT, dither=Image.FLOYDSTEINBERG).convert("RGB")
        out_path = OUT_DIR / f"{name}.png"
        quant.save(out_path, optimize=True)
        print(f"  baked {out_path} ({quant.width}x{quant.height})")


def main() -> None:
    print("Baking Metal Slug 3/4 Rhythm Commander sprites & biomes...")
    bake_sprite_strip("rhythm_orc_boss_1797117028683.jpg", "orc_boss", 4, 58, colors=48, use_components=True)
    bake_sprite_strip("rhythm_orc_drummer_1797117038485.jpg", "orc_drummer", 4, 54, colors=48)
    bake_sprite_strip("rhythm_orc_raider_1797117051110.jpg", "orc_raider", 3, 46, colors=42)
    bake_sprite_strip("rhythm_orc_gunner_1797117061517.jpg", "orc_gunner", 2, 52, colors=44)
    bake_sprite_strip("rhythm_rival_boss_1797117018365.jpg", "rival_boss", 3, 108, colors=52)
    bake_sprite_strip("rhythm_rival_bunker_1797117028509.jpg", "rival_bunker", 2, 68, colors=46)
    bake_sprite_strip("rhythm_rival_trooper_v2_1797117095672.jpg", "rival_trooper", 2, 46, colors=40)
    bake_sprite_strip("rhythm_orc_cell_1797117055278.jpg", "orc_cell", 2, 62, colors=44)
    bake_sprite_strip("rhythm_rival_searchlight_1797117074484.jpg", "rival_searchlight", 2, 54, colors=40)
    bake_sprite_strip("rhythm_props_1797117016179.jpg", "props", 4, 46, colors=48)

    bake_biome("rhythm_biome_s1_trench_1797117019228.jpg", "biome_s1_trench", 224, colors=52)
    bake_biome("rhythm_biome_s2_foundry_1797117034687.jpg", "biome_s2_foundry", 224, colors=52)
    bake_biome("rhythm_biome_s3_altar_1797117043956.jpg", "biome_s3_altar", 224, colors=52)

    bake_horizons("rhythm_horizons_1797117034254.jpg", 224, 56)

    # Tier 1 Painted Masters -> High-Bit Arcade Pixel Art Overlays & Portraits
    bake_tier1_plate("rhythm_splash_warband_pixel_1797122822604.jpg", "splash_warband", 256, 144, colors=80)
    bake_tier1_plate("rhythm_splash_victory_pixel_1797122864232.jpg", "splash_victory", 256, 144, colors=80)
    bake_tier1_plate("rhythm_portrait_ironjaw_1797122761327.jpg", "portrait_ironjaw", 64, 64, colors=64)
    bake_tier1_plate("rhythm_portrait_stalker_1797122780099.jpg", "portrait_stalker", 64, 64, colors=64)
    bake_tier1_plate("rhythm_portrait_voltgrip_1797122798189.jpg", "portrait_voltgrip", 64, 64, colors=64)
    bake_tier1_plate("rhythm_portrait_sovereign_1797122809128.jpg", "portrait_sovereign", 64, 64, colors=64)
    print("Done!")


if __name__ == "__main__":
    main()
