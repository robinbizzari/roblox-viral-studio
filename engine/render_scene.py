"""Rend UNE scène (objet JSON validé côté appli) en clip MP4 avec voix, bruitages et sous-titres.

Usage : python3 render_scene.py job.json
job = {scene, cast: {nom: look}, audio: [{who, text, wav, dur}], out, srt, meta, fps?, quality?}
Le clip est autonome : on peut régénérer une scène sans toucher aux autres.
"""
import json, math, random, re, subprocess, sys, wave
import numpy as np, cv2
try: import cairocffi as cairo
except ImportError: import cairo
from blocks import W, H, hx, ease, back, text, rrect, fill, draw_char
import sets as S

SR = 44100
NARR = {"narrateur", "narrator", "narration"}

# ---------- lecture du JSON de scène ----------
LOCS = [  # (mots-clés, fonction, premier plan)
    (("chambre",), S.bedroom, None), (("cuisine",), S.kitchen, S.kitchen_fg), (("boulangerie",), S.bakery, None),
    (("piscine",), S.pool, None), (("prison", "cellule"), S.prison, S.prison_fg), (("bureau",), S.office, S.office_fg),
    (("couloir",), S.hallway, None), (("classe", "salle de"), S.classroom, None), (("cour",), S.yard, None),
    (("fin", "générique"), S.end_screen, None), (("rue", "ville", "quartier", "place"), S.street, None),
]

def location(loc):
    l = loc.lower()
    mood = "nuit" if "nuit" in l else ("soleil" if any(k in l for k in ("plein jour", "soleil", "ensoleill")) else "jour")
    for keys, fn, fg in LOCS:
        if any(k in l for k in keys): return fn, fg, mood
    return S.street, None, mood

EXPR = [  # (mots de l'émotion, expression de celui qui parle, expression des autres)
    (("colère", "rage", "énerv"), "angry", "shock"), (("terreur", "panique", "peur", "inquiét", "malaise", "frisson"), "shock", "shock"),
    (("tristesse", "triste"), "sad", "sad"), (("comique", "humour", "drôle"), "laugh", "laugh"),
    (("révélation", "choc", "suspense", "surprise"), "shock", "shock"), (("émerveill", "soulag", "joie"), "happy", "happy"),
    (("tension",), "angry", "sad"),
]
def expressions(emotion):
    e = emotion.lower()
    for keys, a, b in EXPR:
        if any(k in e for k in keys): return a, b
    return "normal", "normal"

def look(l):
    """Fiche look (couleurs en hex) → dict utilisable par draw_char."""
    p = dict(l)
    for k in ("skin", "shirt", "pants", "haircol"):
        if isinstance(p.get(k), str): p[k] = hx(p[k])
    for k in ("hat", "outfit"):
        if not p.get(k): p.pop(k, None)
    p.setdefault("hair", "short"); p.setdefault("haircol", hx("3a2618"))
    return p

TIME = re.compile(r"\b(\d{1,2}):(\d{2})\b")
TAG = re.compile(r"\[([^\]:]{1,40}):\s*([^\]]{1,12})\]")  # [Nom: valeur] → statut affiché au-dessus de la tête

# ---------- audio ----------
def read_wav(p):
    with wave.open(p) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        if w.getnchannels() == 2: a = a.reshape(-1, 2).mean(1)
        if w.getframerate() != SR: a = np.interp(np.linspace(0, len(a) - 1, int(len(a) * SR / w.getframerate())), np.arange(len(a)), a).astype(np.float32)
    return a

