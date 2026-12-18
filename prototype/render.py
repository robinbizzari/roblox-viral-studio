import cv2
import cairocffi as cairo, numpy as np, json, math, random, subprocess, sys, os

W, H, FPS, SR = 1080, 1920, 30, 44100
LD = "/tmp/vid/lines"
META = json.load(open(f"{LD}/meta.json"))

# ---------- couleurs ----------
def hx(s): s = s.lstrip("#"); return tuple(int(s[i:i + 2], 16) / 255 for i in (0, 2, 4))
def lt(c, f): return tuple(min(1, x + (1 - x) * f) for x in c)
def dk(c, f): return tuple(x * (1 - f) for x in c)
def ease(x): x = max(0, min(1, x)); return x * x * (3 - 2 * x)
def back(x):  # pop avec dépassement
    x = max(0, min(1, x)); c = 1.70158; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2

def rrect(c, x, y, w, h, r):
    r = min(r, w / 2, h / 2)
    c.new_sub_path(); c.arc(x + w - r, y + r, r, -math.pi / 2, 0); c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi); c.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2); c.close_path()

def fill(c, col, a=1): c.set_source_rgba(*col, a); c.fill()

def box(c, x, y, w, h, d, col, r=0):
    """Bloc 3D vu de face : dessus + côté droit plus sombres, comme un cube Roblox."""
    e = d * 0.55
    c.move_to(x + r, y); c.line_to(x + r + d, y - e); c.line_to(x + w + d, y - e); c.line_to(x + w + d - 0.01, y + 0.01); c.line_to(x + w, y); c.close_path(); fill(c, lt(col, 0.18))
    c.move_to(x + w, y + r * 0.3); c.line_to(x + w + d, y - e); c.line_to(x + w + d, y + h - e); c.line_to(x + w, y + h); c.close_path(); fill(c, dk(col, 0.25))
    if r: rrect(c, x, y, w, h, r)
    else: c.rectangle(x, y, w, h)
    g = cairo.LinearGradient(x, y, x + w * 0.3, y + h); g.add_color_stop_rgb(0, *lt(col, 0.1)); g.add_color_stop_rgb(1, *dk(col, 0.12)); c.set_source(g); c.fill()

def text(c, s, x, y, size, col=(1, 1, 1), font="Poppins Black", stroke=0, scol=(0, 0, 0), anchor="c", alpha=1):
    c.select_font_face(font, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_NORMAL); c.set_font_size(size)
    ext = c.text_extents(s); tw = ext[4]
    ox = {"c": -tw / 2, "l": 0, "r": -tw}[anchor]
    c.move_to(x + ox, y + size * 0.35); c.text_path(s)
    if stroke:
        c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_width(stroke); c.set_source_rgba(*scol, alpha); c.stroke_preserve()
    c.set_source_rgba(*col, alpha); c.fill(); return tw

# ---------- personnages ----------
SKIN = [hx("f2c9a0"), hx("d9a273"), hx("a8703f"), hx("ffd9b8"), hx("7a4a2a")]
CH = {
    "hero": dict(skin=SKIN[1], shirt=hx("3b7bf2"), pants=hx("2b2f45"), hair="short", haircol=hx("3a2618"), outfit="hoodie", score="7"),
    "mom": dict(skin=SKIN[1], shirt=hx("f06292"), pants=hx("44365a"), hair="bun", haircol=hx("3a2618"), score="12"),
    "prem": dict(skin=SKIN[3], shirt=hx("4caf6a"), pants=hx("3c4a6b"), hair="side", haircol=hx("e0b64a"), glasses=True, outfit="tie", score="19,5"),
    "sport": dict(skin=SKIN[2], shirt=hx("e53935"), pants=hx("e53935"), hair="short", haircol=hx("1b1b1b"), outfit="track", score="18"),
    "angl": dict(skin=SKIN[3], shirt=hx("8e5cc8"), pants=hx("2e2e3a"), hair="long", haircol=hx("f1c45a"), score="11"),
    "bern": dict(skin=SKIN[0], shirt=hx("6d7480"), pants=hx("454b55"), hair="bald", haircol=hx("9a9a9a"), mustache=True, hat="top", outfit="suit", score="0,3"),
    "dir": dict(skin=SKIN[4], shirt=hx("1f2d4f"), pants=hx("1a2238"), hair="short", haircol=hx("101010"), beard=True, outfit="suit", score="20"),
    "boul": dict(skin=SKIN[0], shirt=hx("fafafa"), pants=hx("5d6b7a"), hair="short", haircol=hx("6b3e1f"), mustache=True, hat="chef", outfit="apron", score="15"),
    "pol1": dict(skin=SKIN[2], shirt=hx("1c2a5a"), pants=hx("16203f"), hair="short", haircol=hx("111111"), hat="police", outfit="police", score="12"),
    "pol2": dict(skin=SKIN[3], shirt=hx("1c2a5a"), pants=hx("16203f"), hair="short", haircol=hx("6b3e1f"), hat="police", outfit="police", score="11"),
    "phot": dict(skin=SKIN[3], shirt=hx("f4c430"), pants=hx("5a4632"), hair="short", haircol=hx("6b3e1f"), hat="beret", score="13"),
}
_rng = random.Random(4)
for i in range(10):
    CH[f"k{i}"] = dict(skin=_rng.choice(SKIN), shirt=hx(_rng.choice(["ef6c00", "26a69a", "5c6bc0", "ec407a", "8d6e63", "fdd835", "7cb342", "29b6f6", "ab47bc", "ff7043"])),
                       pants=hx(_rng.choice(["2b2f45", "3e4a61", "263238", "4e342e"])), hair=_rng.choice(["short", "long", "bun", "curly", "side"]),
                       haircol=hx(_rng.choice(["1b1b1b", "3a2618", "6b3e1f", "e0b64a", "c0392b"])), score=str(_rng.choice([4, 6, 8, 9, 10, 12, 13, 15, 16, 5])))

def tag_col(s):
    try: v = float(s.replace(",", "."))
    except ValueError: return (1, 1, 1)
    return hx("4cd964") if v >= 14 else hx("ffd60a") if v >= 10 else hx("ff9f0a") if v >= 5 else hx("ff3b30")

def draw_tag(c, s, cx, cy, u, sc=1.0, glow=0):
    if sc <= 0.01: return
    c.save(); c.translate(cx, cy); c.scale(sc, sc)
    col = tag_col(s); fs = 0.62 * u
    c.select_font_face("Poppins Black"); c.set_font_size(fs); tw = c.text_extents(s)[4]
    c.select_font_face("Poppins Bold"); c.set_font_size(fs * 0.38); lw = c.text_extents("MOY.")[4]
    w = tw + lw + 0.75 * u; h = 0.92 * u
    if glow:
        for k in range(6, 0, -1):
            rrect(c, -w / 2 - k * 6, -h / 2 - k * 6, w + k * 12, h + k * 12, h / 2 + k * 6); fill(c, col, 0.06 * glow)
    rrect(c, -w / 2, -h / 2, w, h, 0.22 * u); fill(c, (0.06, 0.06, 0.09), 0.92)
    rrect(c, -w / 2, -h / 2, w, h, 0.22 * u); c.set_line_width(0.07 * u); c.set_source_rgb(*col); c.stroke()
    text(c, "MOY.", -w / 2 + 0.3 * u, 0, fs * 0.38, (0.75, 0.75, 0.8), "Poppins Bold", anchor="l")
    text(c, s, -w / 2 + 0.42 * u + lw, -0.02 * u, fs, col, anchor="l")
    c.restore()

def arm(c, px, py, u, ang, shirt, skin, d):
    c.save(); c.translate(px, py); c.rotate(math.radians(ang))
    w, h = 0.95 * u, 2.0 * u
    box(c, -w / 2, 0, w, h * 0.62, d, shirt); box(c, -w / 2, h * 0.62, w, h * 0.38, d, skin, 0.12 * u)
    c.restore()

