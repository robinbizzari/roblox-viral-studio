import json, os, sys
import numpy as np
from kokoro_onnx import Kokoro
sys.path.insert(0, os.path.dirname(__file__))
from script import LINES, VOICES, CROWD

OUT = "/tmp/vid/lines"; os.makedirs(OUT, exist_ok=True)
SR = 44100
K = Kokoro("/tmp/kok/kokoro.onnx", "/tmp/kok/voices.bin")

def tts(text, blend, speed):
    st = sum(K.get_voice_style(n) * w for n, w in blend)
    a, sr = K.create(text, voice=st, speed=speed, lang="fr-fr")
    n = int(len(a) * SR / sr)  # ponytail: rééchantillonnage linéaire, suffisant pour la voix
    return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)

def trim(a, thr=0.01):
    idx = np.where(np.abs(a) > thr)[0]
    return a[max(idx[0] - 300, 0): idx[-1] + 1500] if len(idx) else a

meta = []
for i, (who, text, scene, opt) in enumerate(LINES):
    say = opt.get("say", text)
    if who == "foule":
        parts = [np.pad(trim(tts(say, b, sp)), (int(j * 0.06 * SR), 0)) for j, (b, sp) in enumerate(CROWD)]
        n = max(len(x) for x in parts); a = sum(np.pad(x, (0, n - len(x))) for x in parts)
    else:
        a = trim(tts(say, *VOICES[who]))
    a = a / max(1e-6, np.abs(a).max()) * (0.55 if opt.get("whisp") else 0.9)
    np.save(f"{OUT}/{i:02d}.npy", a.astype(np.float32))
    meta.append({"i": i, "who": who, "text": text, "scene": scene, "opt": opt, "dur": len(a) / SR})
    print(i, who, round(len(a) / SR, 2), text, flush=True)
json.dump(meta, open(f"{OUT}/meta.json", "w"), ensure_ascii=False, indent=1)
print("total", round(sum(m["dur"] for m in meta), 1), "s")
