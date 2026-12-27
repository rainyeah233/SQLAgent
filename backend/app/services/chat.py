"""对话服务：调 Agent，把最终状态整理成接口要的字段。"""

from typing import Any

from app.agent.graph import AgentState, run_agent


def _answer_text(state: AgentState) -> str:
    """取最后一条消息的文本内容，拼成最终分析字符串。

    Returns:
    最终回答的纯文本；无文本时返回空字符串。"""
    content = state["messages"][-1].content
    if isinstance(content, list):
        return "".join(part.get("text", "") for part in content if isinstance(part, dict))
    return str(content)


def _export_queries(state: AgentState) -> list[dict[str, Any]]:
    """把成功的 execute_sql 记录整理成接口要的四字段形状，失败记录跳过。

    Returns:
    按执行顺序，每条含 sql/columns/rows/truncated。"""
    queries: list[dict[str, Any]] = []
    for item in state.get("query_results", []):
        if "columns" not in item:
            continue
        queries.append(
            {
                "sql": item.get("sql", ""),
                "columns": item["columns"],
                "rows": item.get("rows", []),
                "truncated": bool(item.get("truncated", False)),
            }
        )
    return queries


async def chat(question: str) -> dict[str, Any]:
    """一次问答的服务入口：跑 Agent，返回问题、成功查询与分析文本。

    Returns:
    形状为 {"question": str, "queries": list[dict], "answer": str}。"""
    state = await run_agent(question)
    return {
        "question": question,
        "queries": _export_queries(state),
        "answer": _answer_text(state),
    }
