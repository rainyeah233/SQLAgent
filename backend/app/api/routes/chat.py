"""对话路由：POST /api/chat（非流式）与 POST /api/chat/stream（SSE 流式）。"""

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field
from sse_starlette.sse import EventSourceResponse

from app.services.chat import chat as chat_service, stream_chat

router = APIRouter(prefix="/api", tags=["chat"])


class ChatRequest(BaseModel):
    """对话请求体：question 必填 1~500 字符；session_id 可选，给了就续聊该会话，取值范围 1~64 字符。"""

    question: str = Field(min_length=1, max_length=500)
    session_id: str | None = Field(default=None, min_length=1, max_length=64)


class QueryData(BaseModel):
    """一次成功执行的查询结果（响应里 queries 的元素）：sql/columns/rows/truncated 四字段与 _export_queries 的输出一一对应。"""

    sql: str
    columns: list[str]
    rows: list[list[Any]]
    truncated: bool


class ChatResponse(BaseModel):
    """对话响应体：原问题 + 按顺序的成功查询 + 分析文本；字段名与 chat() 返回 dict 的键一致，可直接 ChatResponse(**result)。"""

    question: str
    queries: list[QueryData]
    answer: str
    session_id: str


@router.post("/chat", response_model=ChatResponse)
async def chat_endpoint(payload: ChatRequest) -> ChatResponse:
    """问答接口：接收问题，转交服务层跑 Agent，按响应模型返回。

    Returns:
    含 question、queries（QueryData 列表）、answer。"""
    result = await chat_service(payload.question, payload.session_id)
    return ChatResponse(**result)


@router.post("/chat/stream")
async def chat_stream_endpoint(payload: ChatRequest) -> EventSourceResponse:
    """流式问答接口：校验请求体后，把服务层 SSE 事件生成器交给 EventSourceResponse。

    Returns:
    SSE 响应（text/event-stream）。"""
    return EventSourceResponse(stream_chat(payload.question, payload.session_id))