def draw_char(c, name, x, gy, s, t, st=None):
    """st : expr (normal/angry/sad/shock/smug/laugh/evil/happy), mouth 0-1, arms, walk, tag (texte ou None), tag_sc, hat_off, glow, tint"""
    p = CH[name]; st = st or {}
    u = 60 * s; d = 0.32 * u
    ph = (hash(name) % 100) / 15
    walk = st.get("walk", 0)
    bob = (abs(math.sin(t * 5 * walk + ph)) * 0.18 * u) if walk else math.sin(t * 2.2 + ph) * 0.03 * u
    legsw = math.sin(t * 5 * walk + ph) * 0.25 * u if walk else 0
    legh, torh, hh, hw = 2.0 * u, 2.0 * u, 1.45 * u, 1.55 * u
    lt_ = gy - legh - bob; tt = lt_ - torh; hb = tt + 0.04 * u; ht = hb - hh
    c.save(); c.translate(x + 0.15 * u, gy + 0.02 * u); c.scale(1.7 * u, 0.28 * u); c.arc(0, 0, 1, 0, 2 * math.pi); c.restore(); fill(c, (0, 0, 0), 0.22)
    # jambes
    for i, sx in enumerate((-1.0, 0.03)):
        off = legsw * (1 if i else -1)
        box(c, x + sx * u, lt_ + max(0, off * 0.3), 0.97 * u, legh - 0.32 * u - max(0, off * 0.3) + bob, d, p["pants"])
        box(c, x + sx * u, gy - 0.32 * u, 0.97 * u, 0.32 * u, d, hx("1d1d22"), 0.06 * u)
    # torse
    box(c, x - 1.0 * u, tt, 2.0 * u, torh, d, p["shirt"])
    o = p.get("outfit")
    if o == "hoodie":
        c.set_source_rgb(1, 1, 1); c.set_line_width(0.06 * u)
        for sx in (-0.25, 0.25): c.move_to(x + sx * u, tt + 0.1 * u); c.line_to(x + sx * u, tt + 0.75 * u); c.stroke()
        rrect(c, x - 0.6 * u, tt + 1.15 * u, 1.2 * u, 0.55 * u, 0.12 * u); fill(c, dk(p["shirt"], 0.15))
    elif o in ("suit", "tie"):
        if o == "suit":
            c.move_to(x - 0.45 * u, tt); c.line_to(x, tt + 1.1 * u); c.line_to(x + 0.45 * u, tt); c.close_path(); fill(c, (0.96, 0.96, 0.96))
        c.move_to(x - 0.12 * u, tt + 0.08 * u); c.line_to(x + 0.12 * u, tt + 0.08 * u); c.line_to(x + 0.16 * u, tt + 0.95 * u); c.line_to(x, tt + 1.1 * u); c.line_to(x - 0.16 * u, tt + 0.95 * u); c.close_path(); fill(c, hx("c62828"))
    elif o == "track":
        for sx in (-0.98, 0.86): c.rectangle(x + sx * u, tt, 0.12 * u, torh); fill(c, (1, 1, 1))
        c.arc(x, tt + 0.9 * u, 0.13 * u, 0, 2 * math.pi); fill(c, (0.85, 0.85, 0.2))
        c.move_to(x - 0.3 * u, tt); c.line_to(x, tt + 0.8 * u); c.line_to(x + 0.3 * u, tt); c.set_source_rgb(0.2, 0.2, 0.2); c.set_line_width(0.03 * u); c.stroke()
    elif o == "apron":
        rrect(c, x - 0.75 * u, tt + 0.3 * u, 1.5 * u, torh - 0.3 * u, 0.1 * u); fill(c, hx("e8d9c0"))
    elif o == "police":
        rrect(c, x + 0.25 * u, tt + 0.35 * u, 0.45 * u, 0.5 * u, 0.1 * u); fill(c, hx("d4af37"))
        c.rectangle(x - 1.0 * u, tt + 1.3 * u, 2.0 * u, 0.22 * u); fill(c, hx("0d0d0d"))
    elif o == "swim":
        c.rectangle(x - 1.0 * u, tt, 2.0 * u, torh); fill(c, p["skin"])
    # bras
    arms = st.get("arms", "down")
    la, ra = 0, 0
    if walk: la, ra = math.sin(t * 5 * walk + ph) * 18, -math.sin(t * 5 * walk + ph) * 18
    if arms == "point": ra = -100
    elif arms == "up": ra = -165
    elif arms == "cover": la, ra = 150, -150
    elif arms == "wave": ra = -150 + math.sin(t * 9) * 22
    elif arms == "hips": la, ra = 25, -25
    elif arms == "laugh": la, ra = 15 + math.sin(t * 14) * 6, -15 - math.sin(t * 14) * 6
    sh = p["skin"] if o == "swim" else p["shirt"]
    arm(c, x - 1.0 * u - 0.475 * u, tt + 0.05 * u, u, la, sh, p["skin"], d)
    arm(c, x + 1.0 * u + 0.475 * u, tt + 0.05 * u, u, ra, sh, p["skin"], d)
    if st.get("hold") == "cap":  # casquette tenue en main droite
        c.save(); c.translate(x + 1.475 * u, tt + 0.05 * u); c.rotate(math.radians(ra)); c.translate(0, 2.1 * u)
        rrect(c, -0.6 * u, -0.25 * u, 1.2 * u, 0.5 * u, 0.2 * u); fill(c, hx("111318")); c.restore()
    # tête
    skin = p["skin"]
    if st.get("tint"): skin = tuple(a * (1 - st["tint"]) + b * st["tint"] for a, b in zip(skin, hx("e53935")))
    box(c, x - hw / 2, ht, hw, hh, d * 0.8, skin, 0.3 * u)
    hc = p["haircol"]; hair = p["hair"]
    if hair == "short":
        box(c, x - hw / 2 - 0.03 * u, ht - 0.05 * u, hw + 0.06 * u, 0.36 * u, d * 0.8, hc, 0.15 * u)
    elif hair == "side":
        box(c, x - hw / 2 - 0.03 * u, ht - 0.05 * u, hw + 0.06 * u, 0.32 * u, d * 0.8, hc, 0.12 * u)
        c.move_to(x - hw / 2, ht + 0.2 * u); c.line_to(x + 0.2 * u, ht + 0.2 * u); c.line_to(x - hw / 2, ht + 0.55 * u); c.close_path(); fill(c, hc)
    elif hair == "long":
        box(c, x - hw / 2 - 0.12 * u, ht - 0.08 * u, hw + 0.24 * u, 0.38 * u, d * 0.8, hc, 0.15 * u)
        for sx in (-hw / 2 - 0.14 * u, hw / 2 - 0.12 * u): box(c, x + sx, ht + 0.2 * u, 0.26 * u, hh + 0.5 * u, d * 0.5, hc, 0.1 * u)
    elif hair == "bun":
        box(c, x - hw / 2 - 0.03 * u, ht - 0.05 * u, hw + 0.06 * u, 0.33 * u, d * 0.8, hc, 0.15 * u)
        c.arc(x, ht - 0.35 * u, 0.38 * u, 0, 2 * math.pi); fill(c, hc)
    elif hair == "curly":
        for k in range(7): c.arc(x - hw / 2 + 0.1 * u + k * hw / 6.6, ht + 0.02 * u, 0.3 * u, 0, 2 * math.pi); fill(c, hc)
    elif hair == "bald":
        for sx in (-hw / 2 - 0.05 * u, hw / 2 - 0.15 * u): rrect(c, x + sx, ht + 0.3 * u, 0.2 * u, 0.5 * u, 0.08 * u); fill(c, hc)
    # visage
    expr = st.get("expr", "normal"); fy = ht + hh * 0.46
    blink = 0.12 if (t + ph) % 3.7 < 0.12 else 1
    ex = 0.33 * u
    for sgn in (-1, 1):
        ehh = 0.17 * u * (1.35 if expr == "shock" else 1) * blink
        if expr == "laugh":
            c.set_line_width(0.08 * u); c.set_source_rgb(0.08, 0.08, 0.1)
            c.arc(x + sgn * ex, fy + 0.05 * u, 0.12 * u, math.pi * 1.1, math.pi * 1.9); c.stroke()
        else:
            c.save(); c.translate(x + sgn * ex, fy); c.scale(0.11 * u, ehh); c.arc(0, 0, 1, 0, 2 * math.pi); c.restore(); fill(c, (0.08, 0.08, 0.1))
            if blink > 0.5: c.arc(x + sgn * ex + 0.03 * u, fy - 0.06 * u, 0.035 * u, 0, 2 * math.pi); fill(c, (1, 1, 1))
        # sourcils
        c.set_line_width(0.07 * u); c.set_source_rgb(*dk(hc, 0.2)) if hair != "bald" else c.set_source_rgb(0.35, 0.35, 0.35)
        by = fy - 0.27 * u
        if expr in ("angry", "evil"): c.move_to(x + sgn * (ex + 0.16 * u), by - 0.06 * u); c.line_to(x + sgn * (ex - 0.14 * u), by + 0.07 * u)
        elif expr == "sad": c.move_to(x + sgn * (ex + 0.16 * u), by + 0.05 * u); c.line_to(x + sgn * (ex - 0.14 * u), by - 0.06 * u)
        elif expr == "shock": c.move_to(x + sgn * (ex + 0.15 * u), by - 0.08 * u); c.line_to(x + sgn * (ex - 0.13 * u), by - 0.1 * u)
        elif expr == "smug" and sgn > 0: c.move_to(x + sgn * (ex + 0.15 * u), by - 0.1 * u); c.line_to(x + sgn * (ex - 0.13 * u), by - 0.02 * u)
        else: c.move_to(x + sgn * (ex + 0.14 * u), by); c.line_to(x + sgn * (ex - 0.12 * u), by)
        c.stroke()
    if p.get("glasses"):
        c.set_line_width(0.05 * u); c.set_source_rgb(0.1, 0.1, 0.1)
        for sgn in (-1, 1): rrect(c, x + sgn * ex - 0.2 * u, fy - 0.17 * u, 0.4 * u, 0.32 * u, 0.06 * u); c.stroke()
        c.move_to(x - ex + 0.2 * u, fy); c.line_to(x + ex - 0.2 * u, fy); c.stroke()
    my = ht + hh * 0.76; m = st.get("mouth", 0)
    c.set_source_rgb(0.1, 0.06, 0.06); c.set_line_width(0.06 * u); c.set_line_cap(cairo.LINE_CAP_ROUND)
    if m > 0.08 or expr in ("shock", "laugh"):
        mh = max(m, 0.55 if expr in ("shock", "laugh") else 0) * 0.22 * u
        c.save(); c.translate(x, my); c.scale(0.24 * u if expr != "laugh" else 0.32 * u, mh + 0.02 * u); c.arc(0, 0, 1, 0, 2 * math.pi); c.restore(); fill(c, (0.35, 0.05, 0.08))
    elif expr in ("angry", "sad"):
        c.arc(x, my + 0.15 * u, 0.2 * u, math.pi * 1.2, math.pi * 1.8); c.stroke()
    elif expr == "evil":
        c.move_to(x - 0.38 * u, my - 0.1 * u); c.curve_to(x - 0.2 * u, my + 0.18 * u, x + 0.2 * u, my + 0.18 * u, x + 0.38 * u, my - 0.1 * u); c.close_path(); fill(c, (1, 1, 1))
        c.move_to(x - 0.38 * u, my - 0.1 * u); c.curve_to(x - 0.2 * u, my + 0.18 * u, x + 0.2 * u, my + 0.18 * u, x + 0.38 * u, my - 0.1 * u); c.close_path(); c.set_source_rgb(0.1, 0.06, 0.06); c.stroke()
    elif expr == "smug":
        c.move_to(x - 0.2 * u, my); c.curve_to(x, my + 0.08 * u, x + 0.15 * u, my + 0.02 * u, x + 0.28 * u, my - 0.1 * u); c.stroke()
    else:
        c.arc(x, my - 0.08 * u, 0.18 * u, math.pi * 0.2, math.pi * 0.8); c.stroke()
    if p.get("mustache"):
        c.move_to(x, my - 0.14 * u); c.curve_to(x - 0.2 * u, my - 0.28 * u, x - 0.5 * u, my - 0.15 * u, x - 0.45 * u, my - 0.02 * u)
        c.curve_to(x - 0.3 * u, my - 0.12 * u, x - 0.1 * u, my - 0.08 * u, x, my - 0.06 * u)
        c.curve_to(x + 0.1 * u, my - 0.08 * u, x + 0.3 * u, my - 0.12 * u, x + 0.45 * u, my - 0.02 * u)
        c.curve_to(x + 0.5 * u, my - 0.15 * u, x + 0.2 * u, my - 0.28 * u, x, my - 0.14 * u); fill(c, hx("4a3426"))
    if p.get("beard"):
        c.move_to(x - hw / 2 + 0.05 * u, hb - 0.55 * u); c.line_to(x - hw / 2 + 0.25 * u, hb + 0.05 * u); c.line_to(x + hw / 2 - 0.25 * u, hb + 0.05 * u); c.line_to(x + hw / 2 - 0.05 * u, hb - 0.55 * u)
        c.line_to(x + 0.4 * u, hb - 0.2 * u); c.line_to(x - 0.4 * u, hb - 0.2 * u); c.close_path(); fill(c, hx("151515"), 0.9)
    # chapeau (cache la moyenne : c'est tout le principe)
    hat = None if st.get("hat_off") else p.get("hat")
    top = ht
    if hat == "top":
        box(c, x - hw / 2 - 0.35 * u, ht - 0.12 * u, hw + 0.7 * u, 0.18 * u, d, hx("16161c"))
        box(c, x - hw / 2 + 0.1 * u, ht - 1.55 * u, hw - 0.2 * u, 1.45 * u, d * 0.8, hx("1f1f27"))
        c.rectangle(x - hw / 2 + 0.1 * u, ht - 0.5 * u, hw - 0.2 * u, 0.28 * u); fill(c, hx("c62828")); top = ht - 1.6 * u
    elif hat == "cap":
        box(c, x - hw / 2 - 0.05 * u, ht - 0.25 * u, hw + 0.1 * u, 0.6 * u, d * 0.8, hx("111318"), 0.2 * u)
        box(c, x - hw / 2 - 0.05 * u, ht + 0.25 * u, hw + 0.5 * u, 0.14 * u, d * 0.5, hx("0b0c10")); top = ht - 0.3 * u
    elif hat == "police":
        box(c, x - hw / 2 - 0.05 * u, ht - 0.45 * u, hw + 0.1 * u, 0.7 * u, d * 0.8, hx("15203f"), 0.15 * u)
        box(c, x - hw / 2 - 0.1 * u, ht + 0.2 * u, hw + 0.2 * u, 0.14 * u, d * 0.5, hx("0b0c10"))
        c.arc(x, ht - 0.12 * u, 0.17 * u, 0, 2 * math.pi); fill(c, hx("d4af37")); top = ht - 0.5 * u
    elif hat == "chef":
        box(c, x - hw / 2 + 0.05 * u, ht - 0.7 * u, hw - 0.1 * u, 0.8 * u, d * 0.8, (0.97, 0.97, 0.97))
        for k in range(3): c.arc(x - 0.5 * u + k * 0.5 * u, ht - 0.75 * u, 0.38 * u, 0, 2 * math.pi); fill(c, (1, 1, 1))
        top = ht - 1.1 * u
    elif hat == "beret":
        c.save(); c.translate(x - 0.1 * u, ht - 0.05 * u); c.scale(hw * 0.62, 0.32 * u); c.arc(0, 0, 1, math.pi, 2 * math.pi); c.restore(); fill(c, hx("b71c1c")); top = ht - 0.3 * u
    if hat in (None, "beret", "chef"):
        tg = st.get("tag", p["score"]) if "tag" in st else p["score"]
        if tg: draw_tag(c, tg, x, top - 0.75 * u, u, st.get("tag_sc", 1), st.get("glow", 0))
    return dict(head=(x, ht + hh / 2), top=top, u=u)

