"""Extend the pinned upstream app in memory, keeping its entry point and authentication."""
from fastapi import Depends
from irodori_openai_tts.app import app, require_auth, voice_registry
from irodori_openai_tts.__main__ import main
from fish_clone import install

install(app, voice_registry.ensure_dir(), voice_registry.get_file, dependencies=[Depends(require_auth)])

if __name__ == "__main__":
    main()
