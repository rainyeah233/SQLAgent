"""对话路由：POST /api/chat（非流式），负责参数校验与响应序列化。"""

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services.chat import chat as chat_service

router = APIRouter(prefix="/api", tags=["chat"])


class ChatRequest(BaseModel):
    """对话请求体：question 必填，长度 1~500；越界由 FastAPI 返回 422，不进服务层。"""

    question: str = Field(min_length=1, max_length=500)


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


@router.post("/chat", response_model=ChatResponse)
async def chat_endpoint(payload: ChatRequest) -> ChatResponse:
    """问答接口：接收问题，转交服务层跑 Agent，按响应模型返回。

    Returns:
    含 question、queries（QueryData 列表）、answer。"""
    result = await chat_service(payload.question)
    return ChatResponse(**result)
