"""Qwen3-TTS server for Omni Nexus (one-click pack).

A small HTTP server in front of the official `qwen-tts` package, so the plugin (a browser page) can read lines aloud
with Qwen3-TTS on this PC. It allows any origin (CORS) and listens on this PC only unless HOST says otherwise.

Voices:
  - the nine preset speakers of the CustomVoice models (Vivian, Serena, Uncle_Fu, Dylan, Eric, Ryan, Aiden,
    Ono_Anna, Sohee)
  - cloned voices: an audio file in the voices folder (its file name is the voice id). A .txt of the same name holding
    what is said in the file makes the clone better; without one only the timbre is taken.
  - designed voices: made from a description in words (1.7B only), saved into the voices folder as a clone.

Models, chosen per request by the plugin (`model`): "0.6b" or "1.7b". Presets use CustomVoice, clones use Base, and
design uses 1.7B VoiceDesign. Only one model is kept in memory at a time, so a smaller graphics card is enough.

Endpoints:
  GET    /health
  GET    /v1/audio/voices                 -> {"voices": [{"id", "name", "kind": "preset"|"clone", "language"}]}
  POST   /v1/audio/speech                 {"model","input","voice","instructions","language"} -> audio/wav
  POST   /v1/audio/voices                 {"name","audio_b64","ref_text"} -> {"id"}
  POST   /v1/audio/voices/design          {"name","description","language","text"} -> {"id","audio_b64"}
  DELETE /v1/audio/voices/{id}
"""
from __future__ import annotations

import base64
import gc
import io
import os
import re
import sys
import threading
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

from qwen_tts import Qwen3TTSModel
from fish_clone import install

VOICES_DIR = Path(os.environ.get("QWEN_VOICES_DIR", "voices")).resolve()
VOICES_DIR.mkdir(parents=True, exist_ok=True)
AUDIO_EXT = {".wav", ".mp3", ".flac", ".m4a", ".ogg"}
PRESETS = ["Vivian", "Serena", "Uncle_Fu", "Dylan", "Eric", "Ryan", "Aiden", "Ono_Anna", "Sohee"]
PRESET_LANG = {"Ono_Anna": "ja", "Sohee": "ko", "Uncle_Fu": "zh", "Dylan": "zh", "Eric": "zh", "Vivian": "zh", "Serena": "zh"}
MODELS = {
    ("custom", "0.6b"): "Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice",
    ("custom", "1.7b"): "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice",
    ("base", "0.6b"): "Qwen/Qwen3-TTS-12Hz-0.6B-Base",
    ("base", "1.7b"): "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
    ("design", "1.7b"): "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign",
}
LANGS = {"ko": "Korean", "ja": "Japanese", "en": "English", "zh": "Chinese", "de": "German", "fr": "French",
         "ru": "Russian", "pt": "Portuguese", "es": "Spanish", "it": "Italian"}
DEVICE = "cuda:0" if torch.cuda.is_available() else "cpu"
DTYPE = torch.bfloat16 if DEVICE != "cpu" else torch.float32
INT8 = os.environ.get("QWEN_INT8") == "1"
DEFAULT_SIZE = os.environ.get("QWEN_MODEL", "1.7b").lower()

_lock = threading.Lock()
_loaded: dict[str, object] = {"id": None, "model": None}
_clone_prompts: dict[str, object] = {}


def size_of(raw: str | None) -> str:
    text = (raw or DEFAULT_SIZE).lower()
    return "0.6b" if "0.6" in text or "06b" in text else "1.7b"


def language_of(raw: str | None, text: str) -> str:
    code = (raw or "").strip().lower()
    if code in LANGS:
        return LANGS[code]
    if code.capitalize() in LANGS.values():
        return code.capitalize()
    # Not said: the script of the line decides.
    if re.search(r"[가-힣]", text):
        return "Korean"
    if re.search(r"[぀-ヿ]", text):
        return "Japanese"
    return "Auto"


def model_for(kind: str, size: str):
    """The model for this kind and size, loaded once; another one in memory is let go first."""
    key = MODELS.get((kind, size)) or MODELS[(kind, "1.7b")]
    if _loaded["id"] == key:
        return _loaded["model"]
    _loaded["model"] = None
    _loaded["id"] = None
    _clone_prompts.clear()
    gc.collect()
    if DEVICE != "cpu":
        torch.cuda.empty_cache()
    print(f"[qwen3-tts] loading {key} on {DEVICE} (the first time it is downloaded)", flush=True)
    if INT8:
        from torchao.quantization import Int8WeightOnlyConfig, quantize_
        # Quantize before moving to CUDA to avoid a full-size GPU allocation at startup.
        model = Qwen3TTSModel.from_pretrained(key, device_map="cpu", dtype=torch.bfloat16)
        quantize_(model.model.talker.model.layers, Int8WeightOnlyConfig())
        model.model.to(DEVICE)
        model.device = torch.device(DEVICE)
        # The speech tokenizer is a separate wrapper, not a registered submodule.
        tokenizer = model.model.speech_tokenizer
        tokenizer.model.to(DEVICE)
        tokenizer.device = model.device
        print("[qwen3-tts] INT8 talker layers + BF16", flush=True)
    else:
        model = Qwen3TTSModel.from_pretrained(key, device_map=DEVICE, dtype=DTYPE)
    _loaded["model"], _loaded["id"] = model, key
    return model


def voice_files() -> dict[str, Path]:
    return {p.stem: p for p in sorted(VOICES_DIR.iterdir()) if p.suffix.lower() in AUDIO_EXT}


def slug(name: str) -> str:
    text = re.sub(r"[^\w\-]+", "-", name.strip(), flags=re.UNICODE).strip("-")[:48] or "voice"
    taken, out, n = voice_files(), text, 2
    while out in taken or out in PRESETS:
        out, n = f"{text}-{n}", n + 1
    return out


