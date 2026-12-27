@echo off
chcp 65001 >nul
title Bingo Musical
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js. Se abre el juego sin codigo QR: puedes imprimir los cartones.
  start "" "app\index.html"
  pause
  exit /b
)
node servidor.mjs --abrir
pause
