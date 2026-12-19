"""Assemble les clips de scènes en vidéo finale + SRT + contrôle qualité.
Usage : python3 assemble.py job.json
job = {"clips": [{"mp4", "srt"}], "out", "srt", "qc", "music": true}
"""
import json, os, re, subprocess, sys, tempfile, wave
import numpy as np

SR = 44100

def probe(p):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height,r_frame_rate", "-of", "json", p], capture_output=True, text=True)
    return json.loads(r.stdout) if r.returncode == 0 else None

def music(total):
    n = int(total * SR); mus = np.zeros(n, np.float32); beat = 60 / 92
    prog = [(220.0, 261.6, 329.6), (174.6, 220.0, 261.6), (196.0, 246.9, 293.7), (164.8, 196.0, 246.9)]
    k, t = 0, 0.0
    while t < total:
        ch = prog[int(t / (beat * 4)) % 4]; f = ch[k % 3] * (2 if k % 4 == 3 else 1); i = int(t * SR)
        x = np.arange(min(int(0.4 * SR), n - i)) / SR; mus[i:i + len(x)] += (np.sin(2 * np.pi * f * x) + 0.3 * np.sin(4 * np.pi * f * x)) * np.exp(-x * 7) * 0.3
        if k % 2 == 0:
            xb = np.arange(min(int(beat * SR), n - i)) / SR; mus[i:i + len(xb)] += np.sin(2 * np.pi * ch[0] / 2 * xb) * np.exp(-xb * 3) * 0.4
        k += 1; t += beat / 2
    return mus

def main(path):
    job = json.load(open(path, encoding="utf-8")); errors = []
    clips = job["clips"]
    missing = [c["mp4"] for c in clips if not os.path.exists(c["mp4"])]
    if missing: raise SystemExit(json.dumps({"ok": False, "error": f"clips manquants : {missing}"}))
    tmp = tempfile.mkdtemp()
    lst = os.path.join(tmp, "list.txt")
    with open(lst, "w", encoding="utf-8") as f:
        for c in clips: f.write(f"file '{os.path.abspath(c['mp4']).replace(os.sep, '/')}'\n")  # Windows : barres obliques pour ffmpeg
    joined = os.path.join(tmp, "joined.mp4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", joined], check=True)
    total = float(probe(joined)["format"]["duration"])
    # musique sous les voix (générée, donc libre de droits), puis normalisation du volume
    args = ["ffmpeg", "-y", "-loglevel", "error", "-i", joined]
    if job.get("music", True):
        mw = os.path.join(tmp, "music.wav")
        with wave.open(mw, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((music(total) * 0.9 * 32767).astype(np.int16).tobytes())
        args += ["-i", mw, "-filter_complex", "[1:a]volume=0.10[m];[0:a][m]sidechaincompress=threshold=0.03:ratio=6:release=400[duck];[0:a][duck]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5[a]", "-map", "0:v", "-map", "[a]"]
    else:
        args += ["-af", "loudnorm=I=-14:TP=-1.5"]
    args += ["-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "44100", "-movflags", "+faststart", job["out"]]
    subprocess.run(args, check=True)
    # SRT global
    def parse_t(s): h, m, rest = s.split(":"); sec, ms = rest.split(","); return int(h) * 3600 + int(m) * 60 + int(sec) + int(ms) / 1000
    def fmt(x): h, r = divmod(x, 3600); m, s = divmod(r, 60); return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s % 1) * 1000)) % 1000:03d}"
    off, idx, out = 0.0, 1, []
    for c in clips:
        d = float(probe(c["mp4"])["format"]["duration"])
        if os.path.exists(c["srt"]):
            for block in open(c["srt"], encoding="utf-8").read().strip().split("\n\n"):
                ls = block.split("\n")
                if len(ls) >= 3:
                    a, b = ls[1].split(" --> "); out.append(f"{idx}\n{fmt(parse_t(a) + off)} --> {fmt(parse_t(b) + off)}\n" + "\n".join(ls[2:])); idx += 1
        off += d
    open(job["srt"], "w", encoding="utf-8").write("\n\n".join(out) + "\n")
    print(json.dumps(qc(job["out"], job["srt"], off, job.get("expect_black", 1.0))))

def qc(mp4, srt, expected, expect_black):
    """Contrôle qualité automatique (section 11). Une vidéo n'est jamais déclarée bonne si un contrôle échoue."""
    checks = []
    def add(name, ok, detail): checks.append({"name": name, "ok": bool(ok), "detail": detail})
    p = probe(mp4)
    add("Vidéo lisible", p is not None, "ffprobe OK" if p else "ffprobe échoue")
    if p:
        v = next((s for s in p["streams"] if s["codec_type"] == "video"), None); a = next((s for s in p["streams"] if s["codec_type"] == "audio"), None)
        add("Résolution 1080×1920", v and v["width"] == 1080 and v["height"] == 1920, f"{v and v['width']}×{v and v['height']}")
        fr = v and eval(v["r_frame_rate"]); add("30 images/s", v and abs(fr - 30) < 0.1, f"{fr}")
        dur = float(p["format"]["duration"]); add("Durée correcte", abs(dur - expected) < 1.0, f"{dur:.1f} s (attendu {expected:.1f} s)")
        add("Durée 55–90 s recommandée", 50 <= dur <= 100, f"{dur:.1f} s")
        add("Audio présent", a is not None, a["codec_name"] if a else "aucune piste audio")
        bd = subprocess.run(["ffmpeg", "-i", mp4, "-vf", "blackdetect=d=0.5:pix_th=0.08", "-an", "-f", "null", "-"], capture_output=True, text=True).stderr
        black = sum(float(x) for x in re.findall(r"black_duration:([\d.]+)", bd))
        add("Pas d'écran noir involontaire", black <= expect_black, f"{black:.1f} s de noir (toléré {expect_black:.1f} s pour les fondus)")
        vd = subprocess.run(["ffmpeg", "-i", mp4, "-af", "volumedetect", "-vn", "-f", "null", "-"], capture_output=True, text=True).stderr
        mean = re.search(r"mean_volume: (-?[\d.]+)", vd); mx = re.search(r"max_volume: (-?[\d.]+)", vd)
        mean, mx = (float(mean.group(1)) if mean else -99), (float(mx.group(1)) if mx else -99)
        add("Volume cohérent", -28 <= mean <= -8 and mx <= 0, f"moyen {mean} dB, crête {mx} dB")
    n_sub = open(srt, encoding="utf-8").read().count(" --> ") if os.path.exists(srt) else 0
    add("Sous-titres présents", n_sub > 0, f"{n_sub} sous-titres")
    return {"ok": all(c["ok"] for c in checks), "checks": checks}

if __name__ == "__main__":
    main(sys.argv[1])
