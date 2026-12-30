"""表结构路由：GET /api/schema/tables（及可选单表详情）。"""

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel

from app.db.schema import get_schema

router = APIRouter(prefix="/api", tags=["schema"])


class ColumnInfo(BaseModel):
    """一个字段的对外形状（对应 SHOW FULL COLUMNS 的一行）：key 为 PRI / MUL / 空串；default 可为 None 或任意可序列化值。"""

    name: str
    type: str
    nullable: bool
    key: str
    default: Any
    comment: str


class TableInfo(BaseModel):
    """一张表的对外形状：表名 + 注释 + 字段列表；columns 顺序与数据库字段顺序一致，table 为表名。"""

    table: str
    comment: str
    columns: list[ColumnInfo]


class SchemaResponse(BaseModel):
    """整个库的表结构响应：表总数 + 表清单；total 等于 tables 的长度（端点用 len(tables) 算，不单独查库）。"""

    total: int
    tables: list[TableInfo]


@router.get("/schema/tables", response_model=SchemaResponse)
async def list_tables_endpoint() -> SchemaResponse:
    """返回当前数据库所有表及其字段（实时读取，不缓存）。"""

    tables = await get_schema()
    # return SchemaResponse(total=len(tables), tables=tables) # type: ignore[arg-type]
    return SchemaResponse(
        total=len(tables),
        tables=[TableInfo.model_validate(t) for t in tables],  # 不验证类型
    )
