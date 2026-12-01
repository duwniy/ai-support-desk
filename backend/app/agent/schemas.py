from typing import Any, Literal, TypedDict

from pydantic import BaseModel, Field, field_validator


class TriageResult(BaseModel):
    """Structured classification output from the triage node."""

    intent: Literal[
        "greeting",
        "policy_qa",
        "order_lookup",
        "combined",
        "unsupported_mutation",
        "prompt_injection",
        "out_of_scope",
    ]
    filters: dict[str, str] = Field(default_factory=dict)
    order_id: str | None = None

    @field_validator("filters", mode="before")
    @classmethod
    def _coerce_filters(cls, value: Any) -> dict[str, str]:
        if not isinstance(value, dict):
            return {}
        return {
            str(k): str(v).strip()
            for k, v in value.items()
            if v is not None and str(v).strip()
        }


class AgentState(TypedDict, total=False):
    """LangGraph state passed between triage, gather_context, and respond nodes."""

    conversation_id: str
    tenant_id: str
    tenant_slug: str
    system_prompt: str
    customer_id: str
    assistant_message_id: str
    user_text: str
    history: list[dict[str, str]]
    intent: str
    filters: dict[str, str]
    order_id: str | None
    retrieved_chunks: list[dict[str, Any]]
    order_data: dict[str, Any] | None
    citations: list[dict[str, Any]]
    response_text: str
    outcome: str
