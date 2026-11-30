"""Gemini runtime: the OpenAI Agents SDK loop on Gemini's OpenAI-compatible API."""

from typing import Any

from agents import OpenAIProvider, function_tool

from app.core.config import Settings
from app.runtimes import AgentConfig, AgentResultStatus
from app.runtimes.gemini_runtime import GEMINI_OPENAI_BASE_URL, GeminiAgentRuntime
from tests.test_runtime_orchestrator import (
    ScriptedModel,
    ScriptedProvider,
    _message,
    _tool_call,
    run,
)


def agent(**overrides: Any) -> AgentConfig:
    base = dict(id="g", name="G", instructions="Be helpful.", runtime="gemini")
    base.update(overrides)
    return AgentConfig(**base)


def scripted(turns, **kw) -> tuple[GeminiAgentRuntime, ScriptedProvider, ScriptedModel]:
    model = ScriptedModel(turns)
    provider = ScriptedProvider(model)
    return GeminiAgentRuntime(model_provider=provider, **kw), provider, model


def test_gemini_runtime_uses_default_gemini_model():
    rt, provider, _ = scripted([[_message("hello from gemini")]])
    result = run(rt.execute(agent(), {"task": "hi"}))
    assert result.status == AgentResultStatus.COMPLETED
    assert result.output == "hello from gemini"
    assert result.runtime == "gemini"
    assert result.model == "gemini-3.8-flash"
    assert provider.requested == ["gemini-3.8-flash"]
    assert result.usage.total_tokens == 15


def test_gemini_agent_model_overrides_default():
    rt, provider, _ = scripted([[_message("ok")]], default_model="gemini-3.5-flash-lite")
    result = run(rt.execute(agent(model="gemini-4-argon"), {"task": "t"}))
    assert provider.requested == ["gemini-4-argon"]
    assert result.model == "gemini-4-argon"


def test_gemini_runs_function_tools():
    @function_tool
    def add(a: int, b: int) -> int:
        return a + b

    rt, _, model = scripted(
        [[_tool_call("add", {"a": 2, "b": 3})], [_message("5")]],
        tool_factories={"add": lambda: add},
    )
    result = run(rt.execute(agent(tools=["add"]), {"task": "add"}))
    assert result.ok and result.output == "5"
    assert model.seen[0]["tools"] == ["add"]


def test_gemini_has_no_openai_hosted_web_search():
    rt, _, _ = scripted([[_message("never")]])
    result = run(rt.execute(agent(tools=["web_search"]), {"task": "t"}))
    assert result.status == AgentResultStatus.FAILED
    assert "web_search" in result.error and "gemini" in result.error


def test_gemini_without_key_fails_clearly():
    rt = GeminiAgentRuntime(api_key=None)
    result = run(rt.execute(agent(), {"task": "t"}))
    assert result.status == AgentResultStatus.FAILED
    assert "GEMINI_API_KEY" in result.error


def test_gemini_provider_targets_gemini_endpoint_with_chat_completions():
    rt = GeminiAgentRuntime(api_key="test-key")
    assert isinstance(rt.model_provider, OpenAIProvider)
    client = rt.model_provider._get_client()
    assert str(client.base_url) == GEMINI_OPENAI_BASE_URL
    assert client.api_key == "test-key"
    assert rt.model_provider._use_responses is False
    assert rt.tracing_disabled is True


def test_gemini_suggests_configured_default_model():
    rt = GeminiAgentRuntime(api_key=None, default_model="gemini-custom")
    assert rt.suggested_models[0] == "gemini-custom"


def test_settings_read_gemini_env(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "abc")
    monkeypatch.setenv("GEMINI_DEFAULT_MODEL", "gemini-3.5-flash-lite")
    s = Settings(_env_file=None)
    assert s.gemini_api_key.get_secret_value() == "abc"
    assert s.gemini_default_model == "gemini-3.5-flash-lite"


def test_settings_accept_google_api_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("GOOGLE_API_KEY", "xyz")
    assert Settings(_env_file=None).gemini_api_key.get_secret_value() == "xyz"
