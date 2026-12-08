@echo off
REM Mon Pognon - demarrage local (Windows). Telecharge PocketBase au premier lancement.
cd /d "%~dp0"
set VERSION=0.40.6
if not exist pocketbase.exe (
  echo Telechargement de PocketBase %VERSION%...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://github.com/pocketbase/pocketbase/releases/download/v%VERSION%/pocketbase_%VERSION%_windows_amd64.zip' -OutFile pb.zip; Expand-Archive -Force pb.zip pbtmp; Move-Item -Force pbtmp\pocketbase.exe .; Remove-Item -Recurse -Force pb.zip, pbtmp"
)
echo Mon Pognon : http://127.0.0.1:8090  (fermer cette fenetre pour arreter)
start "" http://127.0.0.1:8090
pocketbase.exe serve --http 127.0.0.1:8090
