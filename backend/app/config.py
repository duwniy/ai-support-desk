from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Database
    DATABASE_URL: str = "postgresql+asyncpg://support:support@postgres:5432/support_desk"
    SYNC_DATABASE_URL: str = "postgresql://support:support@postgres:5432/support_desk"

    # Auth & Security
    WIDGET_JWT_SECRET: str = "dev-widget-jwt-secret-change-in-prod-32chars"
    BANK_WIDGET_JWT_SECRET: str = "dev-bank-widget-jwt-secret-change-in-prod-32c"
    CLINIC_WIDGET_JWT_SECRET: str = "dev-clinic-widget-jwt-secret-change-in-prod-32"
    WIDGET_JWT_TTL_SECONDS: int = 3600
    HOST_SERVICE_KEY: str = "dev-host-service-key-change-in-prod"
    ALLOWED_ORIGINS: str = "http://localhost,http://localhost:80"

    # Staff / Admin RBAC Auth (strictly isolated from Widget JWTs)
    STAFF_JWT_SECRET: str = "dev-staff-jwt-secret-change-in-prod-32chars"
    ADMIN_EMAIL: str = "admin@shop.uz"
    ADMIN_PASSWORD: str = "password123"
    ADMIN_JWT_SECRET: str = "dev-staff-jwt-secret-change-in-prod-32chars"

    # Storage & Support Fallback
    MEDIA_ROOT: str = "/data/media"
    SUPPORT_CONTACT_EMAIL: str = "support@demoshop.example"
    SUPPORT_CONTACT_PHONE: str = "+1-800-555-0199"

    # AI Provider (mock | custom)
    AI_PROVIDER_MODE: Literal["mock", "custom"] = "mock"
    CUSTOM_AI_BASE_URL: str = "https://api.example.com/v1"
    CUSTOM_AI_API_KEY: str = "sk-placeholder"
    LLM_MODEL: str = "gpt-4o-mini"
    EMBEDDING_MODEL: str = "text-embedding-3-small"
    EMBEDDING_DIM: int = 1536
    RERANK_MODEL: str = "bge-reranker-v2-m3"
    STT_MODEL: str = "whisper-1"
    TTS_MODEL: str = "tts-1"
    TTS_VOICE: str = "alloy"
    HOST_ORDERS_API_URL: str = "http://backend:8000"

    @property
    def allowed_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
