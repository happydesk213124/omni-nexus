# Omni Nexus OneClick 외부 소프트웨어 및 모델 안내

이 문서는 [OneClick](oneclick/) 설치 도구가 사용하는 주요 외부 프로젝트의 출처와 이용 조건을 안내합니다. 이 저장소의 OneClick 폴더에는 설치 스크립트와 연동용 서버 코드, 사용 안내가 들어 있습니다. 외부 엔진과 모델 파일은 설치 또는 사용 시 사용자 PC에서 내려받습니다.

## VOICEVOX

[VOICEVOX 설치 스크립트](oneclick/voicevox/start-voicevox.bat)는 [VOICEVOX ENGINE 공식 릴리스](https://github.com/VOICEVOX/voicevox_engine/releases/tag/0.26.2)에서 Windows용 엔진을 내려받습니다.

- **엔진 코드** — [VOICEVOX ENGINE](https://github.com/VOICEVOX/voicevox_engine#ライセンス)은 LGPL v3 또는 개발자와 별도로 계약하는 라이선스를 제공합니다.
- **소프트웨어와 음성** — [VOICEVOX 소프트웨어 이용약관](https://voicevox.hiroshiba.jp/term/)을 확인하세요. 소프트웨어의 전부 또는 일부를 허가 없이 재배포하는 행위는 금지됩니다. 합성 음성에는 각 음성 라이브러리의 규약도 적용됩니다.
- **크레딧** — 합성 음성을 사용할 때는 VOICEVOX 사용 사실과 해당 캐릭터의 규약에 따른 크레딧을 표시하세요. 예를 들어 ずんだもん의 음성은 `VOICEVOX:ずんだもん`으로 표기합니다. 게시 매체별 표기 방법은 [공식 FAQ](https://voicevox.hiroshiba.jp/qa/)에서, 캐릭터별 이용 범위는 [공식 홈페이지](https://voicevox.hiroshiba.jp/)에서 해당 캐릭터를 선택해 확인하세요.

## Qwen3-TTS

[Qwen3-TTS 설치 스크립트](oneclick/qwen3-tts/start-qwen3-tts.bat)는 공식 [qwen-tts 패키지](https://pypi.org/project/qwen-tts/)를 설치합니다. [Omni Nexus 연동 서버](oneclick/qwen3-tts/qwen3_tts_server.py)는 요청한 기능과 크기에 따라 아래 모델을 불러옵니다. [Qwen3-TTS 프로젝트](https://github.com/QwenLM/Qwen3-TTS)와 아래 모델 5종의 라이선스는 [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)입니다.

| 기능 | 공식 모델 페이지 |
| --- | --- |
| 기본 목소리 | [CustomVoice 0.6B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice) · [CustomVoice 1.7B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice) |
| 참조 음성으로 목소리 복제 | [Base 0.6B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-Base) · [Base 1.7B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base) |
| 설명으로 목소리 만들기 | [VoiceDesign 1.7B](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) |

참조 음성은 사용 권한이 있는 녹음만 사용하세요. 모델 라이선스가 타인의 녹음이나 목소리를 사용할 권한까지 부여하지는 않습니다.

[Qwen3 저메모리판](oneclick/qwen3-tts/start-qwen3-tts-int8.bat)은 [torchao 0.17.0](https://pypi.org/project/torchao/0.17.0/)을 별도로 설치해 로컬에서 가중치를 변환합니다. [BSD-3-Clause](https://github.com/pytorch/ao/blob/v0.17.0/LICENSE) 조건이 적용됩니다.

## Irodori-TTS v5

[기본판](oneclick/irodori-tts/start-irodori-v5.bat), [고속판](oneclick/irodori-tts/start-irodori-v5-fast.bat), [저메모리판](oneclick/irodori-tts/start-irodori-v5-int8.bat), [고속 저메모리판](oneclick/irodori-tts/start-irodori-v5-fast-int8.bat)은 [공통 설치 스크립트](oneclick/irodori-tts/irodori.ps1)로 공식 서버를 준비합니다. 고속 저메모리판은 공식 고속판 모델을 사용자 PC에서 INT8로 변환합니다. 변환한 가중치는 배포 파일에 포함되지 않습니다.

| 구성 요소 | 공식 출처 | 라이선스 |
| --- | --- | --- |
| 서버 및 음성 합성 코드 | [Irodori-TTS-Server](https://github.com/Aratako/Irodori-TTS-Server/tree/274f55f8db3b127b902387a76999efd7006f9f0d) · [Irodori-TTS](https://github.com/Aratako/Irodori-TTS) | MIT |
| 기본판 및 고속판 모델 | [v5-Small](https://huggingface.co/Aratako/Irodori-TTS-v5-Small) · [v5-Small-MF](https://huggingface.co/Aratako/Irodori-TTS-v5-Small-MF) | MIT 및 각 모델 카드의 윤리적 이용 제한 |
| 저메모리판 모델 | [v5-Small-Quantized](https://huggingface.co/Aratako/Irodori-TTS-v5-Small-Quantized) (int8-weight-only) | MIT 및 모델 카드의 윤리적 이용 제한 |
| 음성 코덱 모델 | [Semantic-DACVAE-Japanese-32dim](https://huggingface.co/Aratako/Semantic-DACVAE-Japanese-32dim) | MIT |

세 모델 모두 본인의 명시적 동의가 없는 실존 인물의 음성 복제와 사칭을 금지합니다. 기만이나 허위 정보 유포를 목적으로 합성 음성을 만들어서도 안 됩니다. 설명만으로 생성한 음성도 우연히 실제 인물과 유사할 수 있습니다. 생성물을 이용하기 전에 해당 모델 카드의 이용 제한과 사용자 책임에 관한 안내를 확인하세요.

설치 스크립트는 필요한 경우 [Git for Windows의 MinGit](https://gitforwindows.org/)과 [imageio-ffmpeg Windows 패키지](https://pypi.org/project/imageio-ffmpeg/0.8.2/)의 FFmpeg 실행 파일을 받습니다. Git은 GPL v2이며 MinGit에 포함된 도구에는 각각의 라이선스가 적용됩니다. [FFmpeg 이용 조건](https://ffmpeg.org/legal.html)은 빌드에 따라 다릅니다. 이 스크립트가 내려받는 Windows 실행 파일은 GPL 빌드입니다. 기존 FFmpeg를 사용하는 경우 해당 실행 파일의 `ffmpeg -L` 출력을 확인하세요.

## Qwen3-TTS와 Irodori-TTS의 설치 도구 및 주요 패키지

| 프로젝트 | 주된 라이선스 |
| --- | --- |
| [uv](https://github.com/astral-sh/uv) | MIT 또는 Apache-2.0 |
| [Python 3.12](https://docs.python.org/3.12/license.html) | Python Software Foundation License 및 해당 배포판의 고지 |
| [PyTorch](https://pypi.org/project/torch/) · [TorchAudio](https://pypi.org/project/torchaudio/) | BSD 계열 |
| [FastAPI](https://pypi.org/project/fastapi/) | MIT |
| [Uvicorn](https://pypi.org/project/uvicorn/) | BSD-3-Clause |
| [SoundFile](https://pypi.org/project/soundfile/) | BSD-3-Clause |
| [NumPy](https://pypi.org/project/numpy/) | BSD-3-Clause |

설치 버전과 환경에 따라 추가 라이브러리가 함께 설치될 수 있습니다. 위 표는 주요 프로젝트를 요약한 것으로, 각 배포판에 포함된 구성 요소에는 별도의 라이선스가 적용될 수 있습니다. 설치한 파일을 다른 사람에게 배포하려면 해당 버전의 라이선스 원문과 저작권 고지, 재배포 조건을 먼저 확인하세요.
