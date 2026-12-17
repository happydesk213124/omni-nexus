"""Run once in each one-click venv with argument irodori or qwen3. No model or real voice needed."""
import io
import json
import os
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch

import soundfile as sf
from fastapi.testclient import TestClient

engine = sys.argv[1]
assert engine in ("irodori", "qwen3")
root = Path(__file__).resolve().parents[1] / "oneclick"
assert (root / "irodori-tts/fish_clone.py").read_bytes() == (root / "qwen3-tts/fish_clone.py").read_bytes()
sys.path.insert(0, str(root / (engine + "-tts")))
with tempfile.TemporaryDirectory() as folder:
    os.environ.update(IRODORI_VOICES_DIR=folder, QWEN_VOICES_DIR=folder, HF_HUB_OFFLINE="1", IRODORI_PRELOAD="false")
    if engine == "irodori":
        os.environ["LOCALAPPDATA"] = folder
        config = Path(folder, "OmniNexus", "IrodoriV5", "risu-origins.txt")
        config.parent.mkdir(parents=True)
        config.write_text("https://risu.example.ts.net:6002/\n", encoding="utf-8-sig")
        from omni_irodori import app
    else:
        from qwen3_tts_server import app
    client = TestClient(app)
    if engine == "irodori" and not os.getenv("IRODORI_CORS_ORIGINS"):
        for route in ("fish-clone", "speech", "voices"):
            allowed = ("http://localhost:6001", "http://127.0.0.1:8123", "https://risu.example.ts.net:6002")
            for origin in (*allowed, "https://localhost.example.org", "https://risu.example.ts.net:6003", "null"):
                response = client.options("/v1/audio/" + route, headers={
                    "Origin": origin, "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "content-type,authorization",
                    "Access-Control-Request-Private-Network": "true",
                })
                if origin not in allowed:
                    assert response.status_code == 400
                    assert "access-control-allow-origin" not in response.headers
                else:
                    assert response.status_code == 200, response.text
                    assert response.headers["access-control-allow-origin"] == origin
                    assert response.headers["access-control-allow-private-network"] == "true"
    path = "/v1/audio/fish-clone"
    fish_id = "a" * 32
    name = "omni-fish-" + fish_id
    payload = {"fish_id": fish_id}
    audio = io.BytesIO()
    sf.write(audio, [0.0] * 24000, 24000, format="MP3")
    def metadata(url):
        return json.dumps({"samples": [{"audio": url, "text": "test"}]}).encode()
    with patch("fish_clone.download", side_effect=[
        metadata("https://fish.audio.example/sample.mp3"),
        metadata("https://platform.r2.fish.audio/test.mp3"), audio.getvalue()
    ]) as request:
        assert client.post(path, json={"fish_id": "../invalid"}).status_code == 422
        assert client.post(path, json=payload).status_code == 422
        for _ in range(2):
            result = client.post(path, json=payload)
            assert result.status_code == 200 and result.json()["id"] == name, result.text
        assert request.call_count == 3
        assert sf.info(Path(folder, name + ".wav")).samplerate == 24000
        if engine == "qwen3":
            assert Path(folder, name + ".txt").read_text() == "test"
        assert name in client.get("/v1/audio/voices").text
    print(engine, "Fish clone API OK")