rng = np.random.default_rng(3)
def sfx(name, dur=1.2):
    k = int(dur * SR); x = np.arange(k) / SR
    if name == "siren": f = 700 + 250 * np.sign(np.sin(2 * np.pi * 1.6 * x)); return np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.2 * np.minimum(1, (k - np.arange(k)) / (0.4 * SR))
    if name == "boom": f = 70 * np.exp(-x * 1.5) + 35; return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 2.5) * 0.6 + rng.standard_normal(k) * np.exp(-x * 30) * 0.2
    if name == "whoosh": nz = np.convolve(rng.standard_normal(k), np.ones(25) / 25, "same"); return nz * np.sin(np.linspace(0, np.pi, k)) ** 2 * 1.0
    if name == "clang":
        out = np.zeros(k)
        for t0 in np.arange(0, dur - 0.3, 0.32):
            i = int(t0 * SR); n = min(int(0.3 * SR), k - i); xx = np.arange(n) / SR
            out[i:i + n] += sum(np.sin(2 * np.pi * f * xx) for f in (523, 1371, 2210)) * np.exp(-xx * 12) * 0.12
        return out
    if name == "bell":
        out = np.zeros(k)
        for j in range(3):
            i = int(j * 0.9 * SR); n = min(int(1.5 * SR), k - i); xx = np.arange(n) / SR
            if n > 0: out[i:i + n] += (np.sin(2 * np.pi * 392 * xx) + 0.5 * np.sin(2 * np.pi * 784 * xx)) * np.exp(-xx * 2.2) * 0.25
        return out
    if name == "click": return rng.standard_normal(k) * np.exp(-x * 60) * 0.5
    return np.zeros(k)

