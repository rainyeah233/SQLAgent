"""对话服务：调 Agent，把最终状态整理成接口要的字段。"""

import json
import logging
import math
import re
import time
from collections.abc import AsyncIterator
from typing import Any
from uuid import uuid4

from langchain_core.messages import HumanMessage

from app.agent.graph import MAX_STEPS, AgentState, build_graph, run_agent
from app.errors import describe

logger = logging.getLogger(__name__)

STEP_LABELS = {
    "check_mysql_version": "检查 MYSQL 版本",
    "get_all_tables_info": "获取所有表结构",
    "search_training_data": "检索训练数据",
    "execute_sql": "执行只读 SQL",
}


def _sse(event_type: str, payload: dict[str, Any]) -> dict[str, str]:
    """把同一种是打包成 sse-starlette需要的{"event", "data"}两项

    Returns:
    形状 {"event": event_type, "data": JSON 字符串}。"""
    data = json.dumps({"type": event_type, **payload}, ensure_ascii=False)
    return {"event": event_type, "data": data}


def _chunk_text(chunk: Any) -> str:
    """从流式 chunk 里提取可展示文本：content 是字符串直接用，是内容块列表只拼 text 块。

    Returns:
    可展示文本；取不到时为空字符串。"""
    content = getattr(chunk, "content", "")
    if isinstance(content, list):
        return "".join(part.get("text", "") for part in content if isinstance(part, dict))
    return content if isinstance(content, str) else ""


def _tool_detail(tool: str, args: dict[str, Any]) -> str:
    """给 step 事件补一句参数摘要：execute_sql 展示 SQL，search_training_data 展示检索词。

    Returns:
    参数摘要文本；无摘要时为空字符串。"""
    if tool == "execute_sql":
        return str(args.get("sql", ""))
    if tool == "search_training_data":
        return str(args.get("question", ""))
    return ""


def _step_status(tool: str, output: str) -> str:
    """按工具名与输出文本判断这一步是 completed 还是 failed。

    Returns:
    「completed」或「failed」。"""
    if tool not in STEP_LABELS:
        return "failed"
    if output.startswith(("SQL 校验失败", "SQL 执行失败")):
        return "failed"
    if output.startswith("训练数据检索暂不可用"):
        return "failed"
    return "completed"


def _data_payload(record: dict[str, Any]) -> dict[str, Any]:
    """把一条 query_results 记录转成 data 事件的 payload；失败记录也推，columns/rows 为空。

    Returns:
    含 sql/columns/rows/truncated，失败时加 error。"""
    payload = {
        "sql": record.get("sql", ""),
        "columns": record.get("columns", []),
        "rows": record.get("rows", []),
        "truncated": bool(record.get("truncated", False)),
    }
    if "error" in record:
        payload["error"] = record["error"]
    return payload


def _parse_chart_config(answer: str) -> dict[str, Any] | None:
    """从最终回答中抠出 chartconfig 围栏内的 JSON；没有、不合法或不是对象都返回 None。

    Returns:
    解析出的配置对象或 None。"""
    match = re.search(r"```chartconfig\s*(.*?)\s*```", answer, re.DOTALL)
    if match is None:
        return None
    try:
        config = json.loads(match.group(1))
    except json.JSONDecodeError:
        return None
    return config if isinstance(config, dict) else None


def _to_number(value: Any) -> float | None:
    """把单元格或图表数值转成 float；bool、日期、城市名等转不了返回 None。

    Returns:
    成功返回浮点数，否则 None。"""
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        try:
            return float(value.replace(",", ""))
        except ValueError:
            return None
    return None


def _chart_is_valid(config: dict[str, Any], query_results: list[dict[str, Any]]) -> bool:
    """校验图表配置里的每个数值都能在真实查询结果里找到，防模型编造数据。

    Returns:
    所有数值都能在真实结果中找到返回 True，否则 False。"""
    data = config.get("data")
    if not isinstance(data, dict):
        return False
    labels = data.get("labels")
    datasets = data.get("datasets")
    if not isinstance(labels, list) or not isinstance(datasets, list) or not datasets:
        return False
    real_numbers = []
    for item in query_results:
        for row in item.get("rows", []):
            for cell in row:
                number = _to_number(cell)
                if number is not None:
                    real_numbers.append(number)
    if not real_numbers:
        return False
    for dataset in datasets:
        values = dataset.get("data") if isinstance(dataset, dict) else None
        if not isinstance(values, list) or len(values) != len(labels):
            return False
        for value in values:
            number = _to_number(value)
            if number is None:
                return False
            if not any(
                math.isclose(number, real, rel_tol=1e-6, abs_tol=0.01) for real in real_numbers
            ):
                return False
    return True


