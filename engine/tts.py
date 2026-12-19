"""Voix locales et gratuites (Kokoro, Apache 2.0). Usage : python3 tts.py job.json
job = {"lines": [{"id", "text", "voice": [[style, poids], ...], "speed"}], "outdir"}
Écrit <outdir>/<id>.wav (44,1 kHz) et affiche {"durations": {id: secondes}}.
Une ligne dont le .wav existe déjà avec le même texte et la même voix n'est pas régénérée (cache).
"""
import hashlib, json, os, sys, wave
import numpy as np

SR = 44100
MODELS = os.environ.get("RVS_KOKORO_DIR", os.path.join(os.path.dirname(__file__), "..", "storage", "models", "kokoro"))

def main(path):
    job = json.load(open(path)); out = job["outdir"]; os.makedirs(out, exist_ok=True)
    k = None; durs = {}
    for ln in job["lines"]:
        key = hashlib.sha1(json.dumps([ln["text"], ln["voice"], ln.get("speed", 1)]).encode()).hexdigest()[:12]
        wav, tag = os.path.join(out, f"{ln['id']}.wav"), os.path.join(out, f"{ln['id']}.key")
        if not (os.path.exists(wav) and os.path.exists(tag) and open(tag).read() == key):
            if k is None:
                from kokoro_onnx import Kokoro
                k = Kokoro(os.path.join(MODELS, "kokoro-v1.0.onnx"), os.path.join(MODELS, "voices-v1.0.bin"))
            style = sum(k.get_voice_style(n) * w for n, w in ln["voice"])
            a, sr = k.create(ln["text"], voice=style, speed=ln.get("speed", 1.0), lang="fr-fr")
            a = np.interp(np.linspace(0, len(a) - 1, int(len(a) * SR / sr)), np.arange(len(a)), a)
            idx = np.where(np.abs(a) > 0.01)[0]
            if len(idx): a = a[max(idx[0] - 300, 0): idx[-1] + 1500]
            a = a / max(1e-6, np.abs(a).max()) * 0.9
            with wave.open(wav, "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a * 32767).astype(np.int16).tobytes())
            open(tag, "w").write(key)
        with wave.open(wav) as w: durs[ln["id"]] = w.getnframes() / w.getframerate()
    print(json.dumps({"durations": durs}))

if __name__ == "__main__":
    main(sys.argv[1])
