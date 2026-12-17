param(
    [Parameter(Mandatory)][ValidateSet('standard','fast','int8','fast-int8')][string]$Mode,
    [ValidateSet('auto','cpu','cu128')][string]$Backend = 'auto',
    [switch]$DownloadOnly,
    [switch]$Check
)
$ErrorActionPreference = 'Stop'
foreach ($file in 'omni_irodori.py', 'fish_clone.py') {
    if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot $file))) { throw "Missing $file. Extract the complete launcher folder." }
}
$ProgressPreference = 'SilentlyContinue'
$revision = '274f55f8db3b127b902387a76999efd7006f9f0d'
$root = Join-Path $env:LOCALAPPDATA 'OmniNexus\IrodoriV5'
$server = Join-Path $root "server-$($revision.Substring(0,8))"
$env:IRODORI_VOICES_DIR = Join-Path $root 'voices'
$env:IRODORI_HF_CHECKPOINT = 'Aratako/Irodori-TTS-v5-Small'
if ($Mode -in 'fast','fast-int8') { $env:IRODORI_HF_CHECKPOINT += '-MF' }
# Let each checkpoint choose its own sampler and step count.
$env:IRODORI_DEFAULT_NUM_STEPS = $null
$env:IRODORI_CHECKPOINT = $null
$env:IRODORI_PRELOAD = 'true'
$env:UV_PYTHON_PREFERENCE = 'only-managed'
$env:UV_PYTHON_INSTALL_DIR = Join-Path $root 'python'
$env:UV_CACHE_DIR = Join-Path $root 'uv-cache'
$env:HF_HOME = Join-Path $root 'models'
$env:UV_PROJECT_ENVIRONMENT = Join-Path $server '.venv'
$env:VIRTUAL_ENV = $null
if ($Backend -eq 'auto') {
    $Backend = 'cpu'
    if (Get-Command nvidia-smi.exe -ErrorAction SilentlyContinue) {
        $gpu = & nvidia-smi.exe -L
        if ($LASTEXITCODE -eq 0 -and $gpu) { $Backend = 'cu128' }
    }
}
if ($Mode -in 'int8','fast-int8') {
    if ($Backend -ne 'cu128') { throw 'INT8 + BF16 requires an NVIDIA GPU supporting BF16. Use the standard launcher for CPU.' }
    if ($Mode -eq 'int8') {
        $env:IRODORI_HF_CHECKPOINT = 'Aratako/Irodori-TTS-v5-Small-Quantized/int8-weight-only'
    } else {
        if (!(Test-Path -LiteralPath "$PSScriptRoot\fast_int8.py")) { throw 'Missing fast_int8.py. Extract the complete launcher folder.' }
        $env:IRODORI_CHECKPOINT = Join-Path $env:HF_HOME 'fast-int8-v1\model.safetensors'
    }
    $env:IRODORI_MODEL_PRECISION = 'bf16'
    $env:IRODORI_CODEC_PRECISION = 'bf16'
    $env:IRODORI_EMPTY_CACHE_INTERVAL = '1'
}
Write-Host "Irodori TTS: $env:IRODORI_HF_CHECKPOINT ($Backend)"
if (-not [Environment]::Is64BitOperatingSystem) { throw 'Windows x64 is required.' }
if (!$Check -and !$DownloadOnly -and [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 8088) {
    throw 'Port 8088 is busy. Stop the current Irodori server before switching models.'
}
function Install-Archive([string]$Name, [string]$Url, [string]$Hash) {
    $zip = Join-Path $root "$Name.zip"
    & curl.exe --fail -L --retry 3 -o $zip $Url
    if ($LASTEXITCODE -ne 0) { throw "Download failed: $Name" }
    $sha = [Security.Cryptography.SHA256]::Create()
    $inputStream = [IO.File]::OpenRead($zip)
    try { $actual = [BitConverter]::ToString($sha.ComputeHash($inputStream)).Replace('-', '') }
    finally { $inputStream.Dispose(); $sha.Dispose() }
    if ($actual -ne $Hash) { throw "Checksum mismatch: $Name" }
    $target = Join-Path $root $Name
    [IO.Directory]::CreateDirectory($target) | Out-Null
    tar.exe -xf $zip -C $target
    if ($LASTEXITCODE) { throw "Extraction failed: $Name" }
    Remove-Item -LiteralPath $zip
}
[IO.Directory]::CreateDirectory($env:IRODORI_VOICES_DIR) | Out-Null
$env:Path = "$root\uv;$root\git\cmd;$root\audio;$env:Path"
if (!(Get-Command uv.exe -ErrorAction SilentlyContinue)) {
    Install-Archive 'uv' 'https://github.com/astral-sh/uv/releases/download/0.13.17/uv-x86_64-pc-windows-msvc.zip' '36f0b1614657755db8782842a627bc56f293a6275cfc5d14fa2d62b215646a55'
}
if (!(Get-Command git.exe -ErrorAction SilentlyContinue)) {
    Install-Archive 'git' 'https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.2/MinGit-2.56.1.2-64-bit.zip' 'e9a9cad9be796c049d2bf709aadb728d85615011675b8e0c67548bda66f30d28'
}
if (!(Get-Command ffmpeg.exe -ErrorAction SilentlyContinue)) {
    Install-Archive 'audio' 'https://files.pythonhosted.org/packages/d9/07/73b19acba7237928a8199c5526d9370b842bf51db457c4cbe835d7d2b9cd/imageio_ffmpeg-0.8.2-py3-none-win_amd64.whl' 'c5d528e1daa9c17c71d7a600c31e1a0983ca739a20dd014159b2b7431b0b1ea7'
    $exe = Get-ChildItem -LiteralPath "$root\audio\imageio_ffmpeg\binaries" -Filter 'ffmpeg*.exe' | Select-Object -First 1
    if (!$exe) { throw 'FFmpeg executable missing.' }
    Copy-Item -LiteralPath $exe.FullName -Destination "$root\audio\ffmpeg.exe"
}
if (!(Test-Path -LiteralPath "$server\uv.lock")) {
    git.exe init -q "$server"
    if ($LASTEXITCODE) { throw 'Git initialization failed.' }
    git.exe -C "$server" fetch --depth 1 https://github.com/Aratako/Irodori-TTS-Server.git $revision
    if ($LASTEXITCODE) { throw 'Server download failed.' }
    git.exe -C "$server" checkout --detach $revision
    if ($LASTEXITCODE) { throw 'Server checkout failed.' }
}
Set-Location -LiteralPath $server
$sync = @('sync','--frozen','--python','3.12','--extra',$Backend)
if ($Check) { $sync += '--dry-run' }
uv.exe @sync
if ($LASTEXITCODE) { throw 'Installation failed. Check your network, disk space and uv version.' }
if ($Check) { exit 0 }
if ($Mode -eq 'fast-int8') {
    Write-Host "Fast INT8 + BF16: $env:IRODORI_CHECKPOINT"
    & "$server\.venv\Scripts\python.exe" -B "$PSScriptRoot\fast_int8.py"
    if ($LASTEXITCODE) { throw 'Fast INT8 conversion failed.' }
    if ($DownloadOnly) { exit 0 }
} elseif ($DownloadOnly) {
    & "$server\.venv\Scripts\python.exe" -B -c "import os; from irodori_tts.checkpoint import download_hf_checkpoint; print(download_hf_checkpoint(os.environ['IRODORI_HF_CHECKPOINT']))"
    exit $LASTEXITCODE
}
Write-Host 'Loading model. Wait for startup to finish before connecting to http://127.0.0.1:8088'
Write-Host "Shared voices: $env:IRODORI_VOICES_DIR"
& "$server\.venv\Scripts\python.exe" -B "$PSScriptRoot\omni_irodori.py" --host 127.0.0.1 --port 8088
exit $LASTEXITCODE