# ---------- décors ----------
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

def street(c, t):
    sky(c)
    for i, (cx, cy) in enumerate(((150, 260), (700, 180), (1000, 330))): cloud(c, (cx + t * 12 * (1 + i * 0.3)) % 1300 - 120, cy, 0.9)
    cols = [hx("f3c6a5"), hx("b8dff0"), hx("f7e2b0"), hx("d6c2f0"), hx("f4b6b6"), hx("c8e6c9")]
    for i in range(6): building(c, -60 + i * 200, 360 + (i % 3) * 60, 190, 1050, cols[i], 7)
    c.rectangle(0, 1380, W, H); fill(c, hx("cfd6de"))
    for k in range(0, W, 140):
        for r in range(1380, H, 110): c.rectangle(k, r, 138, 108); c.set_source_rgb(*hx("bcc4ce")); c.set_line_width(3); c.stroke()
    for lx in (90, 990):
        box(c, lx, 900, 16, 490, 6, hx("2b2b33")); c.arc(lx + 8, 890, 34, 0, 2 * math.pi); fill(c, hx("fff6c8"))
    for tx in (300, 780):
        box(c, tx, 1180, 22, 210, 8, hx("6d4c41")); c.arc(tx + 11, 1130, 90, 0, 2 * math.pi); fill(c, hx("5cb85c")); c.arc(tx - 20, 1110, 50, 0, 2 * math.pi); fill(c, hx("6fcf6f"))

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

