#!/usr/bin/env python3
"""
Bake GET TO DA CHOPPAH bespoke Heavy Metal (1981) retro pixel-art assets
into public/art/choppah/ with clean flood-fill magenta chroma-keying and
black-screen VFX transparency.
"""
from collections import deque
from pathlib import Path
from PIL import Image

BRAIN = Path("/home/esr/.gemini/antigravity/brain/2ef9b0db-8dd3-4492-8aa5-42298feff34c")
OUT = Path("/home/esr/Code/microrts/public/art/choppah")
OUT.mkdir(parents=True, exist_ok=True)


def is_magenta(r: int, g: int, b: int) -> bool:
    return r > 155 and b > 155 and g < 125 and (r - g) > 55 and (b - g) > 55


def chroma_key_magenta_grid(
    src_path: Path,
    cols: int,
    rows: int,
    cell_px: int,
    out_path: Path,
    clear_interior: bool = True,
) -> Image.Image:
    img = Image.open(src_path).convert("RGBA")
    w, h = img.size
    cw = w / cols
    ch = h / rows

    out = Image.new("RGBA", (cols * cell_px, rows * cell_px), (0, 0, 0, 0))
    for ry in range(rows):
        for cx in range(cols):
            x0 = int(round(cx * cw))
            y0 = int(round(ry * ch))
            x1 = int(round((cx + 1) * cw))
            y1 = int(round((ry + 1) * ch))
            cell = img.crop((x0, y0, x1, y1))
            cell = cell.resize((cell_px, cell_px), Image.LANCZOS)
            px = cell.load()
            assert px is not None

            visited = [[False] * cell_px for _ in range(cell_px)]
            q: deque[tuple[int, int]] = deque()
            for bx in range(cell_px):
                q.append((bx, 0))
                q.append((bx, cell_px - 1))
            for by in range(cell_px):
                q.append((0, by))
                q.append((cell_px - 1, by))

            while q:
                x, y = q.popleft()
                if x < 0 or y < 0 or x >= cell_px or y >= cell_px or visited[y][x]:
                    continue
                visited[y][x] = True
                r, g, b, a = px[x, y]
                if is_magenta(r, g, b):
                    px[x, y] = (0, 0, 0, 0)
                    q.append((x + 1, y))
                    q.append((x - 1, y))
                    q.append((x, y + 1))
                    q.append((x, y - 1))

            if clear_interior:
                for y in range(cell_px):
                    for x in range(cell_px):
                        r, g, b, a = px[x, y]
                        if a == 0:
                            continue
                        if is_magenta(r, g, b):
                            px[x, y] = (0, 0, 0, 0)
                        elif r > 120 and b > 120 and g < 100 and (r - g) > 40 and (b - g) > 40:
                            px[x, y] = (int(r * 0.4), g, int(b * 0.4), int(a * 0.35))

            out.paste(cell, (cx * cell_px, ry * cell_px))
    out.save(out_path, optimize=True)
    print(f"Baked magenta grid -> {out_path} ({out.size})")
    return out


def chroma_key_black_vfx_grid(src_path: Path, cols: int, rows: int, cell_px: int, out_path: Path) -> None:
    img = Image.open(src_path).convert("RGBA")
    w, h = img.size
    cw = w / cols
    ch = h / rows

    out = Image.new("RGBA", (cols * cell_px, rows * cell_px), (0, 0, 0, 0))
    for ry in range(rows):
        for cx in range(cols):
            x0 = int(round(cx * cw))
            y0 = int(round(ry * ch))
            x1 = int(round((cx + 1) * cw))
            y1 = int(round((ry + 1) * ch))
            cell = img.crop((x0, y0, x1, y1)).resize((cell_px, cell_px), Image.LANCZOS)
            px = cell.load()
            assert px is not None
            for y in range(cell_px):
                for x in range(cell_px):
                    r, g, b, _ = px[x, y]
                    lum = max(r, g, b)
                    if lum < 18:
                        px[x, y] = (0, 0, 0, 0)
                    elif lum < 64:
                        alpha = int(((lum - 18) / 46.0) * 255)
                        px[x, y] = (r, g, b, alpha)
            out.paste(cell, (cx * cell_px, ry * cell_px))
    out.save(out_path, optimize=True)
    print(f"Baked black-key VFX grid -> {out_path} ({out.size})")


def bake_splash(src_path: Path, out_path: Path) -> None:
    img = Image.open(src_path).convert("RGB")
    img = img.resize((960, 540), Image.LANCZOS)
    img.save(out_path, optimize=True)
    print(f"Baked splash -> {out_path} ({img.size})")


def main() -> None:
    bake_splash(
        BRAIN / "space_orc_splash_1797649318911.jpg",
        OUT / "choppah_splash.png",
    )
    chroma_key_magenta_grid(
        BRAIN / "space_orc_berserker_spritesheet_v2_1797649337904.jpg",
        4,
        4,
        128,
        OUT / "choppah_berserker_anims.png",
    )
    chroma_key_magenta_grid(
        BRAIN / "iron_trooper_deaths_4x4_padded_1797649419791.jpg",
        4,
        4,
        128,
        OUT / "choppah_enemy_deaths.png",
    )
    chroma_key_magenta_grid(
        BRAIN / "battlefield_props_gunship_sheet_1797649319361.jpg",
        4,
        2,
        128,
        OUT / "choppah_props.png",
    )
    chroma_key_black_vfx_grid(
        BRAIN / "combat_vfx_sheet_4x2_1797649315566.jpg",
        4,
        2,
        128,
        OUT / "choppah_vfx.png",
    )
    bunkers_sheet = chroma_key_magenta_grid(
        BRAIN / "bunkers_hazards_spritesheet_v2_1797689531554.jpg",
        4,
        2,
        128,
        OUT / "choppah_bunkers_hazards.png",
        clear_interior=False,
    )
    # Also export standalone Rage Skull icon for the 5-Skull HUD!
    skull = bunkers_sheet.crop((3 * 128, 1 * 128, 4 * 128, 2 * 128)).resize((64, 64), Image.LANCZOS)
    skull.save(OUT / "rage_skull.png", optimize=True)
    print(f"Exported HUD rage skull -> {OUT / 'rage_skull.png'}")


if __name__ == "__main__":
    main()
