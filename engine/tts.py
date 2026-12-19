"""Voix locales et gratuites. Usage : python3 tts.py job.json
job = {"lines": [{"id", "text", "voice": {...}}], "outdir"}
voice = {"engine": "piper", "model": "fr_FR-tom-medium", "speaker": 1, "speed": 0.82}   (par défaut, voix de la vidéo publiée)
      | {"engine": "kokoro", "blend": [[style, poids], ...], "speed": 1.0}
Écrit <outdir>/<id>.wav (44,1 kHz) et affiche {"durations": {id: secondes}}.
Une ligne dont le .wav existe déjà avec le même texte et la même voix n'est pas régénérée (cache).
"""
import hashlib, json, os, subprocess, sys, tempfile, wave
import numpy as np

SR = 44100
BASE = os.path.join(os.path.dirname(__file__), "..", "storage", "models")
KOKORO = os.environ.get("RVS_KOKORO_DIR", os.path.join(BASE, "kokoro"))
PIPER = os.environ.get("RVS_PIPER_DIR", os.path.join(BASE, "piper"))
_kokoro = None

def resample(a, sr):
    return np.interp(np.linspace(0, len(a) - 1, int(len(a) * SR / sr)), np.arange(len(a)), a) if sr != SR else a

def piper(text, v):
    model = os.path.join(PIPER, f"{v['model']}.onnx")
    if not os.path.exists(model): raise SystemExit(f"Voix introuvable : {model} — relance scripts/setup-engine (sh ou ps1)")
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, "t.wav")
        cmd = [sys.executable, "-m", "piper", "-m", os.path.join(PIPER, f"{v['model']}.onnx"), "-f", out, "--length-scale", str(v.get("speed", 1.0))]
        if v.get("speaker") is not None: cmd += ["-s", str(v["speaker"])]
        r = subprocess.run(cmd, input=text.encode("utf-8"), capture_output=True, env={**os.environ, "PYTHONUTF8": "1"})
        if r.returncode: raise SystemExit(f"Piper a échoué ({v['model']}) : {r.stderr.decode('utf-8', 'replace')[-800:]}")
        with wave.open(out) as w:
            sr = w.getframerate(); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    return resample(a, sr)

def kokoro(text, v):
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro
        _kokoro = Kokoro(os.path.join(KOKORO, "kokoro-v1.0.onnx"), os.path.join(KOKORO, "voices-v1.0.bin"))
    style = sum(_kokoro.get_voice_style(n) * w for n, w in v["blend"])
    a, sr = _kokoro.create(text, voice=style, speed=v.get("speed", 1.0), lang="fr-fr")
    return resample(a, sr)

def main(path):
    job = json.load(open(path, encoding="utf-8")); out = job["outdir"]; os.makedirs(out, exist_ok=True)
    durs = {}
    for ln in job["lines"]:
        v = ln["voice"]
        if isinstance(v, list): v = {"engine": "kokoro", "blend": v, "speed": ln.get("speed", 1.0)}  # ancien format
        key = hashlib.sha1(json.dumps([ln["text"], v], sort_keys=True).encode()).hexdigest()[:12]
        wav, tag = os.path.join(out, f"{ln['id']}.wav"), os.path.join(out, f"{ln['id']}.key")
        if not (os.path.exists(wav) and os.path.exists(tag) and open(tag, encoding="utf-8").read() == key):
            a = kokoro(ln["text"], v) if v.get("engine") == "kokoro" else piper(ln["text"], v)
            idx = np.where(np.abs(a) > 0.01)[0]
            if len(idx): a = a[max(idx[0] - 300, 0): idx[-1] + 1500]
            a = a / max(1e-6, np.abs(a).max()) * 0.9
            with wave.open(wav, "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a * 32767).astype(np.int16).tobytes())
            open(tag, "w", encoding="utf-8").write(key)
        with wave.open(wav) as w: durs[ln["id"]] = w.getnframes() / w.getframerate()
    print(json.dumps({"durations": durs}))

if __name__ == "__main__":
    main(sys.argv[1])
