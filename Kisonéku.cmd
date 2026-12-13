@echo off
title Kisonéku IDE — Projecto Múkanda
cd /d "%~dp0"
echo A iniciar o servidor local da Kisonéku IDE...
start "" /B node apps\desktop-server\dist\server.js
timeout /t 2 /nobreak >nul
where msedge >nul 2>&1
if %errorlevel%==0 (
  start "" msedge --app=http://127.0.0.1:4310
) else (
  start "" http://127.0.0.1:4310
)
