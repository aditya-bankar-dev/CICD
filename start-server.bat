@echo off
title Grocery Store Server
cd /d "%~dp0"
:loop
node backend\server.js
echo Server stopped. Restarting in 5 seconds... (close this window to stop)
timeout /t 5 /nobreak >nul
goto loop
