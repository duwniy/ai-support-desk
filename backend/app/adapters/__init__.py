from functools import lru_cache

from app.adapters.base import AIProvider
from app.adapters.custom_http import HttpCustomAIProvider
from app.adapters.mock import MockAIProvider
from app.config import settings


@lru_cache
def get_ai_provider() -> AIProvider:
    """Return the configured AIProvider implementation (mock or custom)."""
    if settings.AI_PROVIDER_MODE == "custom":
        return HttpCustomAIProvider()
    return MockAIProvider()
