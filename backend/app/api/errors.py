"""接口层异常处理器：把请求类错误与运行时异常统一变成 {code, message, detail?} 响应。"""

import logging

from fastapi import (
    FastAPI,
    Request,
)
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from langgraph.errors import GraphRecursionError
from starlette.exceptions import (
    HTTPException as StarletteHTTPException,
)

from app.db.query import SQLValidationError
from app.errors import ErrorInfo, describe

logger = logging.getLogger(__name__)

_HTTP_CODES = {
    400: "bad_request",
    404: "not_found",
    405: "method_not_allowed",
}


async def _validation_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """请求参数校验失败 → 422，detail 带字段级错误明细。

    Returns:
    状态码 422，体为 ErrorInfo.body()。"""
    detail = jsonable_encoder(exc.errors())
    info = ErrorInfo(422, "validation_error", "请求参数不合法", detail)
    return JSONResponse(status_code=info.status, content=info.body())


async def _http_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    """HTTPException（404 / 405 / 400 等）→ 保留原状态码的统一错误体。

    Returns:
    状态码沿用 exc.status_code，体为 ErrorInfo.body()。"""
    code = _HTTP_CODES.get(exc.status_code, "http_error")
    info = ErrorInfo(exc.status_code, code, str(exc.detail))
    return JSONResponse(status_code=info.status, content=info.body())


async def _sql_handler(request: Request, exc: SQLValidationError) -> JSONResponse:
    """SQL 只读校验失败 → 400 invalid_sql，说明取异常原文（本就是给用户看的）。

    Returns:
    状态码 400，体为 ErrorInfo.body()。"""
    info = ErrorInfo(400, "invalid_sql", str(exc))
    return JSONResponse(status_code=info.status, content=info.body())


async def _unhandled_handler(request: Request, exc: Exception) -> JSONResponse:
    """其余异常交给 describe() 映射成 ErrorInfo；5xx 记一行日志，异常原文不回显。

    Returns:
    状态码取 info.status（通常 500/502/504），体为 ErrorInfo.body()。"""
    info = describe(exc)
    if info.status >= 500:
        logger.error("%s %s -> %s: %s", request.method, request.url.path, info.code, exc)
    return JSONResponse(status_code=info.status, content=info.body())


def register_error_handlers(app: FastAPI) -> None:
    """把五类异常的处理器注册到 FastAPI 应用上（请求校验 / HTTPException / SQL 校验 / 步数超限 / Exception 兜底）。

    Returns:
    无返回值。"""
    app.add_exception_handler(RequestValidationError, _validation_handler)  # type: ignore[arg-type]
    app.add_exception_handler(
        StarletteHTTPException,
        _http_handler,  # type: ignore[arg-type]
    )
    app.add_exception_handler(SQLValidationError, _sql_handler)  # type: ignore[arg-type]
    app.add_exception_handler(GraphRecursionError, _unhandled_handler)
    app.add_exception_handler(Exception, _unhandled_handler)
