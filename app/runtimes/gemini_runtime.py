"""Runtime adapter for Google Gemini models.

Gemini serves an OpenAI-compatible Chat Completions endpoint, so this adapter
reuses :class:`OpenAIAgentRuntime` (the OpenAI Agents SDK loop: tools, MCP,
memory, step limits and timeouts) and only swaps the model provider. Agents
pick it with ``runtime: "gemini"`` and a Gemini ``model`` such as
``gemini-3.8-flash``.
"""

from __future__ import annotations

from typing import Any

from agents import ModelProvider, OpenAIProvider

from app.runtimes.base import AgentConfig, AgentResult, AgentResultStatus
from app.runtimes.openai_runtime import OpenAIAgentRuntime, ToolFactory

GEMINI_OPENAI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"
DEFAULT_GEMINI_MODEL = "gemini-3.8-flash"

#: Offered in the dashboard's model picker. Any Gemini model id works; these
#: are only suggestions.
SUGGESTED_GEMINI_MODELS = [
    "gemini-3.8-flash",
    "gemini-4-argon",
    "gemini-3.1-pro-preview",
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash-lite",
]


class GeminiAgentRuntime(OpenAIAgentRuntime):
    """Runs agents on Gemini through its OpenAI-compatible endpoint.

    * The API key comes from ``GEMINI_API_KEY`` (never from agent config). With
      no key, runs fail with a clear error instead of reaching any provider,
      so an OpenAI key is never sent to Google.
    * OpenAI hosted tools (``web_search``) are not available: they only exist
      on OpenAI's Responses API. Function tools, MCP tools and ``memory`` work.
    * Tracing is off, because the SDK uploads traces to OpenAI.
    """

    name = "gemini"

    def __init__(
        self,
        *,
        api_key: str | None = None,
        base_url: str = GEMINI_OPENAI_BASE_URL,
        default_model: str | None = DEFAULT_GEMINI_MODEL,
        tool_factories: dict[str, ToolFactory] | None = None,
        model_provider: ModelProvider | None = None,
        suggested_models: list[str] | None = None,
        **kwargs: Any,
    ) -> None:
        kwargs.setdefault("tracing_disabled", True)
        if model_provider is None and api_key:
            model_provider = OpenAIProvider(api_key=api_key, base_url=base_url, use_responses=False)
        super().__init__(
            default_model=default_model,
            tool_factories={} if tool_factories is None else tool_factories,
            model_provider=model_provider,
            **kwargs,
        )
        self.suggested_models = list(
            SUGGESTED_GEMINI_MODELS if suggested_models is None else suggested_models
        )
        if default_model and default_model not in self.suggested_models:
            self.suggested_models.insert(0, default_model)

    async def execute(self, agent_config: AgentConfig, task_input: dict[str, Any]) -> AgentResult:
        if self.model_provider is None:
            return AgentResult(
                agent_id=agent_config.id,
                runtime=self.name,
                status=AgentResultStatus.FAILED,
                model=agent_config.model or self.default_model,
                error="GEMINI_API_KEY is not set on the server, so Gemini agents cannot run",
            )
        return await super().execute(agent_config, task_input)
