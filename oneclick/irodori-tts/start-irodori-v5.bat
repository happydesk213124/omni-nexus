@echo off
setlocal
title Irodori TTS v5 - standard
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0irodori.ps1" -Mode standard %*
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
