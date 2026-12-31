#!/usr/bin/env python3
"""Render the four Button Kings screenshots with Pillow.

The scenes come from tools/dump-screenshot-states.mjs, which simulates the
headline shot of each scene through the real game physics. This renderer
mirrors the canvas broadcast layout in game/src/broadcast-arena-renderer.js
(same bands, same sheet mapping) so the screenshots show the arena the game
actually draws. They are Pillow renders of engine state, not browser
captures.

Usage: python3 tools/render-screenshots.py /tmp/screenshot-states.json screenshots/
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 1280, 720
SHEET_LEFT, SHEET_RIGHT = 36, 1244
WORLD_LEFT, WORLD_RIGHT = -12.6, 3.4
CENTRE_Y = 360
PX = (SHEET_RIGHT - SHEET_LEFT) / (WORLD_RIGHT - WORLD_LEFT)
ICE = (182, 538)
NAVY = (11, 30, 58)
NAVY_DEEP = (7, 20, 42)
GOLD = (245, 185, 33)
RED = (217, 43, 43)
YELLOW = (245, 185, 33)
HOUSE_BLUE = (29, 95, 196)
INK = (16, 35, 63)
TEAM = {"red": RED, "yellow": YELLOW}
FONT_DIR = "/usr/share/fonts/truetype/liberation"
FONTS = {}


def font(size, bold=True, italic=False):
    key = (size, bold, italic)
    if key not in FONTS:
        name = "LiberationSans"
        if bold and italic:
            name += "-BoldItalic"
        elif bold:
            name += "-Bold"
        elif italic:
            name += "-Italic"
        else:
            name += "-Regular"
        FONTS[key] = ImageFont.truetype(f"{FONT_DIR}/{name}.ttf", size)
    return FONTS[key]


def fit_font(draw, text, max_width, size, bold=True, italic=False):
    while size > 10 and draw.textlength(text, font=font(size, bold, italic)) > max_width:
        size -= 1
    return font(size, bold, italic)


def w2p(x, y):
    return (SHEET_LEFT + (x - WORLD_LEFT) * PX, CENTRE_Y + y * PX)


def text(draw, xy, s, size=16, fill=(255, 255, 255), bold=True, anchor="la", italic=False):
    draw.text(xy, s, font=font(size, bold, italic), fill=fill, anchor=anchor)


def draw_crowd(draw, rng):
    shirts = [(232, 227, 216), (201, 79, 79), (79, 122, 201), (232, 184, 75),
              (122, 201, 79), (155, 109, 214), (232, 232, 232), (58, 58, 74)]
    for (y0, y1) in [(82, 150), (570, 622)]:
        for row in range(4):
            y = y0 + 14 + row * ((y1 - y0 - 20) / 3)
            shade = 0.75 + row * 0.09
            for x in range(10, W, 17):
                jx = x + rng.uniform(-4, 4)
                jy = y + rng.uniform(-3, 3)
                c = shirts[rng.randrange(len(shirts))]
                c = tuple(int(v * shade) for v in c)
                draw.ellipse([jx - 5, jy - 2, jx + 5, jy + 9], fill=c)
                draw.ellipse([jx - 3.4, jy - 9, jx + 3.4, jy - 2.5], fill=(232, 195, 154))
    # Fan banners in the top tier.
    for (x, label, colour) in [(150, "GO RED!", RED), (1030, "YELLOW ARMY", (185, 126, 6))]:
        draw.rectangle([x, 96, x + 150, 126], fill=(244, 236, 216), outline=colour, width=3)
        text(draw, (x + 75, 111), label, 20, colour, anchor="mm")


BOARD_ADS = [
    ("BUTTON KINGS", NAVY, (255, 255, 255)),
    ("SWEEP HARD!", RED, (255, 255, 255)),
    ("GRANITE & GLORY", GOLD, INK),
    ("ICE-COLD COLA", HOUSE_BLUE, (255, 255, 255)),
    ("HAMMER TIME", (18, 58, 109), GOLD),
    ("DRAW WEIGHT", (255, 255, 255), RED),
    ("HOUSE PARTY", (14, 122, 95), (255, 255, 255)),
    ("PEBBLE POWER", (91, 46, 166), (255, 255, 255)),
]


def draw_boards(draw, y0, offset):
    panel_w = W / 4
    for i in range(4):
        label, bg, fg = BOARD_ADS[(i + offset) % len(BOARD_ADS)]
        x0 = i * panel_w
        draw.rectangle([x0, y0, x0 + panel_w, y0 + 32], fill=bg)
        draw.rectangle([x0, y0, x0 + panel_w, y0 + 4], fill=tuple(min(255, v + 40) for v in bg))
        f = fit_font(draw, label, panel_w - 30, 21)
        draw.text((x0 + panel_w / 2, y0 + 17), label, font=f, fill=fg, anchor="mm")


def draw_ice(draw, rng):
    top, bottom = ICE
    for y in range(top, bottom):
        t = (y - top) / (bottom - top)
        c = tuple(int(a + (b - a) * t) for a, b in zip((238, 246, 253), (211, 231, 247)))
        draw.line([0, y, W, y], fill=c)
    for _ in range(1500):
        x, y = rng.uniform(0, W), rng.uniform(top, bottom)
        draw.rectangle([x, y, x + 2, y + 2], fill=(150, 185, 220))
    for i in range(7):
        cx, cy = 240 + i * 140, 300 + (i % 3) * 70
        draw.ellipse([cx - 150, cy - 26, cx + 150, cy + 26], outline=(185, 212, 238), width=6)
    # Side and centre lines.
    for y in (top + 3, bottom - 3):
        draw.line([0, y, W, y], fill=(120, 165, 215), width=3)
    draw.line([0, CENTRE_Y, W, CENTRE_Y], fill=(160, 195, 230), width=2)
    # Painted arena logo under the ice at centre sheet.
    draw.ellipse([185, CENTRE_Y - 78, 475, CENTRE_Y + 78], outline=(150, 190, 228), width=5)
    draw.ellipse([205, CENTRE_Y - 60, 455, CENTRE_Y + 60], outline=(175, 205, 238), width=3)
    text(draw, (330, CENTRE_Y - 26), "BUTTON", 34, (140, 180, 222), anchor="ma")
    text(draw, (330, CENTRE_Y + 12), "KINGS", 34, (140, 180, 222), anchor="ma")
    # House rings: 12ft blue, 8ft white, 4ft red, button.
    tee_x, _ = w2p(0, 0)
    for radius_m, colour in [(1.83, HOUSE_BLUE), (1.22, (255, 255, 255)),
                             (0.61, RED), (0.2, (255, 255, 255))]:
        r = radius_m * PX
        draw.ellipse([tee_x - r, CENTRE_Y - r, tee_x + r, CENTRE_Y + r], fill=colour)
    r = 1.83 * PX
    draw.ellipse([tee_x - r, CENTRE_Y - r, tee_x + r, CENTRE_Y + r], outline=(90, 120, 160), width=2)
    draw.ellipse([tee_x - 7, CENTRE_Y - 7, tee_x + 7, CENTRE_Y + 7], fill=NAVY)
    # Hog line, tee line, back line, hack.
    hog_x, _ = w2p(-6.4, 0)
    back_x, _ = w2p(1.83, 0)
    hack_x, _ = w2p(-11.0, 0)
    draw.rectangle([hog_x - 3, top, hog_x + 3, bottom], fill=RED)
    draw.rectangle([tee_x - 1.5, top, tee_x + 1.5, bottom], fill=(110, 135, 165))
    draw.rectangle([back_x - 1.5, top, back_x + 1.5, bottom], fill=(110, 135, 165))
    draw.rectangle([hack_x - 26, CENTRE_Y - 34, hack_x - 14, CENTRE_Y - 8], fill=(51, 71, 95))
    draw.rectangle([hack_x - 26, CENTRE_Y + 8, hack_x - 14, CENTRE_Y + 34], fill=(51, 71, 95))
    # Labels in quiet ice along the bottom edge.
    label_fill = (70, 95, 130)
    text(draw, (hog_x, bottom - 8), "HOG LINE", 15, label_fill, anchor="mb")
    text(draw, (back_x + 36, top + 8), "BACK LINE", 15, label_fill, anchor="ma")
    text(draw, (hack_x, bottom - 8), "THE HACK", 15, label_fill, anchor="mb")
    text(draw, (tee_x - 175, top + 8), "HOUSE", 15, (70, 95, 130), anchor="ma")


def draw_trail(img, trail):
    if not trail or len(trail) < 2:
        return
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    points = []
    last = None
    for p in trail:
        pt = w2p(p["x"], p["y"])
        if last is None or math.hypot(pt[0] - last[0], pt[1] - last[1]) > 14:
            points.append((pt, p.get("sweeping", False)))
            last = pt
    for i in range(1, len(points)):
        (ax, ay), _ = points[i - 1]
        (bx, by), sweeping = points[i]
        if not sweeping:
            continue
        fade = i / len(points)
        d.line([ax, ay, bx, by], fill=(95, 170, 240, int(85 + fade * 95)), width=30)
    img.paste(Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB"), (0, 0))
    d = ImageDraw.Draw(img)
    for i in range(1, len(points)):
        (ax, ay), _ = points[i - 1]
        (bx, by), sweeping = points[i]
        if not sweeping:
            continue
        dx, dy = bx - ax, by - ay
        length = math.hypot(dx, dy) or 1
        nx, ny = -dy / length * 13, dx / length * 13
        fade = i / len(points)
        d.line([bx - nx, by - ny, bx + nx, by + ny], fill=(70, 135, 205), width=3)


def draw_predicted(draw, path, team="red"):
    points = []
    last = None
    for p in path:
        pt = w2p(p["x"], p["y"])
        if last is None or math.hypot(pt[0] - last[0], pt[1] - last[1]) > 26:
            points.append(pt)
            last = pt
    for (x, y) in points[:-1]:
        draw.ellipse([x - 3.6, y - 3.6, x + 3.6, y + 3.6], fill=(40, 70, 110))
    if points:
        x, y = points[-1]
        for a in range(0, 360, 24):
            draw.arc([x - 17, y - 17, x + 17, y + 17], a, a + 13, fill=TEAM[team], width=3)


def draw_stone(draw, stone, highlight=False):
    x, y = w2p(stone["x"], stone["y"])
    r = 16
    draw.ellipse([x - r + 3, y - r * 0.82 + 6, x + r + 3, y + r * 0.82 + 6], fill=(150, 175, 205))
    for rr, shade in [(r, (119, 135, 154)), (r - 3, (160, 172, 188)),
                      (r - 6, (195, 205, 216)), (r - 9, (228, 234, 240))]:
        draw.ellipse([x - rr - 2, y - rr - 3, x + rr - 2, y + rr - 3], fill=shade)
    draw.ellipse([x - r, y - r, x + r, y + r], outline=(70, 90, 115), width=2)
    tr = r * 0.66
    draw.ellipse([x - tr, y - tr, x + tr, y + tr], fill=TEAM[stone["team"]])
    angle = stone.get("angle", 0)
    hx, hy = math.cos(angle) * r * 0.52, math.sin(angle) * r * 0.52
    draw.line([x - hx, y - hy, x + hx, y + hy], fill=(20, 32, 55), width=6)
    draw.ellipse([x - 9, y - 11, x - 2, y - 4], fill=(255, 255, 255))
    if highlight:
        draw.ellipse([x - r - 5, y - r - 5, x + r + 5, y + r + 5], outline=(255, 255, 255), width=3)


def draw_curler(draw, x, y, team, brush_dx, brush_dy):
    """Stylised curler standing at feet (x, y), brush reaching to the ice."""
    colour = TEAM[team]
    # Legs and shoes.
    draw.line([x, y - 26, x - 11, y], fill=(34, 52, 79), width=7)
    draw.line([x, y - 26, x + 13, y - 2], fill=(34, 52, 79), width=7)
    draw.rectangle([x - 18, y - 3, x - 3, y + 2], fill=(16, 28, 48))
    draw.rectangle([x + 7, y - 5, x + 22, y], fill=(16, 28, 48))
    # Torso leaning toward the brush.
    lean = 7 if brush_dx > 0 else 2
    draw.line([x, y - 26, x + lean, y - 52], fill=colour, width=15)
    draw.line([x, y - 30, x + lean, y - 52], fill=tuple(min(255, v + 35) for v in colour), width=6)
    # Head and cap.
    hx, hy = x + lean + 2, y - 62
    draw.ellipse([hx - 9, hy - 9, hx + 9, hy + 9], fill=(232, 195, 154))
    draw.pieslice([hx - 9, hy - 11, hx + 9, hy + 7], 180, 360, fill=colour)
    draw.rectangle([hx + 2, hy - 6, hx + 15, hy - 3], fill=colour)
    # Arms and brush shaft down to the brush head on the ice.
    brush_x, brush_y = x + brush_dx, y + brush_dy
    draw.line([x + 16, y - 34, brush_x, brush_y], fill=(138, 90, 51), width=4)
    draw.line([x + 5, y - 48, x + 16, y - 34], fill=colour, width=6)
    draw.rectangle([brush_x - 13, brush_y - 3, brush_x + 13, brush_y + 4], fill=(240, 208, 96))
    for i in range(-11, 12, 4):
        draw.line([brush_x + i, brush_y + 4, brush_x + i, brush_y + 8], fill=(200, 170, 70), width=2)


def draw_impact(draw, impact):
    x, y = w2p(impact["x"], impact["y"])
    for a in range(0, 360, 30):
        rad = math.radians(a)
        r1, r2 = 22, 54 if a % 60 == 0 else 42
        draw.line([x + math.cos(rad) * r1, y + math.sin(rad) * r1,
                   x + math.cos(rad) * r2, y + math.sin(rad) * r2], fill=GOLD, width=5)
    draw.ellipse([x - 9, y - 9, x + 9, y + 9], fill=(255, 240, 190))


def panel(draw, x, y, w, h):
    draw.rounded_rectangle([x, y, x + w, y + h], 9, fill=(10, 26, 52), outline=(150, 115, 40), width=2)


def draw_top_bar(draw, scene):
    for y in range(78):
        t = y / 78
        c = tuple(int(a + (b - a) * t) for a, b in zip((18, 41, 79), NAVY_DEEP))
        draw.line([0, y, W, y], fill=c)
    draw.rectangle([0, 78, W, 82], fill=GOLD)
    text(draw, (26, 8), "BUTTON KINGS", 37, (255, 255, 255))
    text(draw, (28, 50), "CHAMPIONSHIP CURLING", 15, GOLD)
    text(draw, (640, 8), f"END {scene['endNumber']} / 8", 34, (255, 255, 255), anchor="ma")
    text(draw, (640, 50), f"HAMMER: {scene['hammer'].upper()}", 17, TEAM[scene["hammer"]], anchor="ma")
    text(draw, (1010, 10), f"RED {scene['totals']['red']}", 40, RED, anchor="ra")
    text(draw, (1052, 10), "–", 40, (255, 255, 255), anchor="ma")
    text(draw, (1254, 10), f"{scene['totals']['yellow']} YEL", 40, YELLOW, anchor="ra")
    counting = scene["counting"]
    line = (f"{counting['team'].upper()} counting {counting['points']}   ·   "
            f"stones left  RED {scene['stonesLeft']['red']} · YEL {scene['stonesLeft']['yellow']}")
    f = fit_font(draw, line, 430, 16)
    draw.text((1254, 56), line, font=f, fill=(207, 226, 245), anchor="ra")


def draw_bottom(draw, scene):
    draw.rectangle([0, 622, W, H], fill=NAVY_DEEP)
    text(draw, (26, 629), "LIVE", 15, GOLD)
    f = fit_font(draw, scene["ticker"], 1140, 17, bold=False, italic=True)
    draw.text((76, 628), scene["ticker"], font=f, fill=(234, 243, 253))
    y, h = 652, 62
    # Per-end scoreboard.
    x, w = 20, 520
    panel(draw, x, y, w, h)
    label_w, cell_w = 62, (w - 62 - 52) / 8
    for e in range(8):
        text(draw, (x + label_w + cell_w * e + cell_w / 2, y + 4), str(e + 1),
             13, (157, 185, 217), anchor="ma")
    text(draw, (x + w - 26, y + 4), "TOT", 13, (157, 185, 217), anchor="ma")
    for row, team in enumerate(["red", "yellow"]):
        row_y = y + 24 + row * 20
        text(draw, (x + 12, row_y), "RED" if team == "red" else "YEL", 15, TEAM[team])
        if scene["hammer"] == team:
            draw.ellipse([x + 46, row_y + 1, x + 60, row_y + 15], fill=GOLD)
            text(draw, (x + 53, row_y + 1), "H", 11, NAVY_DEEP, anchor="ma")
        for e in range(8):
            scores = scene["scoresByEnd"]
            current = e == scene["endNumber"] - 1 and e >= len(scores)
            value = str(scores[e][team]) if e < len(scores) else ("·" if current else "–")
            colour = GOLD if current else (234, 243, 253)
            text(draw, (x + label_w + cell_w * e + cell_w / 2, row_y), value, 16, colour, anchor="ma")
        text(draw, (x + w - 26, row_y - 2), str(scene["totals"][team]), 19, (255, 255, 255), anchor="ma")
    # Shot-call panel.
    x, w = 556, 380
    panel(draw, x, y, w, h)
    call = scene["shotCall"]
    text(draw, (x + 14, y + 5), "SHOT CALL", 12, (157, 185, 217))
    f = fit_font(draw, call["headline"], 238, 24)
    draw.text((x + 14, y + 20), call["headline"], font=f, fill=(255, 255, 255))
    f = fit_font(draw, call["detail"], 238, 14, bold=False)
    draw.text((x + 14, y + 47), call["detail"], font=f, fill=(207, 226, 245))
    meter_x = x + w - 118
    text(draw, (meter_x, y + 5), "WEIGHT", 11, (157, 185, 217))
    draw.rectangle([meter_x, y + 22, meter_x + 104, y + 34], fill=(34, 54, 90))
    draw.rectangle([meter_x, y + 22, meter_x + 104 * call["weight01"], y + 34], fill=GOLD)
    text(draw, (meter_x, y + 40), call["spinLabel"], 13, (207, 226, 245), bold=False)
    # Crowd meter, stats and ice report.
    x, w = 952, 308
    panel(draw, x, y, w, h)
    text(draw, (x + 14, y + 5), "CROWD", 12, (157, 185, 217))
    draw.rectangle([x + 14, y + 21, x + 164, y + 32], fill=(34, 54, 90))
    crowd_colour = RED if scene["crowd"] > 70 else GOLD
    draw.rectangle([x + 14, y + 21, x + 164 + 0, y + 32], fill=(34, 54, 90))
    draw.rectangle([x + 14, y + 21, x + 14 + 150 * scene["crowd"] / 100, y + 32], fill=crowd_colour)
    stats = scene["stats"]
    text(draw, (x + 14, y + 40),
         f"take-outs {stats['takeouts']} · shot stones {stats['shotStones']}",
         13, (207, 226, 245), bold=False)
    text(draw, (x + 196, y + 5), "ICE", 12, (157, 185, 217))
    text(draw, (x + 196, y + 19), scene["ice"]["name"], 16, (255, 255, 255))
    f = fit_font(draw, scene["ice"]["note"], 104, 12, bold=False)
    draw.text((x + 196, y + 42), scene["ice"]["note"], font=f, fill=(207, 226, 245))


def draw_callout(draw, label):
    f = font(34)
    w = draw.textlength(label, font=f) + 56
    x = (W - w) / 2
    draw.rounded_rectangle([x, 196, x + w, 250], 12, fill=NAVY_DEEP, outline=GOLD, width=3)
    draw.text((W / 2, 223), label, font=f, fill=(255, 255, 255), anchor="mm")


def draw_overlay(img, overlay):
    dim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(dim)
    d.rectangle([0, 82, W, 622], fill=(5, 14, 30, 150))
    img.paste(Image.alpha_composite(img.convert("RGBA"), dim).convert("RGB"), (0, 0))
    draw = ImageDraw.Draw(img)
    x, y, w, h = (W - 640) / 2, 210, 640, 300
    panel(draw, x, y, w, h)
    # Gold star above the title.
    cx, cy, r_out, r_in = W / 2, y + 44, 26, 11
    star = []
    for i in range(10):
        r = r_out if i % 2 == 0 else r_in
        a = -math.pi / 2 + i * math.pi / 5
        star.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    draw.polygon(star, fill=GOLD, outline=(160, 115, 10))
    f = fit_font(draw, overlay["title"], w - 60, 38)
    draw.text((W / 2, y + 82), overlay["title"], font=f, fill=GOLD, anchor="ma")
    for i, line in enumerate(overlay["lines"]):
        f = fit_font(draw, line, w - 80, 20, bold=False)
        draw.text((W / 2, y + 140 + i * 34), line, font=f, fill=(234, 243, 253), anchor="ma")
    text(draw, (W / 2, y + h - 34), overlay["footer"], 16, (157, 185, 217), anchor="ma")


def render(scene, out_dir):
    rng = random.Random(20261231)
    img = Image.new("RGB", (W, H), NAVY)
    draw = ImageDraw.Draw(img)
    # Stands behind the crowd.
    for (y0, y1) in [(82, 150), (570, 622)]:
        for y in range(y0, y1):
            t = (y - y0) / (y1 - y0)
            c = tuple(int(a + (b - a) * t) for a, b in zip((22, 41, 77), (36, 54, 94)))
            draw.line([0, y, W, y], fill=c)
    draw_crowd(draw, rng)
    draw_boards(draw, 150, 0)
    draw_boards(draw, 538, 4)
    draw_ice(draw, rng)
    if scene.get("trail"):
        draw_trail(img, scene["trail"])
        draw = ImageDraw.Draw(img)
    if scene.get("predictedPath"):
        draw_predicted(draw, scene["predictedPath"])
    # Counting stone gets a white halo.
    stones = sorted(scene["stones"], key=lambda s: s["y"])
    counting_team = scene["counting"]["team"]
    in_house = [s for s in stones if math.hypot(s["x"], s["y"]) <= 1.83 + 0.145]
    shot = min(in_house, key=lambda s: math.hypot(s["x"], s["y"])) if in_house else None
    for stone in stones:
        draw_stone(draw, stone, highlight=bool(shot and stone is shot and not scene.get("predictedPath")))
    if scene.get("impact"):
        draw_impact(draw, scene["impact"])
    # Skip holding the target broom beside the house.
    draw_curler(draw, 1152, 532, scene.get("skipTeam", "red"), -34, -8)
    if scene.get("sweepers"):
        moving = scene["stones"][-1]
        sx, sy = w2p(moving["x"], moving["y"])
        draw_curler(draw, sx - 6, sy - 44, moving["team"], 46, 34)
        draw_curler(draw, sx - 6, sy + 96, moving["team"], 46, -58)
    if scene.get("deliverer"):
        hack_x, hack_y = w2p(-11.0, 0)
        draw_curler(draw, hack_x - 34, hack_y + 34, "red", 40, 2)
    draw_top_bar(draw, scene)
    draw_bottom(draw, scene)
    if scene.get("callout"):
        draw_callout(draw, scene["callout"])
    if scene.get("overlay"):
        draw_overlay(img, scene["overlay"])
    out_path = Path(out_dir) / scene["file"]
    img.save(out_path, "JPEG", quality=76, optimize=True)
    print(f"{scene['file']}: {out_path.stat().st_size} bytes")


def main():
    states_path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/screenshot-states.json"
    out_dir = sys.argv[2] if len(sys.argv) > 2 else "screenshots"
    Path(out_dir).mkdir(parents=True, exist_ok=True)
    scenes = json.loads(Path(states_path).read_text())["scenes"]
    for scene in scenes:
        render(scene, out_dir)


if __name__ == "__main__":
    main()