def wav_bytes(wav: np.ndarray, rate: int) -> bytes:
    buf = io.BytesIO()
    sf.write(buf, np.asarray(wav, dtype=np.float32), rate, format="WAV", subtype="PCM_16")
    return buf.getvalue()


app = FastAPI(title="Qwen3-TTS for Omni Nexus")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.get("/health")
def health():
    return {"ok": True, "device": DEVICE, "loaded": _loaded["id"], "default_model": DEFAULT_SIZE}


@app.get("/v1/audio/voices")
def voices():
    rows = [{"id": name, "name": name, "kind": "preset", "language": PRESET_LANG.get(name, "en")} for name in PRESETS]
    rows += [{"id": vid, "name": vid, "kind": "clone", "language": ""} for vid in voice_files()]
    return {"voices": rows}


class Speech(BaseModel):
    input: str
    voice: str
    model: str | None = None
    instructions: str | None = None
    language: str | None = None
    response_format: str | None = "wav"


@app.post("/v1/audio/speech")
def speech(req: Speech):
    text = req.input.strip()
    if not text or len(text) > 4000:
        raise HTTPException(400, "input must be 1-4000 characters")
    size, lang, voice = size_of(req.model), language_of(req.language, text), req.voice.strip()
    if not voice:
        raise HTTPException(422, "voice is required")
    instruct = (req.instructions or "").strip()[:500]
    with _lock:
        if voice in PRESETS:
            model = model_for("custom", size)
            # The 0.6B CustomVoice takes no instructions.
            kwargs = {"instruct": instruct} if instruct and size == "1.7b" else {}
            wavs, rate = model.generate_custom_voice(text=text, language=lang, speaker=voice, **kwargs)
        else:
            files = voice_files()
            if voice not in files:
                raise HTTPException(404, f"voice not found: {voice}")
            model = model_for("base", size)
            prompt = _clone_prompts.get(voice)
            if prompt is None:
                path = files[voice]
                ref_text_path = path.with_suffix(".txt")
                ref_text = ref_text_path.read_text(encoding="utf-8").strip() if ref_text_path.exists() else ""
                prompt = model.create_voice_clone_prompt(ref_audio=str(path), ref_text=ref_text or None, x_vector_only_mode=not ref_text)
                _clone_prompts[voice] = prompt
            wavs, rate = model.generate_voice_clone(text=text, language=lang, voice_clone_prompt=prompt)
    return Response(wav_bytes(wavs[0], rate), media_type="audio/wav")


class Upload(BaseModel):
    name: str
    audio_b64: str
    ref_text: str | None = None


install(app, VOICES_DIR, lambda name: name in voice_files(), transcript=True)


@app.post("/v1/audio/voices")
def upload(req: Upload):
    data = base64.b64decode(req.audio_b64.split(",")[-1])
    if len(data) < 1000:
        raise HTTPException(400, "audio is empty")
    vid = slug(req.name)
    (VOICES_DIR / f"{vid}.wav").write_bytes(data)
    if (req.ref_text or "").strip():
        (VOICES_DIR / f"{vid}.txt").write_text(req.ref_text.strip(), encoding="utf-8")
    return {"id": vid}


class Design(BaseModel):
    name: str
    description: str
    language: str | None = None
    text: str | None = None


SAMPLE = {"Korean": "안녕하세요. 오늘은 날씨가 정말 좋네요. 같이 산책이라도 할까요?",
          "Japanese": "こんにちは。今日はいい天気ですね。一緒に散歩でもしませんか。",
          "English": "Hello there. It's a lovely day today, isn't it? Shall we take a walk together?"}


@app.post("/v1/audio/voices/design")
def design(req: Design):
    description = req.description.strip()
    if not description:
        raise HTTPException(400, "description is required")
    lang = language_of(req.language, req.text or description)
    lang = lang if lang in SAMPLE else "Korean"
    sample = (req.text or "").strip() or SAMPLE[lang]
    with _lock:
        model = model_for("design", "1.7b")
        wavs, rate = model.generate_voice_design(text=sample, language=lang, instruct=description[:1000])
    audio = wav_bytes(wavs[0], rate)
    # Kept as a clone: the sample and its words, so later lines are spoken in the same voice by the Base model.
    vid = slug(req.name)
    (VOICES_DIR / f"{vid}.wav").write_bytes(audio)
    (VOICES_DIR / f"{vid}.txt").write_text(sample, encoding="utf-8")
    return {"id": vid, "audio_b64": base64.b64encode(audio).decode()}


@app.delete("/v1/audio/voices/{vid}")
def delete(vid: str):
    files = voice_files()
    if vid not in files:
        raise HTTPException(404, "voice not found")
    files[vid].unlink(missing_ok=True)
    files[vid].with_suffix(".txt").unlink(missing_ok=True)
    _clone_prompts.pop(vid, None)
    return {"ok": True}


if __name__ == "__main__":
    if "--download-base" in sys.argv:
        from huggingface_hub import snapshot_download
        for size in ("0.6b", "1.7b"):
            print(snapshot_download(MODELS[("base", size)], allow_patterns=["*.json", "*.txt", "*.safetensors"]))
        sys.exit(0)
    if INT8 and (DEVICE == "cpu" or not torch.cuda.is_bf16_supported(including_emulation=False)):
        sys.exit("INT8 + BF16 requires a BF16-capable NVIDIA GPU. Use start-qwen3-tts.bat instead.")
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8089"))
    print(f"[qwen3-tts] http://{host}:{port}  voices: {VOICES_DIR}  device: {DEVICE}  default model: {DEFAULT_SIZE}", flush=True)
    uvicorn.run(app, host=host, port=port, log_level="warning")
