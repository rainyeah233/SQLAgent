"""训练数据路由：列表、上传、删除三类训练数据。"""

from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, StringConstraints

from app.services import training as training_service

router = APIRouter(prefix="/api", tags=["training"])

TrainingType = Literal["doc", "ddl", "sql"]


class TrainingAddRequest(BaseModel):
    """上传一条训练数据的请求体"""

    type: TrainingType
    text: Annotated[str, StringConstraints(min_length=1, max_length=5000, strip_whitespace=True)]


class TrainingItem(BaseModel):
    """一条训练数据（列表里的元素）；字段与向量库 get_all 返回对齐。"""

    id: str
    text: str


class TrainingListResponse(BaseModel):
    """某类训练数据的列表响应。"""

    type: TrainingType
    total: int
    items: list[TrainingItem]


class TrainingAddResponse(BaseModel):
    """上传训练数据的成功响应。"""

    id: str
    added: int
    total: int


class TrainingDeleteResponse(BaseModel):
    """删除一条训练数据的响应：deleted=1 表示删掉了，0 表示本来没有。"""

    id: str
    deleted: int
    total: int


@router.get("/training", response_model=TrainingListResponse)
async def list_training_endpoint(type: TrainingType) -> TrainingListResponse:
    """列出某类训练数据的全部条目。"""
    result = await training_service.list_training(type)
    return TrainingListResponse(**result)


@router.post("/training", response_model=TrainingAddResponse)
async def add_training_endpoint(payload: TrainingAddRequest) -> TrainingAddResponse:
    """上传一条训练数据；内容重复时幂等返回 added=0。"""
    result = await training_service.add_training(payload.type, payload.text)
    return TrainingAddResponse(**result)


@router.delete("/training/{data_type}/{item_id}", response_model=TrainingDeleteResponse)
async def delete_training_endpoint(data_type: TrainingType, item_id: str) -> TrainingDeleteResponse:
    """按 id 删除一条训练数据；不存在时返回 404。"""
    result = await training_service.delete_training(data_type, item_id)
    if result["deleted"] == 0:
        raise HTTPException(status_code=404, detail="训练数据不存在")
    return TrainingDeleteResponse(**result)
