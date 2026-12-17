"""Extend the pinned upstream app in memory, keeping its entry point and authentication."""
from fastapi import Depends
from fastapi.middleware.cors import CORSMiddleware
from irodori_openai_tts.app import app, require_auth, settings, voice_registry
from irodori_openai_tts.__main__ import main
from fish_clone import install


# Match the Qwen3 launcher by default, preserving a server owner's explicit CORS policy.
if not settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_private_network=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

install(app, voice_registry.ensure_dir(), voice_registry.get_file, dependencies=[Depends(require_auth)])

if __name__ == "__main__":
    main()
