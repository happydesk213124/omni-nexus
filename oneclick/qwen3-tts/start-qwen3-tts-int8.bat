@echo off
setlocal
set "QWEN_INT8=1"
call "%~dp0start-qwen3-tts.bat" %*
exit /b %errorlevel%
