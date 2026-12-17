"""Bundled with each standalone launcher. The client supplies an ID, never a URL."""
import io
import json
import os
import re
import tempfile
import threading
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import build_opener, HTTPRedirectHandler, Request

import soundfile as sf
from fastapi import HTTPException
from pydantic import BaseModel, Field


class FishVoice(BaseModel):
    fish_id: str = Field(pattern=r"^[a-f0-9]{32}$")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def download(url, limit):
    try:
        with build_opener(NoRedirect).open(Request(url, headers={"User-Agent": "OmniNexus/1"}), timeout=20) as response:
            data = response.read(limit + 1)
    except HTTPError as exc:
        raise HTTPException(502, f"Fish Audio HTTP {exc.code}") from exc
    except OSError as exc:
        raise HTTPException(502, "Fish Audio 연결 실패") from exc
    if not data or len(data) > limit:
        raise HTTPException(502, "Fish Audio 파일 크기 오류")
    return data


def sample(fish_id):
    try:
        model = json.loads(download("https://api.fish.audio/model/" + fish_id, 2_000_000))
        for row in model.get("samples") or []:
            url = row.get("audio")
            if isinstance(url, str) and re.fullmatch(r"https://(?:[a-zA-Z0-9-]+\.)*fish\.audio/[^\s\\]+", url):
                return download(url, 40 * 1024 * 1024), str(row.get("text") or "").strip()
    except (ValueError, AttributeError, TypeError) as exc:
        raise HTTPException(502, "Fish Audio 응답 형식 오류") from exc
    raise HTTPException(422, "공개된 Fish Audio 샘플이 없어요.")


def install(app, folder: Path, exists, *, dependencies=None, transcript=False):
    lock = threading.Lock()

    @app.post("/v1/audio/fish-clone", dependencies=dependencies)
    def clone(req: FishVoice):
        name = "omni-fish-" + req.fish_id
        with lock:
            if exists(name):
                return {"id": name}
            raw, words = sample(req.fish_id)
            try:
                with sf.SoundFile(io.BytesIO(raw)) as src:
                    if not (1 <= src.channels <= 2 and 8000 <= src.samplerate <= 96000 and 0 < src.frames <= 120 * src.samplerate):
                        raise ValueError()
                    frames = src.read(dtype="float32")
                    rate = src.samplerate
            except (ValueError, RuntimeError) as exc:
                raise HTTPException(502, "Fish Audio 샘플을 읽을 수 없어요.") from exc
            # Publish only a complete WAV so a simultaneous list/read cannot pick up a partial file.
            with tempfile.TemporaryDirectory(dir=folder) as temp:
                wav = Path(temp) / (name + ".wav")
                sf.write(wav, frames, rate, subtype="PCM_16")
                if transcript and words:
                    text = wav.with_suffix(".txt")
                    text.write_text(words, encoding="utf-8")
                    os.replace(text, folder / text.name)
                os.replace(wav, folder / wav.name)
            return {"id": name}