# ---------- timeline ----------
GAP = 0.18
EXTRA = {m["i"]: m["opt"]["pa"] for m in META if "pa" in m["opt"]}
EXTRA_BEFORE = {m["i"]: m["opt"]["pb"] for m in META if "pb" in m["opt"]}
t0 = 0.3
for m in META:
    t0 += EXTRA_BEFORE.get(m["i"], 0)
    m["t0"] = t0; m["t1"] = t0 + m["dur"]; t0 = m["t1"] + GAP + EXTRA.get(m["i"], 0)
TOTAL = t0
env = {}
for m in META:
    a = np.load(f"{LD}/{m['i']:02d}.npy"); n = int(len(a) / SR * FPS) + 1
    e = np.array([np.sqrt(np.mean(a[int(k * SR / FPS): int((k + 1) * SR / FPS)] ** 2) + 1e-9) for k in range(n)])
    env[m["i"]] = np.clip(e / (e.max() + 1e-6) * 1.4, 0, 1)
for m in META:
    m["s"] = 0 if m["i"] == 0 else m["t0"] - EXTRA_BEFORE.get(m["i"], 0)
    prev = META[m["i"] - 1] if m["i"] else None
    m["scene_t0"] = prev["scene_t0"] if prev and prev["scene"] == m["scene"] else m["s"]

