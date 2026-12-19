# Installe le moteur de rendu local sous Windows : Python isolé (.venv), voix Kokoro (~340 Mo), police Poppins.
# Lancer depuis le dossier du projet :  powershell -ExecutionPolicy Bypass -File scripts\setup-engine.ps1
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

foreach ($cmd in "python", "node", "ffmpeg") {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { throw "$cmd introuvable. Installe-le (voir README), puis ouvre un NOUVEAU terminal." }
}

if (-not (Test-Path ".venv\Scripts\python.exe")) { python -m venv .venv }
& .venv\Scripts\python.exe -m pip install --upgrade pip | Out-Null
& .venv\Scripts\python.exe -m pip install pycairo kokoro-onnx piper-tts soundfile opencv-python-headless numpy
if ($LASTEXITCODE -ne 0) { throw "Échec de l'installation des paquets Python" }

$models = "storage\models\kokoro"
New-Item -ItemType Directory -Force $models | Out-Null
foreach ($f in "kokoro-v1.0.onnx", "voices-v1.0.bin") {
  $dest = Join-Path $models $f
  if (-not (Test-Path $dest) -or (Get-Item $dest).Length -eq 0) {
    Write-Host "Téléchargement de $f…"
    Invoke-WebRequest "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f" -OutFile $dest
  }
}

# Voix Piper (celles de la vidéo publiée)
$piper = "storage\models\piper"
New-Item -ItemType Directory -Force $piper | Out-Null
foreach ($v in "tom", "siwis", "upmc") {
  foreach ($ext in "onnx", "onnx.json") {
    $dest = Join-Path $piper "fr_FR-$v-medium.$ext"
    if (-not (Test-Path $dest) -or (Get-Item $dest).Length -eq 0) {
      Write-Host "Téléchargement de la voix $v ($ext)…"
      Invoke-WebRequest "https://huggingface.co/rhasspy/piper-voices/resolve/main/fr/fr_FR/$v/medium/fr_FR-$v-medium.$ext" -OutFile $dest
    }
  }
}

# Police des sous-titres, installée pour l'utilisateur (pas besoin d'être administrateur)
$fontDir = "$env:LOCALAPPDATA\Microsoft\Windows\Fonts"
New-Item -ItemType Directory -Force $fontDir | Out-Null
foreach ($w in "Black", "Bold") {
  $dest = Join-Path $fontDir "Poppins-$w.ttf"
  if (-not (Test-Path $dest)) {
    Invoke-WebRequest "https://raw.githubusercontent.com/google/fonts/main/ofl/poppins/Poppins-$w.ttf" -OutFile $dest
    New-ItemProperty -Path "HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts" -Name "Poppins $w (TrueType)" -Value $dest -PropertyType String -Force | Out-Null
  }
}

& .venv\Scripts\python.exe -c "import cairo, kokoro_onnx, piper, cv2; print('Python OK')"
Write-Host "Moteur prêt."
