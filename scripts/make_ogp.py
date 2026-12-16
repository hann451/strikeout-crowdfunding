#!/usr/bin/env python3
"""Generate ogp.png (1200x630) for 100面ストラックアウト 疑似クラウドファンディング.

Uses only Pillow and local Noto CJK fonts (/usr/share/fonts/opentype/noto/).
No external assets or network access.
"""

from __future__ import annotations

import os
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WIDTH = 1200
HEIGHT = 630
FONT_DIR = Path("/usr/share/fonts/opentype/noto")
REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = REPO_ROOT / "ogp.png"

# Site palette (matches css/style.css)
BG_NAVY = (11, 17, 32)         # #0b1120
SURFACE_1 = (20, 30, 51)       # #141e33
SURFACE_2 = (28, 41, 68)       # #1c2944
PANEL_OFF = (14, 22, 40)       # dark unlit panel
PANEL_OFF_BORDER = (45, 62, 92)
PANEL_OFF_TEXT = (100, 116, 139)

ORANGE_1 = (255, 90, 54)       # #ff5a36
ORANGE_2 = (255, 146, 72)      # #ff9248
GOLD = (251, 191, 36)          # #fbbf24
GOLD_BG = (254, 243, 199)      # #fef3c7
GOLD_BORDER = (245, 158, 11)   # #f59e0b
GOLD_TEXT = (120, 53, 15)      # #78350f
WHITE = (248, 250, 252)        # #f8fafc
SLATE_200 = (203, 213, 225)    # #cbd5e1
SLATE_400 = (148, 163, 184)    # #94a3b8


def find_noto_font(bold: bool = True) -> tuple[str, int]:
    """Find local Noto CJK font under /usr/share/fonts/opentype/noto/, preferring Sans."""
    if bold:
        candidates = [
            "NotoSansCJK-Bold.ttc",
            "NotoSansCJKjp-Bold.otf",
            "NotoSansCJK-Regular.ttc",
            "NotoSerifCJK-Bold.ttc",
            "NotoSerifCJK-Regular.ttc",
        ]
    else:
        candidates = [
            "NotoSansCJK-Regular.ttc",
            "NotoSansCJKjp-Regular.otf",
            "NotoSansCJK-Bold.ttc",
            "NotoSerifCJK-Regular.ttc",
            "NotoSerifCJK-Bold.ttc",
        ]

    for name in candidates:
        p = FONT_DIR / name
        if p.is_file():
            return str(p), 0

    if FONT_DIR.is_dir():
        files = sorted(FONT_DIR.iterdir())
        sans = [f for f in files if f.is_file() and "sans" in f.name.lower()]
        others = [f for f in files if f.is_file() and f not in sans]
        for f in sans + others:
            return str(f), 0

    raise FileNotFoundError(f"No Noto CJK font found in {FONT_DIR}")


def load_font(size: int, bold: bool = True, mono: bool = False) -> ImageFont.FreeTypeFont:
    path, idx = find_noto_font(bold=bold)
    if mono and path.endswith(".ttc"):
        try:
            return ImageFont.truetype(path, size=size, index=5)
        except OSError:
            pass
    return ImageFont.truetype(path, size=size, index=idx)


def alpha_layer(img: Image.Image) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    return layer, ImageDraw.Draw(layer)


def draw_background(img: Image.Image) -> None:
    """Draw stadium dark navy background with orange/cyan radial spotlights and LED dot matrix."""
    glow, gd = alpha_layer(img)
    gd.ellipse((-180, -240, 760, 440), fill=(255, 90, 54, 46))
    gd.ellipse((620, 40, 1280, 620), fill=(255, 110, 54, 34))
    gd.ellipse((-100, 360, 560, 780), fill=(56, 189, 248, 22))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=64))
    img.alpha_composite(glow)

    # Subtle scoreboard LED dot-matrix texture
    dots, dd = alpha_layer(img)
    for y in range(12, HEIGHT, 18):
        for x in range(12, WIDTH, 18):
            dd.point((x, y), fill=(148, 163, 184, 18))
    img.alpha_composite(dots)

    # Outer stadium scoreboard bezel frame
    frame, fd = alpha_layer(img)
    fd.rounded_rectangle(
        (16, 16, WIDTH - 16, HEIGHT - 16),
        radius=20,
        outline=(255, 90, 54, 120),
        width=2,
    )
    fd.rounded_rectangle((40, 16, 460, 22), radius=3, fill=ORANGE_1 + (255,))
    fd.rounded_rectangle((468, 16, 560, 22), radius=3, fill=GOLD + (255,))
    img.alpha_composite(frame)


