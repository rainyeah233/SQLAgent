"""统一错误响应：把运行时异常翻译成 {code, message, detail?}，接口响应与流式 error 事件共用。"""

from dataclasses import dataclass
from typing import Any

from langgraph.errors import GraphRecursionError
from openai import APIConnectionError, APITimeoutError, AuthenticationError, BadRequestError


@dataclass
class ErrorInfo:
    """一条错误的标准形状：HTTP 状态码 + 业务错误码 + 给人看的说明 + 可选明细。"""

    status: int
    code: str
    message: str
    detail: str | None = None

    def body(self) -> dict[str, Any]:
        """把 ErrorInfo 转成响应体 dict；detail 为 None 时不带这个键。

        Returns:
        形状 {"code": str, "message": str} 或再加 "detail"。"""
        result: dict[str, Any] = {"code": self.code, "message": self.message}
        if self.detail is not None:
            result["detail"] = self.detail
        return result


def describe(exc: BaseException) -> ErrorInfo:
    """把一个异常翻译成 ErrorInfo；认不出的统一按 500 内部错误处理。"""
    if isinstance(exc, GraphRecursionError):
        return ErrorInfo(500, "agent_step_limit", "分析步骤超过上限")
    if isinstance(exc, APITimeoutError):
        return ErrorInfo(504, "llm_timeout", "LLM 响应超时，请稍后重试")
    if isinstance(exc, APIConnectionError):
        return ErrorInfo(502, "llm_unavailable", "LLM 服务连接失败")
    if isinstance(exc, AuthenticationError):
        return ErrorInfo(502, "llm_auth_failed", "LLM 密钥无效或已过期")
    if isinstance(exc, BadRequestError):
        return ErrorInfo(502, "llm_bad_request", "LLM 拒绝了这次请求")
    return ErrorInfo(500, "internal_error", "服务器内部错误，请稍后重试")
