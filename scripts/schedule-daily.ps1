# Crée une tâche planifiée Windows qui produit des vidéos chaque jour, même sans Claude.
# Usage :  powershell -ExecutionPolicy Bypass -File scripts\schedule-daily.ps1 -Heure 07:00 -Nombre 2
# Les vidéos terminées attendent dans « Productions » : tu les vérifies, puis tu les publies ou programmes.
param([string]$Heure = "07:00", [int]$Nombre = 2, [string]$Fournisseur = "gemini")
$ErrorActionPreference = "Stop"
$projet = Split-Path $PSScriptRoot -Parent
if (-not (Test-Path (Join-Path $projet ".env")) -and $Fournisseur -eq "gemini") { Write-Warning "Pas de fichier .env : sans GEMINI_API_KEY, le générateur hors ligne sera utilisé (histoires courtes)." }
$cmd = "cd /d `"$projet`" && npm.cmd run worker -- daily $Nombre $Fournisseur >> storage\daily.log 2>&1"
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c $cmd"
$trigger = New-ScheduledTaskTrigger -Daily -At $Heure
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 3)
Register-ScheduledTask -TaskName "Roblox Viral Studio - videos du jour" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
Write-Host "Tâche créée : $Nombre vidéo(s) chaque jour à $Heure. Journal : storage\daily.log"
