"""Extend the pinned upstream app in memory, keeping its entry point and authentication."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import Depends
from fastapi.middleware.cors import CORSMiddleware
from irodori_openai_tts.app import app, require_auth, settings, voice_registry
from irodori_openai_tts.__main__ import main
from fish_clone import install


def local_origins():
    # Personal Risu hosts stay on this PC across launcher updates.
    path = Path(os.environ["LOCALAPPDATA"], "OmniNexus", "IrodoriV5", "risu-origins.txt")
    origins = []
    if path.is_file():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            url = urlsplit(line.strip())
            if url.scheme in ("http", "https") and url.hostname and not url.username and "*" not in url.netloc:
                origins.append(f"{url.scheme}://{url.netloc.lower()}")
    return origins


# Risu's local port varies. Respect an explicit upstream origin list when provided.
if not settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=local_origins(),
        allow_private_network=True,
        allow_origin_regex=r"https?://(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?",
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

install(app, voice_registry.ensure_dir(), voice_registry.get_file, dependencies=[Depends(require_auth)])

if __name__ == "__main__":
    main()