def _agent_events(last: Any, pending: dict[str, dict[str, Any]]) -> list[dict[str, str]]:
    """agent 节点刚结束：把模型要调的每个工具转成 running 步骤事件，并在 pending 里记下待配对信息。

    Returns:
    每个工具一条 _sse 打包好的 running 步骤事件。"""
    events = []
    for call in getattr(last, "tool_calls", []) or []:
        step = {
            "tool": call["name"],
            "label": STEP_LABELS.get(call["name"], "未知工具"),
            "detail": _tool_detail(call["name"], call.get("args", {})),
        }
        pending[call["id"]] = {"step": step, "started": time.perf_counter()}
        events.append(_sse("step", {"step_id": call["id"], **step, "status": "running"}))
    return events


def _tools_events(
    update: dict[str, Any],
    pending: dict[str, dict[str, Any]],
    seen: int,
) -> tuple[list[dict[str, str]], int]:
    """tools 节点刚结束：给每个 ToolMessage 配回收尾事件（状态+耗时），并推本轮新增的 data 事件。

    Returns:
    (本轮要推的事件列表, 新的 seen)。"""
    events = []
    for message in update.get("messages", []):
        entry = pending.pop(getattr(message, "tool_call_id", ""), None)
        if entry is None:
            continue
        step = entry["step"]
        status = _step_status(step["tool"], str(message.content))
        duration_ms = int((time.perf_counter() - entry["started"]) * 1000)
        events.append(
            _sse(
                "step",
                {
                    "step_id": message.tool_call_id,
                    **step,
                    "status": status,
                    "duration_ms": duration_ms,
                },
            )
        )
    records = update.get("query_results", [])
    for record in records[seen:]:
        events.append(_sse("data", _data_payload(record)))
    return events, len(records)


async def _graph_events(
    graph: Any,
    initial: dict[str, Any],
    box: dict[str, Any],
    session_id: str,
) -> AsyncIterator[dict[str, str]]:
    """跑状态图并用 astream 三路事件实时产出 token/step/data 的 SSE 事件。

    Returns:
    逐个产出 _sse 打包的事件 dict。"""
    pending = {}
    seen = 0
    try:
        async for mode, data in graph.astream(
            initial,
            config={
                "recursion_limit": MAX_STEPS,
                "configurable": {"thread_id": session_id},
            },
            stream_mode=["messages", "updates", "values"],
        ):
            if mode == "values":
                box["final_state"] = data
            elif mode == "messages":
                chunk, metadata = data
                text = _chunk_text(chunk) if metadata.get("langgraph_node") == "agent" else ""
                if text:
                    yield _sse("token", {"content": text})
            else:
                node, update = next(iter(data.items()))
                if node == "agent":
                    for event in _agent_events(update["messages"][-1], pending):
                        yield event
                elif node == "tools":
                    events, seen = _tools_events(update, pending, seen)
                    for event in events:
                        yield event
    except Exception:
        for step_id, entry in pending.items():
            step = entry["step"]
            duration_ms = int((time.perf_counter() - entry["started"]) * 1000)
            yield _sse(
                "step", {"step_id": step_id, **step, "status": "failed", "duration_ms": duration_ms}
            )
        raise


async def stream_chat(
    question: str, session_id: str | None = None
) -> AsyncIterator[dict[str, str]]:
    """流式问答入口：产出 token/step/data 事件，结束后按校验结果补 chart/answer/done，异常统一转 error。

    Returns:
    SSE 事件 dict 流（由路由层交给 EventSourceResponse）。"""
    session_id = session_id or uuid4().hex
    graph = build_graph()
    initial = {"messages": [HumanMessage(content=question)], "query_results": []}
    box = {}
    try:
        async for event in _graph_events(graph, initial, box, session_id):
            yield event
        state = box.get("final_state", {})
        answer = _answer_text(state) if state.get("messages") else ""
        if answer:
            config = _parse_chart_config(answer)
            if config is not None and _chart_is_valid(config, state.get("query_results", [])):
                yield _sse("chart", {"config": config})
            yield _sse("answer", {"content": answer})
        yield _sse("done", {"session_id": session_id})
    except Exception as exc:
        info = describe(exc)
        logger.error("stream %s -> %s: %s", question[:100], info.code, exc)
        yield _sse("error", info.body())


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
    queries = []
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


async def chat(question: str, session_id: str | None = None) -> dict[str, Any]:
    """一次问答：带会话号跑 Agent，返回问题、成功查询、分析文本与会话号。

    Returns:
    含 question、queries、answer、session_id。"""
    session_id = session_id or uuid4().hex
    state = await run_agent(question, session_id)
    return {
        "question": question,
        "queries": _export_queries(state),
        "answer": _answer_text(state),
        "session_id": session_id,
    }