def draw_strikeout_grid(img: Image.Image) -> None:
    """Draw a 10x10 strikeout panel board on the right with randomly lit orange panels."""
    rng = random.Random(20261216)

    board_x = 698
    board_y = 114
    board_w = 434
    board_h = 468

    # Board container card
    card, cd = alpha_layer(img)
    cd.rounded_rectangle(
        (board_x, board_y, board_x + board_w, board_y + board_h),
        radius=16,
        fill=SURFACE_1 + (242,),
        outline=(255, 90, 54, 135),
        width=2,
    )
    img.alpha_composite(card)

    all_nums = list(range(1, 101))
    lit_set = set(rng.sample(all_nums, 47))

    # Board header (left-aligned so top-right diagonal ribbon stays clear)
    draw = ImageDraw.Draw(img)
    f_hdr = load_font(15, bold=True, mono=True)
    f_badge = load_font(14, bold=True)
    draw.text((board_x + 18, board_y + 16), "100-PANEL TARGET", font=f_hdr, fill=SLATE_200)

    # Hit counter pill right next to header title (left of ribbon)
    cnt_text = f"{len(lit_set)}/100 HIT"
    cb = draw.textbbox((0, 0), cnt_text, font=f_badge)
    cw = cb[2] - cb[0]
    pill_x1 = board_x + 184
    pill_y1 = board_y + 13
    pill_layer, pld = alpha_layer(img)
    pld.rounded_rectangle(
        (pill_x1, pill_y1, pill_x1 + cw + 18, pill_y1 + 24),
        radius=12,
        fill=(255, 90, 54, 52),
        outline=ORANGE_2 + (210,),
        width=1,
    )
    img.alpha_composite(pill_layer)
    draw = ImageDraw.Draw(img)
    draw.text((pill_x1 + 9, pill_y1 + 4 - cb[1]), cnt_text, font=f_badge, fill=GOLD)

    # 10x10 Grid geometry
    grid_top = board_y + 50
    cell = 35
    gap = 4
    grid_total = 10 * cell + 9 * gap  # 386px
    start_x = board_x + (board_w - grid_total) // 2

    # Soft orange glow behind lit cells
    glow_layer, gdraw = alpha_layer(img)
    for idx in range(100):
        num = idx + 1
        if num in lit_set:
            r = idx // 10
            c = idx % 10
            x0 = start_x + c * (cell + gap)
            y0 = grid_top + r * (cell + gap)
            gdraw.rounded_rectangle(
                (x0 - 2, y0 - 2, x0 + cell + 2, y0 + cell + 2),
                radius=6,
                fill=(255, 90, 54, 145),
            )
    glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(radius=5))
    img.alpha_composite(glow_layer)

    # Crisp panel cells
    cells_layer, cld = alpha_layer(img)
    f_num = load_font(13, bold=True, mono=True)
    for idx in range(100):
        num = idx + 1
        r = idx // 10
        c = idx % 10
        x0 = start_x + c * (cell + gap)
        y0 = grid_top + r * (cell + gap)
        x1 = x0 + cell
        y1 = y0 + cell

        if num in lit_set:
            cld.rounded_rectangle(
                (x0, y0, x1, y1),
                radius=5,
                fill=ORANGE_1 + (255,),
                outline=(255, 214, 180, 235),
                width=1,
            )
            cld.rounded_rectangle(
                (x0 + 2, y0 + 2, x1 - 2, y0 + cell // 2),
                radius=3,
                fill=ORANGE_2 + (145,),
            )
            txt_color = (255, 255, 255, 255)
        else:
            cld.rounded_rectangle(
                (x0, y0, x1, y1),
                radius=5,
                fill=PANEL_OFF + (255,),
                outline=PANEL_OFF_BORDER + (210,),
                width=1,
            )
            txt_color = PANEL_OFF_TEXT + (255,)

        label = str(num)
        tb = cld.textbbox((0, 0), label, font=f_num)
        lw = tb[2] - tb[0]
        lh = tb[3] - tb[1]
        tx = x0 + (cell - lw) // 2 - tb[0]
        ty = y0 + (cell - lh) // 2 - tb[1]
        cld.text((tx, ty), label, font=f_num, fill=txt_color)

    # Bottom mini progress strip inside board card
    bar_y = grid_top + grid_total + 12
    cld.rounded_rectangle((start_x, bar_y, start_x + grid_total, bar_y + 7), radius=3, fill=PANEL_OFF + (255,))
    cld.rounded_rectangle((start_x, bar_y, start_x + int(grid_total * 0.47), bar_y + 7), radius=3, fill=ORANGE_2 + (255,))
    img.alpha_composite(cells_layer)


def draw_left_content(img: Image.Image) -> None:
    """Draw main scoreboard typography, subhead, and prominent disclaimer block on left."""
    left_x = 56

    # Top pill badge: 疑似クラウドファンディング (proper translucent pill)
    f_sub_pill = load_font(23, bold=True)
    pill_layer, pld = alpha_layer(img)
    pill_text = "疑似クラウドファンディング"
    pb = pld.textbbox((0, 0), pill_text, font=f_sub_pill)
    pw = pb[2] - pb[0]
    ph = pb[3] - pb[1]
    pill_y = 64
    pill_h = ph + 24
    pill_w = pw + 56
    pld.rounded_rectangle(
        (left_x, pill_y, left_x + pill_w, pill_y + pill_h),
        radius=pill_h // 2,
        fill=(255, 90, 54, 48),
        outline=ORANGE_1 + (230,),
        width=2,
    )
    dot_cy = pill_y + pill_h // 2
    pld.ellipse((left_x + 18, dot_cy - 6, left_x + 30, dot_cy + 6), fill=GOLD + (255,))
    pld.text((left_x + 38, pill_y + (pill_h - ph) // 2 - pb[1]), pill_text, font=f_sub_pill, fill=(255, 224, 212, 255))
    img.alpha_composite(pill_layer)

    # Main headline without breaking "ストラックアウト" mid-word
    f_h1 = load_font(54, bold=True)
    f_h1_line2 = load_font(64, bold=True)
    line1 = "100面ストラックアウト"
    line2 = "を作りたい！"

    # Soft warm scoreboard glow behind headline
    text_glow, tgd = alpha_layer(img)
    tgd.text((left_x, 146), line1, font=f_h1, fill=(255, 90, 54, 145))
    tgd.text((left_x, 222), line2, font=f_h1_line2, fill=(255, 146, 72, 155))
    text_glow = text_glow.filter(ImageFilter.GaussianBlur(radius=9))
    img.alpha_composite(text_glow)

    draw = ImageDraw.Draw(img)
    draw.text((left_x + 3, 149), line1, font=f_h1, fill=(5, 8, 16))
    draw.text((left_x, 146), line1, font=f_h1, fill=WHITE)

    draw.text((left_x + 3, 225), line2, font=f_h1_line2, fill=(5, 8, 16))
    draw.text((left_x, 222), line2, font=f_h1_line2, fill=GOLD)

    # Underline LED bar (clearly below descenders)
    draw.rounded_rectangle((left_x, 314, left_x + 286, 320), radius=3, fill=ORANGE_1 + (255,))
    draw.rounded_rectangle((left_x + 294, 314, left_x + 368, 320), radius=3, fill=GOLD + (255,))

    # Sub-description line
    f_desc = load_font(21, bold=True)
    draw.text(
        (left_x, 340),
        "連打・フィーバー・倍率スロットで100面突破を目指すネタ企画",
        font=f_desc,
        fill=SLATE_200,
    )

    # Prominent high-contrast disclaimer card (safe against center/square crops)
    warn_y = 402
    warn_w = 598
    warn_h = 100
    draw.rounded_rectangle(
        (left_x, warn_y, left_x + warn_w, warn_y + warn_h),
        radius=14,
        fill=GOLD_BG + (255,),
        outline=GOLD_BORDER + (255,),
        width=4,
    )
    # Crisp inset orange accent bar
    draw.rounded_rectangle(
        (left_x + 14, warn_y + 14, left_x + 23, warn_y + warn_h - 14),
        radius=4,
        fill=ORANGE_1 + (255,),
    )

    f_warn_big = load_font(34, bold=True)
    f_warn_sub = load_font(17, bold=True)
    draw.text(
        (left_x + 38, warn_y + 13),
        "実際のお金は動きません",
        font=f_warn_big,
        fill=GOLD_TEXT,
    )
    draw.text(
        (left_x + 39, warn_y + 62),
        "※ジョーク用シミュレーションです（課金・決済・個人情報入力なし）",
        font=f_warn_sub,
        fill=(146, 64, 14),
    )

    # Bottom footer URL
    f_url = load_font(18, bold=False, mono=True)
    draw.text(
        (left_x, 538),
        "hann451.github.io/strikeout-crowdfunding/",
        font=f_url,
        fill=SLATE_400,
    )


def draw_diagonal_ribbon(img: Image.Image) -> None:
    """Burn a bold diagonal caution ribbon cleanly across the top-right corner."""
    rib_w = 680
    rib_h = 58
    ribbon = Image.new("RGBA", (rib_w, rib_h), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ribbon)

    rd.rectangle((0, 0, rib_w, rib_h), fill=GOLD + (250,))
    rd.rectangle((0, 0, rib_w, 5), fill=ORANGE_1 + (255,))
    rd.rectangle((0, rib_h - 5, rib_w, rib_h), fill=ORANGE_1 + (255,))

    f_rib = load_font(23, bold=True)
    rib_text = "実際のお金は動きません"
    tb = rd.textbbox((0, 0), rib_text, font=f_rib)
    tw = tb[2] - tb[0]
    th = tb[3] - tb[1]
    rd.text(
        ((rib_w - tw) // 2 - tb[0], (rib_h - th) // 2 - tb[1]),
        rib_text,
        font=f_rib,
        fill=BG_NAVY,
    )

    rotated = ribbon.rotate(-30, resample=Image.Resampling.BICUBIC, expand=True)

    # Drop shadow
    shadow = Image.new("RGBA", rotated.size, (0, 0, 0, 0))
    alpha = rotated.getchannel("A")
    shadow.paste((0, 0, 0, 145), mask=alpha)
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=5))

    # Align so both ends cleanly bleed past top and right canvas edges
    px = WIDTH - rotated.width + 150
    py = -84
    img.alpha_composite(shadow, (px, py + 4))
    img.alpha_composite(rotated, (px, py))


def generate_ogp(out_path: Path = OUT_PATH) -> Path:
    img = Image.new("RGBA", (WIDTH, HEIGHT), BG_NAVY + (255,))
    draw_background(img)
    draw_strikeout_grid(img)
    draw_left_content(img)
    draw_diagonal_ribbon(img)

    out_rgb = img.convert("RGB")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_rgb.save(out_path, format="PNG", optimize=True)
    return out_path


if __name__ == "__main__":
    result = generate_ogp()
    with Image.open(result) as check:
        print(f"Generated {result} ({check.size[0]}x{check.size[1]}, {os.path.getsize(result)} bytes)")