# ---------- rendu ----------
def main(job_path):
    job = json.load(open(job_path, encoding="utf-8"))
    sc, cast, fps = job["scene"], {k: look(v) for k, v in job["cast"].items()}, job.get("fps", 30)
    bgfn, fgfn, mood = location(sc["location"])
    cam_txt = sc["camera"].lower(); act = (sc["action"] + " " + sc["visual_prompt"]).lower()
    tr = sc["transition"].lower()

    # timeline : narration puis répliques, dans l'ordre ; durée = audio réel (synchronisation)
    t, lines = 0.3, []
    for a in job["audio"]:
        lines.append({**a, "t0": t, "t1": t + a["dur"]}); t += a["dur"] + 0.22
    end_pad = 0.9 if ("fondu" in tr) else 0.45
    total = max(t - 0.22 + end_pad, sc["duration"] if not lines else 0, 1.0)
    for ln in lines:
        e = read_wav(ln["wav"]); n = int(len(e) / SR * fps) + 1
        env = np.array([np.sqrt(np.mean(e[int(k * SR / fps): int((k + 1) * SR / fps)] ** 2) + 1e-9) for k in range(n)])
        ln["env"] = np.clip(env / (env.max() + 1e-6) * 1.4, 0, 1)
        ws = ln["text"].split(); wt = [len(w) + (4 if w[-1] in ",.…!?:" else 0) + 2 for w in ws]; tot = sum(wt); acc = 0; ln["words"] = []
        for w, k in zip(ws, wt): ln["words"].append((ln["t0"] + acc / tot * ln["dur"], w)); acc += k

    visible = [n for n in sc["characters"] if n.lower() not in NARR and n in cast][:4]
    xs = {1: [540], 2: [330, 750], 3: [220, 540, 860], 4: [170, 410, 670, 910]}.get(len(visible), [])
    scale = 1.55 if len(visible) <= 2 else 1.25
    pos = {n: x for n, x in zip(visible, xs)}
    sp_expr, other_expr = expressions(sc["emotion"])
    tags = {n.strip(): v.strip() for n, v in TAG.findall(sc["action"] + " " + sc["visual_prompt"])}
    act = TAG.sub("", act)
    tm = TIME.search(act); clock = f"{int(tm.group(1))}:{tm.group(2)}" if tm else None
    tower = clock and any(k in act for k in ("clocher", "horloge", "tour"))
    alarm = clock and not tower
    note_txt = None
    if "mot" in act and lines:
        narr = next((l for l in lines if l["who"].lower() in NARR), None)
        if narr and ":" in narr["text"]: note_txt = narr["text"].rsplit(":", 1)[1].strip(" .…"); note_t0 = narr["t0"] + narr["dur"] * 0.55
    grade = np.clip((np.arange(256) / 255 + 0.12 * np.sin(2 * np.pi * np.arange(256) / 255) * (np.arange(256) / 255 * (1 - np.arange(256) / 255)) * 4) * 255 * 1.02, 0, 255).astype(np.uint8)

    surf = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H); bgs = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    cam = None; max_sub_w = 0
    proc = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgra", "-s", f"{W}x{H}", "-r", str(fps), "-i", "-",
                             "-c:v", "libx264", "-preset", "veryfast", "-crf", str(job.get("crf", 20)), "-pix_fmt", "yuv420p", job["out"] + ".video.mp4"], stdin=subprocess.PIPE)
    nframes = int(round(total * fps))
    for f in range(nframes):
        tt = f / fps
        cur = next((l for l in lines if l["t0"] <= tt <= l["t1"] + 0.15), None)
        speaker = cur["who"] if cur and cur["who"] in pos else None
        # caméra
        wide = "large" in cam_txt or not visible
        if "gros plan" in cam_txt and visible: tgt = (pos[speaker or visible[0]], 1180, 1.75)
        elif speaker: tgt = (pos[speaker] * 0.6 + 540 * 0.4, 1250, 1.35)
        elif "réveil" in cam_txt and alarm: tgt = (800, 1200, 1.5 * min(1, 0.8 + tt / 2))
        elif wide: tgt = (540, 1050, 1.0)
        else: tgt = (540, 1250, 1.18)
        if "zoom lent" in cam_txt: tgt = (tgt[0], tgt[1], tgt[2] + 0.15 * ease(tt / total))
        cam = list(tgt) if cam is None else [c0 + (c1 - c0) * 0.12 for c0, c1 in zip(cam, tgt)]
        shake = 14 * (1 - tt / 0.6) if tt < 0.6 and any(k in cam_txt for k in ("secousse", "brutal")) else 0
        r = random.Random(f)
        def apply(c):
            c.translate(W / 2 + r.uniform(-shake, shake) + 6 * math.sin(tt * 0.9), H / 2 + r.uniform(-shake, shake) + 5 * math.sin(tt * 1.3))
            c.scale(cam[2], cam[2]); c.translate(-cam[0], -cam[1])
        # décor flouté (profondeur de champ)
        bc = cairo.Context(bgs); bc.set_source_rgb(0, 0, 0); bc.paint(); apply(bc)
        bgfn(bc, tt, mood) if bgfn in (S.street, S.bedroom, S.bakery, S.prison, S.end_screen) else bgfn(bc, tt)
        if mood == "nuit" and bgfn not in (S.street, S.bedroom): S.night_tint(bc, 0.5)
        if tower: S.prop_tower(bc, clock, 540, 760)
        bgs.flush(); arr = np.ndarray((H, W, 4), np.uint8, buffer=bgs.get_data())
        sm = cv2.GaussianBlur(cv2.resize(arr, (W // 3, H // 3), interpolation=cv2.INTER_AREA), (0, 0), 2.5)
        arr[:] = cv2.resize(sm, (W, H), interpolation=cv2.INTER_LINEAR); bgs.mark_dirty()
        c = cairo.Context(surf); c.set_source_surface(bgs, 0, 0); c.paint()
        c.save(); apply(c)
        if alarm: S.prop_clock(c, clock, 870, 1150)
        for n in visible:
            talking = speaker == n
            m = float(cur["env"][min(int((tt - cur["t0"]) * fps), len(cur["env"]) - 1)]) if talking and tt <= cur["t1"] else 0
            st = {"expr": sp_expr if talking else other_expr, "mouth": m}
            if n in tags: st.update(tag=tags[n], glow=0.6 if talking else 0.3)
            if "casserole" in act and n == visible[0]: st["arms"] = "up"
            if "flacon" in act and talking: st["arms"] = "point"
            info = draw_char(c, cast[n], pos[n], 1720, scale * (1.06 if talking else 1), tt, st)
            if "casserole" in act and n == visible[0]: S.prop_pan(c, pos[n] + 120, info["top"] - 60, tt)
            if "flacon" in act and talking: S.prop_bottle(c, pos[n] + 200, 1300)
        if fgfn: fgfn(c)
        c.restore()
        if note_txt and tt >= note_t0: S.prop_note(c, note_txt, note_t0, tt)
        # sous-titres mot par mot (zone sûre TikTok : ni en haut, ni dans le quart bas, ni sous les boutons à droite)
        if cur:
            w_ = None
            for wt0, w in cur["words"]:
                if tt >= wt0: w_ = (wt0, w)
            if w_:
                k = back((tt - w_[0]) / 0.16); scs = 1.25 - 0.25 * k
                col = (1, 1, 1) if cur["who"].lower() in NARR else hx("ffe14d")
                c.save(); c.translate(W / 2 - 40, 1400); c.scale(scs, scs)  # sous les visages, au-dessus des boutons TikTok
                c.select_font_face("Poppins Black"); size = 100; c.set_font_size(size)
                while c.text_extents(w_[1])[4] > 820: size -= 6; c.set_font_size(size)
                max_sub_w = max(max_sub_w, c.text_extents(w_[1])[4] * 1.0)
                text(c, w_[1], 4, 6, size, (0, 0, 0), stroke=22, alpha=0.35); text(c, w_[1], 0, 0, size, col, stroke=16)
                c.restore()
        # transitions de fin
        if "flash" in tr and tt > total - 0.3: c.rectangle(0, 0, W, H); fill(c, (1, 1, 1), ease((tt - total + 0.3) / 0.3))
        if "fondu" in tr and tt > total - 0.8: c.rectangle(0, 0, W, H); fill(c, (0, 0, 0), ease((tt - total + 0.8) / 0.8))
        surf.flush(); a = np.ndarray((H, W, 4), np.uint8, buffer=surf.get_data()); a[:, :, :3] = cv2.LUT(a[:, :, :3], grade)
        proc.stdin.write(bytes(surf.get_data()))
    proc.stdin.close()
    if proc.wait(): raise SystemExit("échec de l'encodage vidéo")

    # audio de la scène
    n = int(total * SR) + 1; mix = np.zeros(n, np.float32)
    def put(a, t0, g=1.0):
        i = max(0, int(t0 * SR)); a = np.asarray(a, np.float32)[: n - i] * g; mix[i:i + len(a)] += a
    for ln in lines: put(read_wav(ln["wav"]), ln["t0"])
    for name in sc["sound_effects"]:
        name = name.lower()
        if name == "bell": put(sfx("bell", 3.2), lines[-1]["t0"] if lines else 0.2)
        elif name == "clang": put(sfx("clang", min(3.0, total)), 0.1)
        elif name == "siren": put(sfx("siren", min(2.6, total)), 0.05)
        else: put(sfx(name), 0.05 if name != "boom" else (lines[-1]["t0"] - 0.3 if lines else 0.1))
    mix = np.tanh(mix * 1.05) * 0.95
    with wave.open(job["out"] + ".wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype(np.int16).tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", job["out"] + ".video.mp4", "-i", job["out"] + ".wav", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ac", "2", "-shortest", job["out"]], check=True)
    import os
    os.remove(job["out"] + ".video.mp4"); os.remove(job["out"] + ".wav")

    # sous-titres SRT (relatifs à la scène ; l'assemblage les décale)
    def ts(x): h, r_ = divmod(x, 3600); m, s = divmod(r_, 60); return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int((s % 1) * 1000):03d}"
    with open(job["srt"], "w", encoding="utf-8") as fsrt:
        for i, ln in enumerate(lines, 1):
            who = "" if ln["who"].lower() in NARR else f"{ln['who']} : "
            fsrt.write(f"{i}\n{ts(ln['t0'])} --> {ts(ln['t1'])}\n{who}{ln['text']}\n\n")
    json.dump({"duration": total, "frames": nframes, "lines": [{k: l[k] for k in ("who", "text", "t0", "t1")} for l in lines],
               "visible": visible, "location_preset": bgfn.__name__, "mood": mood, "max_subtitle_width": max_sub_w}, open(job["meta"], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps({"ok": True, "duration": total}))

if __name__ == "__main__":
    main(sys.argv[1])
