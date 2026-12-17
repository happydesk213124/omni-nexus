"""Extend the pinned upstream app in memory, keeping its entry point and authentication."""
from fastapi import Depends
from fastapi.middleware.cors import CORSMiddleware
from irodori_openai_tts.app import app, require_auth, settings, voice_registry
from irodori_openai_tts.__main__ import main
from fish_clone import install

# Risu's local port varies. Respect an explicit upstream origin list when provided.
if not settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"https?://(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?",
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

install(app, voice_registry.ensure_dir(), voice_registry.get_file, dependencies=[Depends(require_auth)])

if __name__ == "__main__":
    main()
