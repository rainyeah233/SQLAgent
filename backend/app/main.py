"""后端入口：创建 FastAPI 应用、挂跨域中间件、注册健康检查与对话路由。"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.errors import register_error_handlers
from app.api.routes.chat import router as chat_router
from app.api.routes.schema import router as schema_router
from app.api.routes.training import router as training_router
from app.config import get_settings

settings = get_settings()

app = FastAPI(title="SQLAgent", version="0.1.0")
register_error_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health() -> dict[str, str]:
    """健康检查：返回静态信息，不查库不调模型。

    Returns:
    含 status/app/version 三个静态字段。"""
    return {"status": "ok", "app": "SQLAgent", "version": "0.1.0"}


app.include_router(chat_router)  # api/chat 生效
app.include_router(training_router)  # api/training 生效
app.include_router(schema_router)
