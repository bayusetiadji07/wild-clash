@echo off
title WILD CLASH - VS Lokal
cd /d "%~dp0"
where node >nul 2>nul || (echo   Node.js belum terpasang. Ambil di https://nodejs.org lalu jalankan lagi berkas ini.& pause & exit /b 1)
if not exist node_modules\uqr (echo   Memasang pustaka, hanya sekali...& call npm install --no-audit --no-fund || (pause & exit /b 1))
call npx --no-install tsx tools/lokal.ts
pause
