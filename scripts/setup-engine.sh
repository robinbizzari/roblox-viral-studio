#!/usr/bin/env bash
# Installe le moteur de rendu local (gratuit) : dépendances Python, police Poppins et modèle de voix Kokoro (~340 Mo).
set -euo pipefail
cd "$(dirname "$0")/.."
# environnement Python isolé dans le projet (évite les blocages « externally-managed-environment »)
[ -x .venv/bin/python ] || python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip >/dev/null
.venv/bin/python -m pip install cairocffi kokoro-onnx piper-tts soundfile opencv-python-headless numpy
mkdir -p storage/models/kokoro ~/.fonts
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  [ -s "storage/models/kokoro/$f" ] || curl -L --fail -o "storage/models/kokoro/$f" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f"
done
mkdir -p storage/models/piper
for v in tom siwis upmc; do
  for ext in onnx onnx.json; do
    f="storage/models/piper/fr_FR-$v-medium.$ext"
    [ -s "$f" ] || curl -L --fail -o "$f" "https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/$v/medium/fr_FR-$v-medium.$ext"
  done
done
for w in Black Bold; do
  [ -s ~/.fonts/Poppins-$w.ttf ] || curl -L --fail -o ~/.fonts/Poppins-$w.ttf "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-$w.ttf"
done
fc-cache -f >/dev/null 2>&1 || true
command -v ffprobe >/dev/null && .venv/bin/python -c "import cairocffi, kokoro_onnx, piper, cv2" && echo "Python OK" ; command -v ffmpeg >/dev/null || echo "⚠ Installe aussi ffmpeg (brew install ffmpeg / sudo apt install ffmpeg)"
echo "Moteur prêt."
