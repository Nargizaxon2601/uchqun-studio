@echo off
chcp 65001 >nul
title UCHQUN Telegram bot
cd /d "%~dp0"
set PY=python
where py >nul 2>nul && set PY=py
echo Kerakli kutubxonalar o'rnatilmoqda...
%PY% -m pip install -q -r requirements.txt
%PY% polling.py
echo.
pause