DOF = {"on": False, "done": False}
def bg_end(c, sigma=3.0):
    """Floute tout ce qui a été dessiné jusque-là (le décor) : effet profondeur de champ."""
    if not DOF["on"] or DOF["done"]: return
    DOF["done"] = True
    pat = c.pop_group(); src = pat.get_surface()
    tmp = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H); tc = cairo.Context(tmp); tc.set_source_surface(src, 0, 0); tc.paint(); tmp.flush()
    arr = np.ndarray((H, W, 4), np.uint8, buffer=tmp.get_data())
    sm = cv2.resize(arr, (W // 3, H // 3), interpolation=cv2.INTER_AREA); sm = cv2.GaussianBlur(sm, (0, 0), sigma)
    arr[:] = cv2.resize(sm, (W, H), interpolation=cv2.INTER_LINEAR); tmp.mark_dirty()
    c.save(); c.identity_matrix(); c.set_source_surface(tmp, 0, 0); c.paint(); c.restore()

def glitch_on(t, p=0.35): return random.Random(int(t * 30) * 7 + 3).random() < p

def first_t(m, key, field="t0"):
    return min(x[field] for x in META if x["scene_t0"] == m["scene_t0"] and x["opt"].get(key))

def siren(c, t):
    on = int(t * 4) % 2
    for side, col in ((0, hx("ff1744")), (W, hx("2979ff"))):
        a = 0.55 if (side == 0) == bool(on) else 0.12
        g = cairo.RadialGradient(side, 300, 50, side, 300, 900); g.add_color_stop_rgba(0, *col, a); g.add_color_stop_rgba(1, *col, 0); c.set_source(g); c.paint()

def stamp(c, s, t0, t):
    if t < t0: return
    k = back((t - t0) / 0.3)
    c.save(); c.translate(W / 2, 520); c.rotate(-0.15); c.scale(2.2 - 1.2 * k, 2.2 - 1.2 * k)
    c.select_font_face("Poppins Black"); c.set_font_size(130); tw = c.text_extents(s)[4]
    rrect(c, -tw / 2 - 40, -95, tw + 80, 190, 20); c.set_source_rgba(*hx("e53935"), 0.95); c.set_line_width(16); c.stroke()
    text(c, s, 0, 0, 130, hx("e53935")); c.restore()

def line_at(t):
    cur = META[0]
    for m in META:
        if t >= m["s"]: cur = m
    return cur

def mouth(m, t, who):
    if m["who"] != who or not (m["t0"] <= t <= m["t1"]): return 0
    k = int((t - m["t0"]) * FPS); e = env[m["i"]]; return float(e[min(k, len(e) - 1)])

def words(m):
    ws = m["text"].split(); wt = [len(w) + (4 if w[-1] in ",.…!?" else 0) + 2 for w in ws]
    tot = sum(wt); acc = 0; out = []
    for w, k in zip(ws, wt): out.append((m["t0"] + acc / tot * m["dur"], w)); acc += k
    return out

# ---------- scènes ----------
def scene(c, m, t):
    """Dessine la scène du moment et renvoie la cible caméra (cx, cy, zoom, secousse)."""
    s, o, ts, lt_ = m["scene"], m["opt"], t - m["scene_t0"], t - m["t0"]
    cam = (W / 2, H / 2, 1.0 + 0.03 * ts / 3); shake = 0
    if s == "street":
        street(c, ts); bg_end(c)
        for i, (n, x0, v, gy, sc) in enumerate((("k0", -150, 95, 1450, 1.05), ("k3", 1250, -80, 1470, 1.1), ("k5", 300, 30, 1430, 0.95))):
            vv = -v * 2.5 if o.get("rewind") else v
            draw_char(c, n, x0 + 300 * (v < 0) + vv * ts, gy, sc, t * (-2.5 if o.get("rewind") else 1), {"walk": 1})
        i = draw_char(c, "hero", 540, 1760, 1.75, t, {"walk": 0.0, "expr": "normal"})
        if o.get("zoom") == "hero": cam = (540, 1000, 1.7)
    elif s == "kitchen":
        kitchen(c, ts); bg_end(c)
        sc_ = back((lt_ + 0.05) / 0.35) if o.get("hero_score") else 1
        draw_char(c, "hero", 380, 1700, 1.55, t, {"expr": "sad" if o.get("mom_angry") else "normal", "tag_sc": sc_, "glow": 0.6 if o.get("hero_score") else 0})
        draw_char(c, "mom", 760, 1700, 1.6, t, {"expr": "angry" if o.get("mom_angry") else "normal", "arms": "point" if o.get("mom_angry") else "hips", "mouth": mouth(m, t, "mere")})
        kitchen_fg(c)
        if o.get("hero_score"): cam = (380, 1050, 1.55)
        elif o.get("mom_angry"): cam = (600, 1000, 1.25); shake = 6 if lt_ < 0.5 else 0
    elif s == "class_intro":
        hallway(c, ts)
        spd = 0.25 if o.get("slowmo") else 1
        T4 = first_t(m, "slowmo", "s") - m["scene_t0"]
        px = 200 + 90 * min(ts, T4) + 22 * max(0, ts - T4)
        draw_char(c, "prem", px, 1650, 1.5, t * spd, {"walk": 0.8, "expr": "smug", "glow": 0.8})
        if o.get("slowmo"):
            rnd = random.Random(int(t * 6))
            for k in range(12):
                sx = px + rnd.uniform(-260, 260); sy = rnd.uniform(500, 1500); rr = rnd.uniform(6, 14)
                c.move_to(sx, sy - rr * 2); c.line_to(sx + rr * 0.5, sy); c.line_to(sx, sy + rr * 2); c.line_to(sx - rr * 0.5, sy); c.close_path(); fill(c, (1, 0.95, 0.5), 0.9)
        draw_char(c, "k1", 120, 2050, 2.3, t, {"expr": "shock"}); draw_char(c, "k6", 960, 2080, 2.3, t, {"expr": "shock"})
        cam = (px, 1050, 1.25)
    elif s == "teachers":
        yard(c, ts); bg_end(c)
        draw_char(c, "sport", 220, 1700, 1.45, t, {"arms": "hips", "expr": "happy"})
        draw_char(c, "angl", 540, 1700, 1.45, t, {})
        draw_char(c, "bern", 860, 1700, 1.45, t, {"expr": "smug"})
        f = o.get("focus")
        if f == "split": f = None if lt_ < 0.36 * m["dur"] else (0 if lt_ < 0.7 * m["dur"] else 1)
        if f == 0: cam = (240, 1150, 1.8)
        elif f == 1: cam = (540, 1150, 1.8)
    elif s == "bernard":
        classroom(c, ts); bg_end(c)
        r = draw_char(c, "bern", 540, 1950, 2.2, t, {"expr": "smug", "arms": "hips"})
        vignette(c, 0.7)
        if o.get("zoom") == "hat":
            for k in range(3):
                a = ts * 2 + k * 2.1; text(c, "?", 540 + math.cos(a) * 280, 760 + math.sin(a) * 110, 120, (1, 1, 1), stroke=10)
            cam = (540, 950, 1.55)
    elif s == "pool":
        pool(c, ts); bg_end(c)
        CH["bern"]["outfit"] = "swim"; CH["bern"]["shirt"] = hx("1565c0")
        draw_char(c, "bern", 540, 1500, 1.8, t, {"expr": "smug", "arms": "hips", "mouth": mouth(m, t, "bern")})
        CH["bern"]["outfit"] = "suit"; CH["bern"]["shirt"] = hx("6d7480")
        if o.get("shake"): shake = 9 if lt_ < 0.4 else 0; cam = (540, 900, 1.35)
    elif s == "classroom":
        classroom(c, ts); bg_end(c)
        draw_char(c, "bern", 740, 1750, 1.6, t, {"expr": "smug" if o.get("bern_smug") else "normal", "mouth": mouth(m, t, "bern"), "arms": "point" if o.get("bern_smug") else "down"})
        draw_char(c, "hero", 300, 1850, 1.6, t, {"expr": "sad"})
        box(c, 80, 1560, 480, 50, 26, hx("d7b48a")); box(c, 120, 1610, 40, 330, 10, hx("8a8a8a")); box(c, 480, 1610, 40, 330, 10, hx("8a8a8a"))
        if o.get("paper"):
            k = ease((t - m["scene_t0"]) / 0.4)
            c.save(); c.translate(540, 1500 + (1 - k) * 600); c.rotate(-0.06)
            rrect(c, -230, -150, 460, 300, 10); fill(c, (1, 1, 1));
            for r in range(5): c.rectangle(-190, -60 + r * 40, 380, 3); fill(c, hx("90caf9"))
            text(c, "2/20", 0, -70, 120, hx("e53935"), "Poppins Black")
            c.set_source_rgb(*hx("e53935")); c.set_line_width(8); c.arc(0, -70, 150, math.pi * 0.95, math.pi * 2.05); c.stroke()
            text(c, "Nul.", 110, 90, 60, hx("e53935"), "Poppins Bold")
            c.restore()
    elif s == "plan":
        board_plan(c, ts)
        for n, x in (("k2", 220), ("hero", 540), ("k4", 860)): draw_char(c, n, x, 1900, 1.55, t, {"expr": "evil"})
    elif s == "photo":
        yard(c, ts); bg_end(c)
        on = o.get("fan") == "on"
        hat_fly = o.get("hat_fly")
        back_row = [("k0", 470), ("k2", 600), ("k4", 730)]; front = [("k5", 430), ("k6", 560), ("k7", 690), ("k8", 820)]
        for n, x in back_row: draw_char(c, n, x, 1420, 1.0, t, {"expr": "shock" if on else "happy"})
        br = None
        flyk = ease((t - m["t0"]) / 1.1) if hat_fly else 0
        br = draw_char(c, "bern", 900, 1440, 1.2, t, {"expr": "shock" if hat_fly else "normal", "hat_off": hat_fly, "tag": None})
        for n, x in front: draw_char(c, n, x, 1560, 1.1, t, {"expr": "shock" if on else "happy"})
        if hat_fly:  # le chapeau s'envole
            hx0, hy0 = br["head"]; u = br["u"]
            c.save(); c.translate(hx0 + flyk * 260, hy0 - 1.2 * u - flyk * 1300); c.rotate(flyk * 7)
            box(c, -1.1 * u, -0.1 * u, 2.2 * u, 0.18 * u, 10, hx("16161c")); box(c, -0.65 * u, -1.5 * u, 1.3 * u, 1.45 * u, 10, hx("1f1f27")); c.rectangle(-0.65 * u, -0.45 * u, 1.3 * u, 0.28 * u); fill(c, hx("c62828"))
            c.restore()
        # ventilateur géant + photographe
        fx, fy, R = 170, 1150, 260
        box(c, fx - 30, fy, 60, 560, 14, hx("546e7a"))
        c.arc(fx, fy, R + 25, 0, 2 * math.pi); fill(c, hx("90a4ae")); c.arc(fx, fy, R, 0, 2 * math.pi); fill(c, hx("cfd8dc"))
        spin = ts * (40 if on else 1.5)
        for k in range(4):
            a = spin + k * math.pi / 2; c.save(); c.translate(fx, fy); c.rotate(a); c.scale(R * 0.9, R * 0.3); c.arc(0.5, 0, 0.5, 0, 2 * math.pi); c.restore(); fill(c, hx("455a64"), 0.35 if on else 1)
        c.arc(fx, fy, 40, 0, 2 * math.pi); fill(c, hx("263238"))
        c.set_line_width(4)
        for k in range(20): c.arc(fx, fy, R * k / 20, 0, 2 * math.pi); c.set_source_rgba(0.2, 0.2, 0.2, 0.15); c.stroke()
        if on:
            rnd = random.Random(int(t * 15))
            for k in range(22):
                y = rnd.uniform(700, 1600); x = (rnd.uniform(0, W) + t * 2500) % (W + 400) - 200
                c.move_to(x, y); c.line_to(x + 220, y + rnd.uniform(-20, 20)); c.set_source_rgba(1, 1, 1, 0.7); c.set_line_width(5); c.stroke()
            shake = 5
        draw_char(c, "phot", 330, 1800, 1.35, t, {"mouth": mouth(m, t, "photo"), "arms": "point" if m["who"] == "photo" else "down"})
        box(c, 400, 1350, 140, 95, 18, hx("212121")); c.arc(470, 1397, 32, 0, 2 * math.pi); fill(c, hx("546e7a"))
        if o.get("zoomfan"): cam = (300, 1250, 1.3)
        elif hat_fly: cam = (820, 900, 1.35)
    elif s == "reveal":
        yard(c, ts); c.rectangle(0, 0, W, H); fill(c, (0, 0, 0), 0.25); bg_end(c)
        show = o.get("show"); st0 = first_t(m, "show") if show else 0; k = back((t - st0) / 0.45) if show else 0
        r = draw_char(c, "bern", 540, 2050, 2.9, t, {"expr": "angry" if o.get("bern_angry") else ("sad" if o.get("police") else "shock"), "hat_off": True, "tag": "0,3" if show else None,
                                                   "tag_sc": k * 1.4, "glow": (0.6 + 0.4 * math.sin(t * 8)) if show else 0, "mouth": mouth(m, t, "bern"),
                                                   "arms": "cover" if o.get("bern_angry") else "down", "tint": 0.35 if o.get("bern_angry") else 0})
        if o.get("police"):
            pk = ease((t - first_t(m, "police", "s")) / 0.6)
            draw_char(c, "pol1", -200 + 400 * pk, 2200, 2.5, t, {"expr": "angry", "arms": "point", "mouth": mouth(m, t, "poli")})
            draw_char(c, "pol2", 1280 - 400 * pk, 2200, 2.5, t, {"expr": "angry", "arms": "hips"})
            siren(c, t)
            if o.get("arrest"): stamp(c, "ARRÊTÉ", m["t1"] - 0.6, t)
        if o.get("crowd") or o.get("bern_angry"):
            for n, x in (("k0", 120), ("k3", 960), ("k6", 330), ("k7", 750)):
                draw_char(c, n, x, 2150 if x in (120, 960) else 2220, 2.0, t, {"expr": "laugh", "arms": "point" if x < 540 else "laugh", "mouth": mouth(m, t, "foule")})
        cam = (540, 1080, 1.0) if not show else (540, 1030, 1.06)
        if show and t - st0 < 0.6: shake = 18
        if o.get("bern_angry"): shake = 7
    elif s == "phone":
        yard(c, ts); c.rectangle(0, 0, W, H); fill(c, (0.05, 0.05, 0.1), 0.6)
        draw_phone(c, ts)
    elif s == "office":
        red = 0.18 * (0.5 + 0.5 * math.sin(t * 20)) if o.get("dir_evil") else 0
        office(c, ts, red); bg_end(c, 2.5)
        gl = o.get("glitch"); bug = (gl == "hold" and glitch_on(t, 0.75)) or (gl is True and lt_ > 0.55 * m["dur"] and glitch_on(t))
        draw_char(c, "dir", 540, 1760, 2.1, t, {"expr": "evil" if o.get("dir_evil") else ("shock" if gl == "hold" else "smug"), "mouth": mouth(m, t, "dir"),
                                              "tag": "-4" if bug else "20", "glow": 1 if bug else 0.4})
        office_fg(c)
        cam = (540, 1150, 1.45) if o.get("zoom") == "dir" else (540, 1100, 1.05)
        if gl == "hold" and lt_ < 0.4: shake = 14
        if o.get("dir_evil"): vignette(c, 0.6); cam = (540, 1200, 1.6)
    elif s == "bakery":
        interior(c, hx("ffe7c2"), hx("cfa97a"))
        rrect(c, 140, 170, 800, 130, 16); fill(c, hx("8d4a1f")); text(c, "BOULANGERIE", 540, 235, 86, (1, 0.95, 0.85))
        for r in range(3):
            box(c, 80, 420 + r * 190, 920, 22, 10, hx("a1673a"))
            for k in range(7): c.save(); c.translate(150 + k * 125, 395 + r * 190); c.scale(1.6, 0.7); c.arc(0, 0, 34, 0, 2 * math.pi); c.restore(); fill(c, hx("e0a050"))
        bg_end(c, 2)
        rrect(c, 80, 900, 400, 300, 14); fill(c, hx("1b1b1b"))
        text(c, "BAGUETTE", 280, 950, 44, (1, 1, 1), "Poppins Bold")
        text(c, "Moy. 10+ : 1 €", 280, 1030, 44, hx("4cd964"), "Poppins Bold")
        text(c, "Moy. -10 : 9 €", 280, 1110, 44, hx("ff3b30"), "Poppins Bold")
        draw_char(c, "boul", 760, 1700, 1.6, t, {"expr": "smug" if o.get("boul_talk") else "normal", "mouth": mouth(m, t, "boul"), "arms": "hips"})
        box(c, 0, 1400, 1080, 120, 30, hx("c58b52"))
        draw_char(c, "hero", 290, 2000, 1.8, t, {"expr": "sad"})
        cam = (540, 1050, 1.05) if not o.get("boul_talk") else (500, 1050, 1.2)
    elif s == "bus":
        street(c, 0); bg_end(c)
        bx = 1150 - ts * 260 if ts < 1.4 else 1150 - 1.4 * 260 + (ts - 1.4) * 900
        box(c, bx - 380, 900, 820, 460, 30, hx("f9a825"), 20)
        for k in range(5): rrect(c, bx - 350 + k * 155, 950, 130, 150, 10); fill(c, hx("bfe3f5"))
        rrect(c, bx - 330, 1150, 480, 100, 12); fill(c, (1, 1, 1)); text(c, "MOY. 10+ SEULEMENT", bx - 90, 1200, 38, hx("c62828"))
        for wx in (bx - 250, bx + 280): c.arc(wx, 1370, 70, 0, 2 * math.pi); fill(c, hx("212121")); c.arc(wx, 1370, 30, 0, 2 * math.pi); fill(c, hx("9e9e9e"))
        draw_char(c, "hero", 260 + max(0, ts - 1.4) * 500, 1760, 1.6, t, {"walk": 2.2 if ts > 1.4 else 0, "expr": "sad"})
    elif s == "prison":
        interior(c, hx("7d8590"), hx("5a6068")); bg_end(c)
        for n, x, sc in (("k8", 300, "3"), ("k9", 760, "4")):
            CH[n]["score"] = sc
            draw_char(c, n, x, 1650, 1.5, t, {"expr": "sad"})
        for k in range(9): box(c, 40 + k * 125, 200, 26, 1500, 10, hx("37474f"))
        box(c, 0, 200, W, 40, 14, hx("37474f")); box(c, 0, 1200, W, 34, 14, hx("37474f"))
        vignette(c, 0.5)
        cam = (540, 1050, 1.0 + 0.05 * ts)
        if ts < 0.5: shake = 10
    elif s == "hero_drop":
        street(c, 0); c.rectangle(0, 0, W, H); fill(c, (0, 0, 0), 0.45); bg_end(c, 4)
        dropped = bool(o.get("drop")); k = back((t - m["t0"] + 0.1) / 0.35)
        draw_char(c, "hero", 540, 2100, 3.0, t, {"expr": "shock" if dropped else "sad", "tag": "4" if dropped else "7", "tag_sc": (1.5 * k) if dropped else 1, "glow": 1 if dropped else 0})
        cam = (540, 950, 1.0 + (0.15 * ease(lt_ / m["dur"]) if not dropped else 0.05))
        if dropped: siren(c, t)
        if dropped and lt_ < 0.6: shake = 18
    elif s == "hook":
        street(c, 0); c.rectangle(0, 0, W, H); fill(c, (0.05, 0, 0.1), 0.5); bg_end(c, 4)
        bug = glitch_on(t, 0.45) and lt_ > 0.5
        draw_char(c, "hero", 540, 2100, 3.0, t, {"expr": "shock" if lt_ > 0.5 else "sad", "tag": "4" if bug else "7", "glow": 1 if bug else 0.3})
        cam = (540, 950, 1.0 + 0.08 * ease(lt_ / 2))
        vignette(c, 0.7)
    elif s == "whisper":
        yard(c, ts); c.rectangle(0, 0, W, H); fill(c, (0.02, 0.02, 0.08), 0.72); bg_end(c, 5)
        siren(c, t)
        lean = ease((t - m["scene_t0"]) / 1.5)
        draw_char(c, "bern", 540, 2250 - 120 * lean, 3.4 + 0.4 * lean, t, {"expr": "sad", "hat_off": True, "tag": "0,3", "mouth": mouth(m, t, "bern"), "glow": 0.3})
        draw_char(c, "pol1", 1150, 2300, 2.6, t, {"expr": "angry", "arms": "point"})
        vignette(c, 0.8)
        if o.get("whisp") and lt_ > m["dur"] - 1.3: stamp(c, "SALLE 0 ?", m["t1"] - 1.3, t)
    elif s == "tablet":
        office(c, 0); bg_end(c, 6); c.rectangle(0, 0, W, H); fill(c, (0, 0, 0), 0.4)
        c.save(); c.translate(540, 1000); c.rotate(0.03)
        rrect(c, -440, -560, 880, 1120, 50); fill(c, hx("101012")); rrect(c, -405, -525, 810, 1050, 26); fill(c, hx("0d1b2a"))
        rrect(c, -405, -525, 810, 120, 26); fill(c, hx("b71c1c")); text(c, "SYSTÈME DES MOYENNES", 0, -465, 46, (1, 1, 1))
        text(c, "ACCÈS PROVISEUR — CONFIDENTIEL", 0, -360, 30, hx("ff8a80"), "Poppins Bold")
        rows = [("Proviseur", "-4", "20", True), ("M. Bernard", "16", "0,3", True), ("Mme Lopez", "9", "13", True), ("Élève #4471", "7", None, False)]
        tap = lt_ > 2.0
        for i, (nm, a, b, mod) in enumerate(rows):
            y = -250 + i * 170; hot = i == 3
            rrect(c, -370, y, 740, 140, 18); fill(c, hx("3a1010") if hot and tap else hx("16283d"))
            text(c, nm, -340, y + 48, 40, (1, 1, 1), "Poppins Bold", anchor="l")
            if mod:
                text(c, a, -340, y + 100, 34, (0.6, 0.65, 0.7), "Poppins Bold", anchor="l")
                c.move_to(-340, y + 100); c.line_to(-340 + 22 * len(a) + 10, y + 100); c.set_source_rgb(1, 0.3, 0.3); c.set_line_width(4); c.stroke()
                text(c, "→ " + b, -280 + 22 * len(a), y + 100, 34, hx("4cd964"), "Poppins Bold", anchor="l")
                text(c, "MODIFIÉ", 340, y + 70, 28, hx("ffb300"), "Poppins Bold", anchor="r")
            else:
                text(c, "4" if tap else "7", 330, y + 70, 80, hx("ff3b30") if tap else hx("ff9f0a"), anchor="r")
        fy = 260 + 30 * math.sin(min(lt_, 2.0) * 6) if not tap else 255  # doigt
        box(c, -60, fy, 90, 420, 20, SKIN[4], 30)
        c.restore()
        if tap and lt_ < 2.3: shake = 10
        cam = (540, 1000, 1.0 + 0.1 * ease(lt_ / 3.5))
    elif s == "run":
        hallway(c, ts); c.rectangle(0, 0, W, H); fill(c, (0.02, 0.02, 0.1), 0.55); bg_end(c, 4)
        siren(c, t)
        door = lt_ > 0.62 * m["dur"]
        if not door:
            draw_char(c, "pol1", 300, 1500, 0.9, t, {"walk": 2.5, "expr": "angry"}); draw_char(c, "pol2", 780, 1500, 0.9, t, {"walk": 2.5, "expr": "angry"})
            draw_char(c, "hero", 540, 1950 + 40 * ease(lt_ / 2), 2.2, t, {"walk": 3, "expr": "shock", "tag": "4", "glow": 0.8})
            cam = (540, 1150, 1.0 + 0.1 * ease(lt_ / 2))
        else:
            c.rectangle(0, 0, W, H); fill(c, (0, 0, 0), 0.75)
            box(c, 270, 520, 540, 1000, 30, hx("2b2b33"), 10)
            for k in range(8):
                g = 0.5 + 0.5 * math.sin(t * 6 + k)
                c.rectangle(270, 1515, 540, 10 + k * 6); fill(c, hx("7cf7ff"), 0.08 * g)
            rrect(c, 380, 640, 320, 130, 12); fill(c, hx("0a0a0a"))
            text(c, "SALLE 0", 540, 705, 64, hx("7cf7ff"), stroke=0)
            c.arc(740, 1030, 26, 0, 2 * math.pi); fill(c, hx("c9a227"))
            cam = (540, 1020, 1.0 + 0.25 * ease((lt_ - 0.62 * m["dur"]) / 1.5))
    elif s == "end":
        sky(c, hx("ffb300"), hx("ff6f00"))
        for k in range(14):
            a = k * math.pi / 7 + ts * 0.4; c.move_to(W / 2, 900); c.line_to(W / 2 + 1500 * math.cos(a), 900 + 1500 * math.sin(a)); c.line_to(W / 2 + 1500 * math.cos(a + 0.18), 900 + 1500 * math.sin(a + 0.18)); c.close_path(); fill(c, (1, 1, 1), 0.12)
        draw_char(c, "hero", 540, 1800, 1.9, t, {"arms": "wave", "expr": "happy", "tag": "4"})
        k = back(ts / 0.5); c.save(); c.translate(W / 2, 420); c.scale(k, k)
        text(c, "PARTIE 2", 0, 0, 150, (1, 1, 1), stroke=18); text(c, "BIENTÔT", 0, 150, 110, hx("ffeb3b"), stroke=16); c.restore()
    return cam, shake

PHONE_MSGS = [("img", None), ("txt", "MDRRRRR 0,3"), ("txt", "il a moins que mon chien"), ("txt", "le chapeau c'était pour ça"), ("txt", "LE GOAT DE LA NULLITÉ"), ("txt", "partagez partout")]
def draw_phone(c, ts):
    c.save(); c.translate(W / 2, 1000); c.rotate(-0.04)
    rrect(c, -330, -660, 660, 1320, 70); fill(c, hx("111111")); rrect(c, -305, -635, 610, 1270, 55); fill(c, hx("ece5dd"))
    rrect(c, -305, -635, 610, 150, 55); fill(c, hx("075e54")); c.rectangle(-305, -540, 610, 55); fill(c, hx("075e54"))
    text(c, "TOUTE LA VILLE", -240, -560, 40, (1, 1, 1), "Poppins Bold", anchor="l")
    n = 1200 + int(ts * 2900); text(c, f"{n:,} membres".replace(",", " "), -240, -510, 26, (0.85, 1, 0.9), "Poppins Bold", anchor="l")
    y = -450
    for i, (kind, s) in enumerate(PHONE_MSGS):
        a = ease((ts - i * 0.45) / 0.25)
        if a <= 0: break
        if kind == "img":
            rrect(c, -270, y, 380, 330, 18); fill(c, (1, 1, 1), a)
            c.save(); rrect(c, -255, y + 15, 350, 300, 12); c.clip(); yard_mini(c, -255, y + 15); c.restore()
            y += 350
        else:
            sx = -270 if i % 2 else -270 + max(0, 540 - tw - 50)
            s2 = s.replace(" 💀", " ☠")
            c.select_font_face("Poppins Bold"); c.set_font_size(42); tw = min(c.text_extents(s2)[4], 470)
            rrect(c, sx, y, tw + 50, 84, 18); fill(c, hx("dcf8c6") if i % 2 == 0 else (1, 1, 1), a)
            text(c, s2, sx + 25, y + 42, 42, (0.1, 0.1, 0.1), "Poppins Bold", anchor="l", alpha=a)
            y += 102
    c.restore()

def yard_mini(c, x, y):
    c.save(); c.translate(x, y); c.scale(350 / W, 300 / 700); c.translate(0, -700)
    yard(c, 0); draw_char(c, "bern", 540, 1500, 2.2, 0, {"expr": "shock", "hat_off": True, "tag": "0,3"})
    c.restore()

def subtitle(c, t):
    cur = None
    for m in META:
        if m["t0"] - 0.05 <= t <= m["t1"] + 0.25:
            for (wt, w) in words(m):
                if t >= wt: cur = (wt, w, m["who"])
    if not cur: return
    wt, w, who = cur; k = back((t - wt) / 0.16); sc = 1.25 - 0.25 * k
    col = (1, 1, 1) if who == "narr" else hx("ffe14d")
    c.save(); c.translate(W / 2, 1300); c.scale(sc, sc)
    c.select_font_face("Poppins Black"); size = 100
    c.set_font_size(size)
    while c.text_extents(w)[4] > 940: size -= 6; c.set_font_size(size)
    text(c, w, 4, 6, size, (0, 0, 0), stroke=22, scol=(0, 0, 0), alpha=0.35)
    text(c, w, 0, 0, size, col, stroke=16)
    c.restore()

def badge(c):
    rrect(c, 40, 90, 230, 62, 14); fill(c, (0.05, 0.05, 0.08), 0.9)
    rrect(c, 40, 90, 230, 62, 14); c.set_source_rgb(*hx("ffe14d")); c.set_line_width(4); c.stroke()
    text(c, "PARTIE  1", 155, 121, 38, hx("ffe14d"))

# ---------- rendu ----------
surf = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H)
_x = np.arange(256) / 255.0
GRADE = np.clip((_x + 0.12 * np.sin(2 * np.pi * _x) * (_x * (1 - _x)) * 4) * 255 * 1.02, 0, 255).astype(np.uint8)  # légère courbe en S
cam_state = None; last_scene = None; cut_t = 0
def frame(t):
    global cam_state, last_scene, cut_t
    c = cairo.Context(surf)
    m = line_at(t)
    if m["scene"] != last_scene: last_scene = m["scene"]; cut_t = t; cam_state = None
    # 1er passage : cible caméra (dessin jeté), 2e : dessin réel
    if cam_state is None:  # nouvelle scène : on calcule la cible avant de dessiner
        c.push_group(); tgt, shake = scene(c, m, t); c.pop_group(); cam_state = list(tgt)
    tgt, shake = frame.prev if getattr(frame, "prev", None) and frame.prev_scene == m["scene"] else (cam_state, 0)
    for i in range(3): cam_state[i] += (tgt[i] - cam_state[i]) * 0.12
    punch = 0.07 * (1 - ease((t - cut_t) / 0.3))
    cx, cy, z = cam_state; z += punch
    cx += 6 * math.sin(t * 0.9); cy += 5 * math.sin(t * 1.3 + 1)
    rnd = random.Random(int(t * 30))
    c.save(); c.translate(W / 2 + rnd.uniform(-shake, shake), H / 2 + rnd.uniform(-shake, shake)); c.scale(z, z); c.translate(-cx, -cy)
    c.set_source_rgb(0, 0, 0); c.paint()
    DOF["on"] = True; DOF["done"] = False; c.push_group()
    frame.prev = scene(c, m, t); frame.prev_scene = m["scene"]
    if not DOF["done"]: c.pop_group_to_source(); c.paint()
    DOF["on"] = False; c.restore()
    surf.flush(); arr = np.ndarray((H, W, 4), np.uint8, buffer=surf.get_data())
    gl = m["opt"].get("glitch")
    if (m["scene"] == "hook" and t - m["t0"] > 0.5 and glitch_on(t, 0.45)) or (m["scene"] == "office" and ((gl == "hold" and glitch_on(t, 0.75)) or (gl is True and t - m["t0"] > 0.55 * m["dur"] and glitch_on(t)))):
        rg = random.Random(int(t * 30))
        arr[:, :, 2] = np.roll(arr[:, :, 2], rg.randint(8, 22), axis=1); arr[:, :, 0] = np.roll(arr[:, :, 0], -rg.randint(8, 22), axis=1)
        for _ in range(5):
            y0 = rg.randint(0, H - 120); hh = rg.randint(20, 120); arr[y0:y0 + hh] = np.roll(arr[y0:y0 + hh], rg.randint(-80, 80), axis=1)
    if m["opt"].get("rewind"):
        g = cv2.cvtColor(arr[:, :, :3], cv2.COLOR_BGR2GRAY); arr[:, :, :3] = (arr[:, :, :3] * 0.5 + g[:, :, None] * 0.5).astype(np.uint8)
        arr[::6] = (arr[::6] * 0.6).astype(np.uint8)
    arr[:, :, :3] = cv2.LUT(arr[:, :, :3], GRADE)
    surf.mark_dirty()
    if m["opt"].get("rewind"):
        for k in range(2):
            x0 = 900 + k * 60; c.move_to(x0, 110); c.line_to(x0 - 55, 140); c.line_to(x0, 170); c.close_path(); fill(c, (1, 1, 1))
        text(c, "RETOUR EN ARRIÈRE", 540, 260, 54, (1, 1, 1), stroke=8)
    if m["scene"] != "end": badge(c)
    subtitle(c, t)
    return surf

def render_still(t, path):
    global last_scene; last_scene = None
    frame(t); surf.write_to_png(path)

def mix():
    n = int((TOTAL + 0.5) * SR); voice = np.zeros(n, np.float32); fx = np.zeros(n, np.float32)
    def put(buf, a, t):
        i = int(t * SR); a = a[: n - i]; buf[i:i + len(a)] += a
    rng = np.random.default_rng(1)
    def whoosh(d=1.2):
        k = int(d * SR); nz = rng.standard_normal(k).astype(np.float32)
        nz = np.convolve(nz, np.ones(25) / 25, "same"); e = np.sin(np.linspace(0, np.pi, k)) ** 2; return nz * e * 1.2
    def boom(d=1.4):
        k = int(d * SR); tt = np.arange(k) / SR; f = 70 * np.exp(-tt * 1.5) + 35
        return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 2.5) * 0.9 + rng.standard_normal(k) * np.exp(-tt * 30) * 0.3).astype(np.float32)
    def click():
        k = int(0.12 * SR); return (rng.standard_normal(k) * np.exp(-np.arange(k) / SR * 60) * 0.6).astype(np.float32)
    def swoosh_cut():
        k = int(0.25 * SR); nz = rng.standard_normal(k).astype(np.float32); nz = np.convolve(nz, np.ones(9) / 9, "same"); return nz * np.linspace(0.25, 0, k)
    for m in META:
        put(voice, np.load(f"{LD}/{m['i']:02d}.npy"), m["t0"])
        sfx = m["opt"].get("sfx")
        if sfx == "whoosh": put(fx, whoosh(1.6), m["t0"] - 0.2)
        if sfx == "boom": put(fx, boom() * 0.6, m["t0"] - 0.4)
        if m["opt"].get("click"): put(fx, click(), m["t1"] + 0.05)
        if sfx == "glitch":
            for k in range(6):
                d = rng.uniform(0.05, 0.15); q = (rng.standard_normal(int(d * SR)) > 0).astype(np.float32) * 2 - 1
                put(fx, q * 0.25 * np.repeat(rng.uniform(0.3, 1, int(d * SR) // 400 + 1), 400)[:len(q)], m["t0"] + 0.55 * m["dur"] + k * 0.18)
        if sfx == "rewind":
            k = int(1.0 * SR); x = np.arange(k) / SR; f = 1800 * np.exp(-x * 2.5) + 200
            put(fx, (np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.08 * np.sin(np.pi * x / 1.0)).astype(np.float32), m["s"])
        if sfx == "siren":
            k = int(2.4 * SR); x = np.arange(k) / SR; f = 700 + 250 * np.sign(np.sin(2 * np.pi * 1.6 * x))
            put(fx, (np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.18 * np.minimum(1, (k - np.arange(k)) / (0.5 * SR))).astype(np.float32), m["s"])
        if m["i"] and META[m["i"] - 1]["scene"] != m["scene"]: put(fx, swoosh_cut(), m["s"])
    # musique : petite boucle pizzicato + basse, 100 bpm
    tt = np.arange(n) / SR; beat = 60 / 100; mus = np.zeros(n, np.float32)
    prog = [(261.6, 329.6, 392.0), (220.0, 261.6, 329.6), (174.6, 220.0, 261.6), (196.0, 246.9, 293.7)]
    step = beat / 2; k = 0; tcur = 0.0
    while tcur < TOTAL:
        ch = prog[int(tcur / (beat * 4)) % 4]; f = ch[k % 3] * (2 if k % 4 == 3 else 1)
        i = int(tcur * SR); L = int(0.35 * SR); x = np.arange(min(L, n - i)) / SR
        mus[i:i + len(x)] += (np.sin(2 * np.pi * f * x) + 0.3 * np.sin(4 * np.pi * f * x)) * np.exp(-x * 9) * 0.35
        if k % 2 == 0:
            xb = np.arange(min(int(beat * SR), n - i)) / SR; mus[i:i + len(xb)] += np.sin(2 * np.pi * ch[0] / 2 * xb) * np.exp(-xb * 4) * 0.5
        k += 1; tcur += step
    duck = np.convolve((np.abs(voice) > 0.02).astype(np.float32), np.ones(4000) / 4000, "same")
    out = voice + fx * 0.8 + mus * (0.16 - 0.08 * np.clip(duck * 3, 0, 1))
    out = np.tanh(out * 1.1) * 0.95
    import wave
    with wave.open("/tmp/vid/mix.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype(np.int16).tobytes())
    print("mix ok", round(TOTAL, 1))

if __name__ == "__main__":
    if sys.argv[1] == "mix": mix(); sys.exit()
    if sys.argv[1] == "stills":
        for tt in sys.argv[2:]: render_still(float(tt), f"/tmp/vid/still_{float(tt):05.1f}.png")
        print("TOTAL", round(TOTAL, 2))
    else:
        out = sys.argv[2]
        p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                              "-i", "/tmp/vid/mix.wav", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
        n = int(TOTAL * FPS)
        for k in range(n):
            frame(k / FPS); surf.flush(); p.stdin.write(bytes(surf.get_data()))
            if k % 300 == 0: print(k, "/", n, flush=True)
        p.stdin.close(); p.wait(); print("ok", out)
