@echo off
chcp 65001 >nul
setlocal
title Qwen3-TTS 서버
cd /d "%~dp0"

if not exist "%~dp0fish_clone.py" (
  echo fish_clone.py 파일을 BAT와 같은 폴더에 넣어 주세요.
  pause
  exit /b 1
)

rem ============================== 설정 ==============================
rem 다른 기기(폰 등)에서 접속하려면 HOST 를 0.0.0.0 으로 바꾸세요.
set "HOST=127.0.0.1"
set "PORT=8089"
rem 플러그인이 모델을 고르지 않았을 때 쓰는 크기입니다: 1.7b (감정 지시 · 목소리 만들기) 또는 0.6b (가볍게)
set "QWEN_MODEL=1.7b"
set "UV_URL=https://github.com/astral-sh/uv/releases/latest/download/uv-x86_64-pc-windows-msvc.zip"
rem PyTorch 와 torchaudio 는 같은 버전이어야 합니다. 확인해 둔 짝입니다.
set "TORCH_VER=2.11.0"
rem ==================================================================

rem 설치되는 것은 모두 이 폴더 하나에 들어갑니다. 지우려면 이 폴더를 지우면 됩니다.
set "ROOT=%LOCALAPPDATA%\Qwen3TTS"
set "UV=%ROOT%\uv\uv.exe"
set "VENV=%ROOT%\venv"
set "UV_PYTHON_INSTALL_DIR=%ROOT%\python"
set "UV_PYTHON_PREFERENCE=only-managed"
set "UV_CACHE_DIR=%ROOT%\uv-cache"
set "HF_HOME=%ROOT%\huggingface"
set "HF_HUB_DISABLE_SYMLINKS_WARNING=1"
rem 복제할 목소리 파일은 이 bat 파일 옆의 voices 폴더에 넣습니다.
set "QWEN_VOICES_DIR=%~dp0voices"

if not exist "%ROOT%" mkdir "%ROOT%"
if not exist "%~dp0voices" mkdir "%~dp0voices"

where curl >nul 2>&1
if errorlevel 1 goto oldwindows
where tar >nul 2>&1
if errorlevel 1 goto oldwindows

rem ---------- 1. uv (파이썬과 패키지를 설치하는 도구) ----------
if exist "%UV%" goto python
echo.
echo [1/3] 설치 도구(uv)를 내려받습니다...
if not exist "%ROOT%\uv" mkdir "%ROOT%\uv"
curl -L --fail --retry 3 -o "%ROOT%\uv.zip" "%UV_URL%"
if errorlevel 1 goto fail
tar -xf "%ROOT%\uv.zip" -C "%ROOT%\uv"
if errorlevel 1 goto fail
del "%ROOT%\uv.zip"

rem ---------- 2. 파이썬 ----------
:python
if exist "%VENV%\Scripts\python.exe" goto packages
echo.
echo [2/3] 파이썬 3.12 를 준비합니다...
"%UV%" venv --python 3.12 "%VENV%"
if errorlevel 1 goto fail

rem ---------- 3. PyTorch 와 Qwen3-TTS (처음 한 번, 몇 GB) ----------
:packages
set "BACKEND=cpu"
where nvidia-smi >nul 2>&1
if not errorlevel 1 set "BACKEND=cu128"
if exist "%ROOT%\installed-%BACKEND%.txt" goto run
echo.
echo [3/3] PyTorch 와 Qwen3-TTS 를 설치합니다. 몇 GB 를 내려받아 오래 걸립니다. 창을 닫지 마세요.
if "%BACKEND%"=="cpu" echo       NVIDIA 그래픽카드를 찾지 못해 CPU 용으로 설치합니다. 음성 생성이 아주 느립니다.
rem 먼저 그래픽카드(또는 CPU)용 PyTorch 짝을 PyTorch 저장소에서, 그다음 나머지를 받습니다 (설치된 PyTorch 는 그대로 둡니다).
"%UV%" pip install --python "%VENV%\Scripts\python.exe" torch==%TORCH_VER% torchaudio==%TORCH_VER% --index-url https://download.pytorch.org/whl/%BACKEND%
if errorlevel 1 goto fail
"%UV%" pip install --python "%VENV%\Scripts\python.exe" qwen-tts fastapi "uvicorn[standard]" soundfile numpy
if errorlevel 1 goto fail
>"%ROOT%\installed-%BACKEND%.txt" echo ok

rem ---------- 실행 ----------
:run
if not "%QWEN_INT8%"=="1" goto launch
title Qwen3-TTS INT8 + BF16
set "AO_DIR=%ROOT%\int8\torchao-0.17.0"
if exist "%AO_DIR%\torchao\__init__.py" goto ao_ready
"%UV%" pip install --only-binary :all: --python "%VENV%\Scripts\python.exe" --target "%AO_DIR%" --no-deps torchao==0.17.0
if errorlevel 1 goto fail
:ao_ready
set "PYTHONPATH=%AO_DIR%;%PYTHONPATH%"
if /i not "%~1"=="-DownloadOnly" goto launch
"%VENV%\Scripts\python.exe" -B "%~dp0qwen3_tts_server.py" --download-base
exit /b %errorlevel%

:launch
echo.
echo ==================================================================
echo  Qwen3-TTS 서버를 켭니다.  주소: http://%HOST%:%PORT%
echo  목소리 폴더: %QWEN_VOICES_DIR%
echo  모델은 처음 쓸 때 내려받아서 첫 음성은 오래 걸립니다 (0.6B 약 2GB, 1.7B 약 4GB).
echo  끄려면 이 창에서 Ctrl+C 를 누르거나 창을 닫으세요.
echo ==================================================================
echo.
"%VENV%\Scripts\python.exe" -B "%~dp0qwen3_tts_server.py"
echo.
echo 서버가 꺼졌습니다.
pause
exit /b 0

:oldwindows
echo 이 PC 에는 curl 또는 tar 가 없습니다. Windows 10 (1803 이상) 이나 Windows 11 에서 실행해 주세요.
pause
exit /b 1

:fail
echo.
echo 설치 중 오류가 났습니다. 위의 메시지를 확인해 주세요.
echo 인터넷 연결을 확인하고 이 파일을 다시 실행하면 이어서 진행합니다.
pause
exit /b 1
