@echo off
chcp 65001 >nul
setlocal
title VOICEVOX 엔진
cd /d "%~dp0"

rem ============================== 설정 ==============================
rem 다른 기기(폰 등)에서 접속하려면 HOST 를 0.0.0.0 으로 바꾸세요.
set "HOST=127.0.0.1"
set "PORT=50021"
rem 확인해 둔 엔진 버전입니다. 새 버전으로 바꾸려면 숫자를 바꾸고
rem %LOCALAPPDATA%\VoicevoxEngine 폴더를 지운 뒤 다시 실행하세요.
set "VER=0.26.2"
rem ==================================================================

set "ROOT=%LOCALAPPDATA%\VoicevoxEngine"
set "BASE=https://github.com/VOICEVOX/voicevox_engine/releases/download/%VER%"
if not exist "%ROOT%" mkdir "%ROOT%"

where curl >nul 2>&1
if errorlevel 1 goto oldwindows
where tar >nul 2>&1
if errorlevel 1 goto oldwindows

rem NVIDIA 그래픽카드가 있으면 GPU 판, 없으면 CPU 판 (VOICEVOX 는 CPU 로도 충분히 빠릅니다)
set "KIND=cpu"
set "GPU="
where nvidia-smi >nul 2>&1
if not errorlevel 1 set "KIND=nvidia"
if "%KIND%"=="nvidia" set "GPU=--use_gpu"
set "APP=%ROOT%\%KIND%-%VER%"
if exist "%APP%\run.exe" goto run

echo.
echo [1/2] VOICEVOX 엔진 (%KIND%) 을 내려받습니다. 2~4GB 라 오래 걸립니다. 창을 닫지 마세요.
set "PKG=%ROOT%\engine.vvpp"
if "%KIND%"=="nvidia" goto nvidia
curl -L --fail --retry 3 -C - -o "%PKG%" "%BASE%/voicevox_engine-windows-cpu-%VER%.vvpp"
if errorlevel 1 goto fail
goto unpack

:nvidia
rem GPU 판은 두 조각으로 나뉘어 있어 받은 뒤 하나로 붙입니다.
curl -L --fail --retry 3 -C - -o "%ROOT%\part1.vvppp" "%BASE%/voicevox_engine-windows-nvidia-%VER%.001.vvppp"
if errorlevel 1 goto fail
curl -L --fail --retry 3 -C - -o "%ROOT%\part2.vvppp" "%BASE%/voicevox_engine-windows-nvidia-%VER%.002.vvppp"
if errorlevel 1 goto fail
copy /b "%ROOT%\part1.vvppp" + "%ROOT%\part2.vvppp" "%PKG%" >nul
if errorlevel 1 goto fail
del "%ROOT%\part1.vvppp" "%ROOT%\part2.vvppp"

:unpack
echo.
echo [2/2] 압축을 풉니다...
if not exist "%APP%" mkdir "%APP%"
tar -xf "%PKG%" -C "%APP%"
if errorlevel 1 goto fail
if not exist "%APP%\run.exe" goto fail
del "%PKG%"

:run
echo.
echo ==================================================================
echo  VOICEVOX 엔진을 켭니다.  주소: http://%HOST%:%PORT%
echo  첫 음성은 목소리를 불러오느라 조금 걸립니다.
echo  끄려면 이 창에서 Ctrl+C 를 누르거나 창을 닫으세요.
echo ==================================================================
echo.
rem --cors_policy_mode all: 브라우저에서 여는 Risu 가 이 엔진을 부를 수 있게 합니다 (엔진은 이 PC 안에서만 열립니다).
"%APP%\run.exe" --host %HOST% --port %PORT% --cors_policy_mode all %GPU%
echo.
echo 엔진이 꺼졌습니다.
pause
exit /b 0

:oldwindows
echo 이 PC 에는 curl 또는 tar 가 없습니다. Windows 10 (1803 이상) 이나 Windows 11 에서 실행해 주세요.
pause
exit /b 1

:fail
echo.
echo 설치 중 오류가 났습니다. 위의 메시지를 확인해 주세요.
echo 인터넷 연결을 확인하고 이 파일을 다시 실행하면 이어서 받습니다.
pause
exit /b 1
