import os
import sys
from pathlib import Path

import pytest

# Ensure mock mode and backend root on sys.path before app imports
os.environ.setdefault("AI_PROVIDER_MODE", "mock")
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture
def media_root(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Provide an isolated temporary MEDIA_ROOT for voice and TTS tests."""
    from app.config import settings

    monkeypatch.setattr(settings, "MEDIA_ROOT", str(tmp_path))
    (tmp_path / "voice").mkdir(parents=True, exist_ok=True)
    (tmp_path / "tts").mkdir(parents=True, exist_ok=True)
    return tmp_path
