@echo off
setlocal
title Irodori TTS v5 - Fast INT8 + BF16
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0irodori.ps1" -Mode fast-int8 %*
set "result=%errorlevel%"
if not "%result%"=="0" pause
exit /b %result%
