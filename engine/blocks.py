"""Primitives de dessin et personnages en blocs (extraits du prototype, pilotés par des fiches « look »)."""
import math, random
try: import cairocffi as cairo  # Linux / Mac
except ImportError: import cairo  # Windows : pycairo embarque la bibliothèque cairo

W, H = 1080, 1920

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
    try: v = float(s.replace(",", ".").rstrip(" %€"))
    except ValueError: return hx("ffd60a")
    return hx("4cd964") if v >= 14 else hx("ffd60a") if v >= 10 else hx("ff9f0a") if v >= 5 else hx("ff3b30")

def draw_tag(c, s, cx, cy, u, sc=1.0, glow=0, label=""):
    """Statut affiché au-dessus de la tête (prix, score, %…). label : petit préfixe facultatif."""
    if sc <= 0.01: return
    c.save(); c.translate(cx, cy); c.scale(sc, sc)
    col = tag_col(s); fs = 0.62 * u
    c.select_font_face("Poppins Black"); c.set_font_size(fs); tw = c.text_extents(s)[4]
    lw = 0
    if label: c.select_font_face("Poppins Bold"); c.set_font_size(fs * 0.38); lw = c.text_extents(label)[4] + 0.12 * u
    w = tw + lw + 0.6 * u; h = 0.92 * u
    if glow:
        for k in range(6, 0, -1):
            rrect(c, -w / 2 - k * 6, -h / 2 - k * 6, w + k * 12, h + k * 12, h / 2 + k * 6); fill(c, col, 0.06 * glow)
    rrect(c, -w / 2, -h / 2, w, h, 0.22 * u); fill(c, (0.06, 0.06, 0.09), 0.92)
    rrect(c, -w / 2, -h / 2, w, h, 0.22 * u); c.set_line_width(0.07 * u); c.set_source_rgb(*col); c.stroke()
    if label: text(c, label, -w / 2 + 0.3 * u, 0, fs * 0.38, (0.75, 0.75, 0.8), "Poppins Bold", anchor="l")
    text(c, s, -w / 2 + 0.3 * u + lw, -0.02 * u, fs, col, anchor="l")
    c.restore()

def arm(c, px, py, u, ang, shirt, skin, d):
    c.save(); c.translate(px, py); c.rotate(math.radians(ang))
    w, h = 0.95 * u, 2.0 * u
    box(c, -w / 2, 0, w, h * 0.62, d, shirt); box(c, -w / 2, h * 0.62, w, h * 0.38, d, skin, 0.12 * u)
    c.restore()

def draw_char(c, name, x, gy, s, t, st=None):
    """st : expr (normal/angry/sad/shock/smug/laugh/evil/happy), mouth 0-1, arms, walk, tag (texte ou None), tag_sc, hat_off, glow, tint"""
    p = name if isinstance(name, dict) else CH[name]; st = st or {}
    s *= p.get("size", 1); u = 60 * s; d = 0.32 * u
    ph = (p.get("seed", 0) if isinstance(name, dict) else sum(map(ord, name))) % 100 / 15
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
        tg = st["tag"] if "tag" in st else p.get("score")
        if tg: draw_tag(c, tg, x, top - 0.75 * u, u, st.get("tag_sc", 1), st.get("glow", 0))
    return dict(head=(x, ht + hh / 2), top=top, u=u)

