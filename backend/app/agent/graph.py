"""Agent 状态图：agent 节点与 tools 节点循环，带步数上限。"""

import json
import ssl
from typing import Annotated, Any, TypedDict, cast
from uuid import uuid4

import certifi
import httpx
from langchain_core.messages import (
    AIMessage,
    BaseMessage,
    HumanMessage,
    SystemMessage,
    ToolMessage,
)
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import BaseTool
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from pydantic import SecretStr  # 用来包 api_key，匹配 ChatOpenAI 的 SecretStr 注解

from app.agent.prompts import SYSTEM_PROMPT
from app.agent.tools import TOOLS
from app.config import get_settings

MAX_STEPS = 25
LLM_TIMEOUT = 60

TOOL_MAP: dict[str, BaseTool] = {tool.name: tool for tool in TOOLS}

CHECKPOINTER = InMemorySaver()


class AgentState(TypedDict):
    """状态图的共享状态"""

    messages: Annotated[list[BaseMessage], add_messages]
    query_results: list[dict[str, Any]]


def get_llm() -> ChatOpenAI:
    """按配置创建LLM客户端。"""
    settings = get_settings()
    # 显式用 certifi 根证书，绕开终端里可能失效的 SSL_CERT_FILE
    ssl_ctx = ssl.create_default_context(cafile=certifi.where())
    return ChatOpenAI(
        # ChatOpenAI 字段注解是 SecretStr，Pylance 不模拟 Pydantic 的 str->SecretStr 转换，
        # 手动包一层既消静态告警，也让密钥在日志/traceback 中自动打码
        api_key=SecretStr(settings.llm_api_key),
        base_url=settings.llm_base_url,
        model=settings.llm_model,
        timeout=LLM_TIMEOUT,
        temperature=settings.llm_temperature,
        # 字段 alias 是 max_completion_tokens：Pylance 合成 __init__ 只认 alias，不认 max_tokens
        max_completion_tokens=settings.llm_max_tokens,
        # 同步/异步默认客户端都自己建，langchain 不再自己建默认客户端去读环境变量
        http_client=httpx.Client(verify=ssl_ctx, timeout=LLM_TIMEOUT),
        http_async_client=httpx.AsyncClient(verify=ssl_ctx, timeout=LLM_TIMEOUT),
    )


async def agent_node(state: AgentState) -> dict[str, Any]:
    """执行单步Agent推理，结合系统提示词、历史消息、工具调用进行推理。"""
    llm = get_llm().bind_tools(TOOLS)
    history = [SystemMessage(content=SYSTEM_PROMPT), *state["messages"]]
    reply = await llm.ainvoke(history)
    return {"messages": [reply]}


async def tools_node(state: AgentState) -> dict[str, Any]:
    """依次执行模型请求的工具，并记录每次 execute_sql。"""
    last = state["messages"][-1]
    results = []
    queries = list(state.get("query_results", []))
    for call in getattr(last, "tool_calls", []) or []:  # for call in last.tool_calls:
        name = call["name"]
        args = call.get("args", {})
        tool = TOOL_MAP.get(name)
        if tool is None:
            output = f"未知工具：{name}"
        else:
            raw = await tool.ainvoke(args)
            output = raw if isinstance(raw, str) else str(raw)
        results.append(ToolMessage(content=output, tool_call_id=call["id"], name=name))
        if name == "execute_sql":
            try:
                parsed = json.loads(output)
            except json.JSONDecodeError:
                parsed = {"error": output}
            queries.append({"sql": args.get("sql", ""), **parsed})
    return {"messages": results, "query_results": queries}


def route_after_agent(state: AgentState) -> str:
    """有工具调用就去 tools，否则结束。"""
    last = state["messages"][-1]
    if isinstance(last, AIMessage) and last.tool_calls:
        return "tools"
    return END


def build_graph():
    """组装并编译状态图：START → agent ⇄ tools → END，并挂上会话存档器。

    Returns:
    编译后的 StateGraph（支持 ainvoke，按 config["configurable"]["thread_id"] 隔离历史）。"""
    builder = StateGraph(AgentState)
    builder.add_node("agent", agent_node)
    builder.add_node("tools", tools_node)
    builder.add_edge(START, "agent")
    builder.add_conditional_edges("agent", route_after_agent, {"tools": "tools", END: END})
    builder.add_edge("tools", "agent")
    return builder.compile(checkpointer=CHECKPOINTER)


async def run_agent(question: str, session_id: str | None = None) -> AgentState:
    """跑完一次问答，返回最终状态；同一 session_id 会带上之前的对话历史。

    Returns:
    含 messages（历史 + 本轮）与 query_results（仅本轮）。"""
    graph = build_graph()
    thread_id = session_id or uuid4().hex
    initial: AgentState = {
        "messages": [HumanMessage(content=question)],
        "query_results": [],
    }
    config: RunnableConfig | None = {  # 运行配置
        "recursion_limit": MAX_STEPS,
        "configurable": {"thread_id": thread_id},
    }
    # cast 只是给静态检查器的断言，零运行时开销，返回值仍是含 messages/query_results 的状态字典
    return cast(AgentState, await graph.ainvoke(initial, config=config))
