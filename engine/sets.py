"""Décors (lieux) et accessoires. Chaque décor : fonction (c, t, mood) ; mood ∈ {"jour", "nuit", "soleil"}."""
import math
try: import cairocffi as cairo
except ImportError: import cairo
from blocks import *


def sky(c, a=hx("8fd3ff"), b=hx("e9f7ff")):
    g = cairo.LinearGradient(0, 0, 0, H); g.add_color_stop_rgb(0, *a); g.add_color_stop_rgb(1, *b); c.set_source(g); c.paint()
def cloud(c, x, y, s):
    for dx, dy, r in ((0, 0, 60), (55, -25, 70), (120, 0, 55), (60, 15, 60)): c.arc(x + dx * s, y + dy * s, r * s, 0, 2 * math.pi); fill(c, (1, 1, 1), 0.95)

def building(c, x, y, w, h, col, floors, win=hx("bfe3f5")):
    box(c, x, y, w, h, 22, col)
    fh = h / floors
    for f in range(floors):
        for k in range(int(w // 70)):
            wx = x + 18 + k * 70; wy = y + 18 + f * fh
            rrect(c, wx, wy, 40, fh * 0.6, 4); fill(c, win)
            c.rectangle(wx - 4, wy + fh * 0.6, 48, 8); fill(c, dk(col, 0.25))
        if f % 2 == 1: c.rectangle(x, y + f * fh + fh * 0.72, w, 6); fill(c, hx("2c2c34"))

def night_sky(c):
    sky(c, hx("0b1033"), hx("2b3a6b"))
    for k in range(60):
        x = (k * 173) % W; y = (k * 97) % 900; c.arc(x, y, 2 + k % 3, 0, 2 * math.pi); fill(c, (1, 1, 0.9), 0.7)
    c.arc(860, 230, 70, 0, 2 * math.pi); fill(c, hx("f5f3ce")); c.arc(890, 210, 62, 0, 2 * math.pi); fill(c, hx("16204a"))

def street(c, t, mood="jour"):
    night = mood == "nuit"
    if night: night_sky(c)
    else:
        sky(c, hx("5ec8ff") if mood == "soleil" else hx("8fd3ff"), hx("fff6d6") if mood == "soleil" else hx("e9f7ff"))
        for i, (cx, cy) in enumerate(((150, 260), (700, 180), (1000, 330))): cloud(c, (cx + t * 12 * (1 + i * 0.3)) % 1300 - 120, cy, 0.9)
    cols = [hx("f3c6a5"), hx("b8dff0"), hx("f7e2b0"), hx("d6c2f0"), hx("f4b6b6"), hx("c8e6c9")]
    if night: cols = [dk(x, 0.6) for x in cols]
    elif mood == "soleil": cols = [hx(h) for h in ("ff8a65", "4fc3f7", "ffd54f", "b388ff", "ff80ab", "69f0ae")]
    for i in range(6): building(c, -60 + i * 200, 360 + (i % 3) * 60, 190, 1050, cols[i], 7, win=hx("ffd866") if night and (i % 2) else (hx("2a3355") if night else hx("bfe3f5")))
    c.rectangle(0, 1380, W, H); fill(c, hx("3a4050") if night else hx("cfd6de"))
    for k in range(0, W, 140):
        for r in range(1380, H, 110): c.rectangle(k, r, 138, 108); c.set_source_rgb(*(hx("2f3442") if night else hx("bcc4ce"))); c.set_line_width(3); c.stroke()
    for lx in (90, 990):
        box(c, lx, 900, 16, 490, 6, hx("2b2b33")); c.arc(lx + 8, 890, 34, 0, 2 * math.pi); fill(c, hx("fff6c8"))
        if night:
            g = cairo.RadialGradient(lx + 8, 900, 10, lx + 8, 1300, 420); g.add_color_stop_rgba(0, 1, 0.95, 0.7, 0.35); g.add_color_stop_rgba(1, 1, 0.95, 0.7, 0); c.set_source(g); c.paint()
    for tx in (300, 780):
        box(c, tx, 1180, 22, 210, 8, hx("6d4c41")); c.arc(tx + 11, 1130, 90, 0, 2 * math.pi); fill(c, dk(hx("5cb85c"), 0.6) if night else hx("5cb85c")); c.arc(tx - 20, 1110, 50, 0, 2 * math.pi); fill(c, dk(hx("6fcf6f"), 0.6) if night else hx("6fcf6f"))

def interior(c, wall, floor=hx("b98a5e")):
    c.rectangle(0, 0, W, 1420); fill(c, wall)
    c.rectangle(0, 1420, W, H); fill(c, floor)
    for k in range(0, W, 120): c.move_to(k, 1420); c.line_to(k - 200, H); c.set_source_rgba(0, 0, 0, 0.08); c.set_line_width(3); c.stroke()
    c.rectangle(0, 1400, W, 24); fill(c, dk(wall, 0.3))

def kitchen(c, t):
    interior(c, hx("ffe08a"), hx("c9a37a"))
    rrect(c, 640, 330, 340, 420, 10); fill(c, hx("ffffff")); rrect(c, 660, 350, 300, 380, 6); fill(c, hx("a8dcff")); cloud(c, 740, 500, 0.6)
    for k in range(3): box(c, 40 + k * 190, 250, 180, 260, 18, hx("e07b5f"))
    box(c, 20, 1030, 600, 370, 20, hx("e07b5f")); box(c, 20, 1010, 600, 30, 20, hx("f5f5f5"))

def kitchen_fg(c):
    box(c, 120, 1500, 840, 60, 30, hx("8d5a3b")); box(c, 150, 1560, 60, 380, 14, hx("6d4430")); box(c, 860, 1560, 60, 380, 14, hx("6d4430"))
    c.save(); c.translate(400, 1480); c.scale(1.6, 1)
    c.arc(0, 0, 40, math.pi, 2 * math.pi); fill(c, hx("e8a33d")); c.restore()  # croissant

def classroom(c, t, board="maths"):
    interior(c, hx("cfe8d8"), hx("b0855a"))
    box(c, 120, 260, 840, 520, 18, hx("6d4c41")); c.rectangle(145, 285, 790, 470); fill(c, hx("2f5d45"))
    if board == "maths":
        for i, s in enumerate(("f(x) = 3x² - 2", "∫ x dx = x²/2", "Δ = b² - 4ac")): text(c, s, 200, 380 + i * 120, 62, (0.95, 0.95, 0.9), "Poppins Bold", anchor="l", alpha=0.85)
    for k in range(4): box(c, 60 + k * 260, 930, 70, 250, 10, hx("f2f2f2"))  # fenêtres côté ? simple

def board_plan(c, t):
    interior(c, hx("cfe8d8"), hx("b0855a"))
    box(c, 90, 220, 900, 640, 18, hx("6d4c41")); c.rectangle(115, 245, 850, 590); fill(c, hx("2f5d45"))
    c.set_source_rgba(1, 1, 1, 0.9); c.set_line_width(7)
    c.arc(260, 560, 110, 0, 2 * math.pi); c.stroke()
    for a in range(4):
        c.move_to(260, 560); c.line_to(260 + 100 * math.cos(a * math.pi / 2 + 0.4), 560 + 100 * math.sin(a * math.pi / 2 + 0.4)); c.stroke()
    for k in range(3): c.move_to(400, 480 + k * 70); c.curve_to(470, 450 + k * 70, 520, 510 + k * 70, 590, 480 + k * 70); c.stroke()
    c.rectangle(700, 400, 110, 150); c.stroke(); c.move_to(660, 550); c.line_to(850, 550); c.stroke()
    c.move_to(760, 380); c.line_to(800, 300); c.stroke(); c.move_to(780, 300); c.line_to(800, 300); c.line_to(805, 322); c.stroke()
    text(c, "PLAN :", 150, 300, 56, (1, 1, 0.6), "Poppins Bold", anchor="l")
    text(c, "= MOY. ???", 860, 700, 54, (1, 0.6, 0.6), "Poppins Bold", anchor="r")

def hallway(c, t):
    interior(c, hx("e6ecf5"), hx("9fb3c8"))
    for k in range(9): box(c, 20 + k * 118, 560, 108, 840, 10, hx("4f86c6") if k % 2 else hx("5b93d3"))
    for k in range(9): c.rectangle(40 + k * 118, 620, 60, 10); fill(c, (1, 1, 1), 0.6); c.rectangle(40 + k * 118, 640, 60, 10); fill(c, (1, 1, 1), 0.6)

def yard(c, t):
    sky(c)
    cloud(c, 160 + t * 8, 230, 0.9); cloud(c, 760 + t * 5, 160, 0.7)
    box(c, 60, 520, 960, 860, 24, hx("f0dfc0"))
    for f in range(3):
        for k in range(7): rrect(c, 100 + k * 130, 760 + f * 200, 80, 120, 6); fill(c, hx("a9d8f2"))
    rrect(c, 330, 590, 420, 110, 14); fill(c, hx("1e3a8a")); text(c, "LYCÉE", 540, 642, 78, (1, 1, 1))
    c.rectangle(0, 1380, W, H); fill(c, hx("d9c7a6"))

def pool(c, t):
    interior(c, hx("e3f4fb"), hx("dfe9ee"))
    for k in range(3):
        rrect(c, 90 + k * 320, 240, 260, 360, 8); fill(c, hx("9aa9b5")); rrect(c, 105 + k * 320, 255, 230, 330, 6); fill(c, hx("cfd8df"))
        for s in range(14):  # neige dehors : on est en novembre
            sx = 105 + k * 320 + (s * 53 + 17) % 230; sy = 255 + ((s * 97 + t * 90) % 330); c.arc(sx, sy, 5, 0, 2 * math.pi); fill(c, (1, 1, 1))
    c.rectangle(0, 1450, W, H); fill(c, hx("2fa7e0"))
    for k in range(10): c.move_to(0, 1520 + k * 45 + math.sin(t * 2 + k) * 6); c.curve_to(300, 1500 + k * 45, 700, 1545 + k * 45, W, 1520 + k * 45); c.set_source_rgba(1, 1, 1, 0.25); c.set_line_width(5); c.stroke()
    c.rectangle(0, 1420, W, 40); fill(c, hx("f5f5f5"))

def office(c, t, red=0):
    interior(c, hx("2e4b3f"), hx("5d4037"))
    box(c, 70, 320, 330, 900, 16, hx("6d4c41"))
    for r in range(5):
        for k in range(6): c.rectangle(90 + k * 50, 360 + r * 170, 40, 120 + (k * 13 % 30)); fill(c, hx(["c62828", "1565c0", "f9a825", "2e7d32", "6a1b9a", "ef6c00"][(k + r) % 6]))
    rrect(c, 620, 320, 340, 440, 8); fill(c, hx("3a2f2a")); rrect(c, 640, 340, 300, 400, 6); fill(c, hx("142240"))
    c.arc(860, 430, 40, 0, 2 * math.pi); fill(c, hx("f5f3ce"))
    rrect(c, 640, 820, 300, 80, 6); fill(c, hx("c9a227")); text(c, "PROVISEUR", 790, 860, 44, hx("2b2000"), "Poppins Bold")
    if red: c.rectangle(0, 0, W, H); fill(c, hx("b71c1c"), red)

def office_fg(c):
    box(c, 60, 1500, 960, 470, 30, hx("6d4430")); c.rectangle(60, 1500, 960, 26); fill(c, hx("8d5a3b"))
    rrect(c, 760, 1430, 160, 80, 8); fill(c, (0.95, 0.95, 0.95))

def vignette(c, a=0.55):
    g = cairo.RadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1200); g.add_color_stop_rgba(0, 0, 0, 0, 0); g.add_color_stop_rgba(1, 0, 0, 0, a); c.set_source(g); c.paint()


def bedroom(c, t, mood="nuit"):
    night = mood == "nuit"
    interior(c, hx("2c3560") if night else hx("a8c5f0"), hx("4a3a5a") if night else hx("c9a37a"))
    rrect(c, 600, 300, 380, 420, 10); fill(c, hx("e8e8e8") if not night else hx("8d93b0"))
    c.save(); rrect(c, 620, 320, 340, 380, 6); c.clip()
    if night:
        c.rectangle(620, 320, 340, 380); fill(c, hx("0b1033"))
        c.arc(860, 420, 50, 0, 2 * math.pi); fill(c, hx("f5f3ce"))
        for k in range(12): c.arc(640 + (k * 67) % 320, 340 + (k * 41) % 340, 3, 0, 2 * math.pi); fill(c, (1, 1, 1), 0.8)
    else:
        c.rectangle(620, 320, 340, 380); fill(c, hx("a8dcff")); cloud(c, 700, 480, 0.6)
    c.restore()
    rrect(c, 100, 330, 300, 380, 8); fill(c, hx("e57373") if not night else hx("6b3a4a"))
    text(c, "★", 250, 520, 160, (1, 1, 1), "Poppins Black", alpha=0.5)
    box(c, 60, 1250, 640, 170, 26, hx("8d6e63"))  # lit
    box(c, 60, 1180, 640, 80, 26, hx("5c6bc0") if not night else hx("3a4378"), 12)
    box(c, 80, 1120, 170, 70, 20, (0.95, 0.95, 0.97), 20)  # oreiller
    box(c, 760, 1220, 220, 200, 18, hx("a1887f"))  # table de nuit
    if night:
        g = cairo.RadialGradient(860, 1180, 10, 860, 1180, 600); g.add_color_stop_rgba(0, 1, 0.3, 0.3, 0.18); g.add_color_stop_rgba(1, 1, 0.3, 0.3, 0); c.set_source(g); c.paint()

def bakery(c, t, mood="jour"):
    interior(c, hx("ffe7c2"), hx("cfa97a"))
    rrect(c, 140, 170, 800, 130, 16); fill(c, hx("8d4a1f")); text(c, "BOULANGERIE", 540, 235, 86, (1, 0.95, 0.85))
    for r in range(3):
        box(c, 80, 420 + r * 190, 920, 22, 10, hx("a1673a"))
        for k in range(7): c.save(); c.translate(150 + k * 125, 395 + r * 190); c.scale(1.6, 0.7); c.arc(0, 0, 34, 0, 2 * math.pi); c.restore(); fill(c, hx("e0a050"))

def prison(c, t, mood="jour"):
    interior(c, hx("7d8590"), hx("5a6068"))

def prison_fg(c):
    for k in range(9): box(c, 40 + k * 125, 200, 26, 1500, 10, hx("37474f"))
    box(c, 0, 200, W, 40, 14, hx("37474f")); box(c, 0, 1200, W, 34, 14, hx("37474f"))

def end_screen(c, t, mood="jour"):
    sky(c, hx("ffb300"), hx("ff6f00"))
    for k in range(14):
        a = k * math.pi / 7 + t * 0.4; c.move_to(W / 2, 900); c.line_to(W / 2 + 1500 * math.cos(a), 900 + 1500 * math.sin(a)); c.line_to(W / 2 + 1500 * math.cos(a + 0.18), 900 + 1500 * math.sin(a + 0.18)); c.close_path(); fill(c, (1, 1, 1), 0.12)

def night_tint(c, a=0.45):
    c.rectangle(0, 0, W, H); fill(c, hx("0a1030"), a)

# ---------- accessoires (détectés dans l'action et le visual_prompt) ----------
def prop_clock(c, s, x=870, y=1150, size=1.0):
    c.save(); c.translate(x, y); c.scale(size, size)
    box(c, -110, -60, 220, 120, 16, hx("1b1b1f"), 18)
    text(c, s, 0, 0, 74, hx("ff3b30"), "Poppins Black")
    c.restore()

def prop_tower(c, s, x=540, y=700):
    box(c, x - 110, y - 120, 220, 900, 20, hx("c9a27a"))
    c.move_to(x - 130, y - 120); c.line_to(x, y - 330); c.line_to(x + 150, y - 120); c.close_path(); fill(c, hx("8d4a1f"))
    c.arc(x, y + 40, 90, 0, 2 * math.pi); fill(c, (0.97, 0.97, 0.95)); c.set_source_rgb(0.1, 0.1, 0.1); c.set_line_width(6); c.arc(x, y + 40, 90, 0, 2 * math.pi); c.stroke()
    h, m = (int(v) for v in s.split(":"))
    for ang, ln, wd in (((h % 12 + m / 60) / 12, 50, 10), (m / 60, 75, 6)):
        a = ang * 2 * math.pi - math.pi / 2; c.move_to(x, y + 40); c.line_to(x + ln * math.cos(a), y + 40 + ln * math.sin(a)); c.set_line_width(wd); c.stroke()

def prop_note(c, s, t0, t):
    if not s: return
    k = ease((t - t0) / 0.4)
    c.save(); c.translate(540, 1500 + (1 - k) * 500); c.rotate(-0.04)
    rrect(c, -380, -170, 760, 340, 10); fill(c, hx("fff7b0"))
    words = s.split(); lines, cur = [], ""
    for w_ in words:
        if len(cur + " " + w_) > 24: lines.append(cur); cur = w_
        else: cur = (cur + " " + w_).strip()
    lines.append(cur)
    for i, l in enumerate(lines[:4]): text(c, l, 0, -100 + i * 72, 52, hx("263238"), "Poppins Bold")
    c.restore()

def prop_pan(c, x, y, t):
    c.save(); c.translate(x, y); c.rotate(math.sin(t * 18) * 0.4)
    c.arc(0, 0, 70, 0, 2 * math.pi); fill(c, hx("9e9e9e")); c.arc(0, 0, 55, 0, 2 * math.pi); fill(c, hx("bdbdbd"))
    box(c, 60, -12, 150, 24, 6, hx("424242")); c.restore()

def prop_bottle(c, x, y):
    box(c, x - 25, y - 70, 50, 90, 10, hx("6d4c41"), 8); box(c, x - 12, y - 100, 24, 30, 6, hx("212121"))
