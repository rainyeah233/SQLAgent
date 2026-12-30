"""训练数据服务：三类训练数据的查询、上传入库与删除。"""

from typing import Any

from app.config import get_settings
from app.vector.base import make_id
from app.vector.embeddings import EmbeddingClient
from app.vector.factory import get_vector_store

_COLLECTION_FIELDS = {
    "doc": "vector_doc_collection",
    "sql": "vector_sql_collection",
    "ddl": "vector_ddl_collection",
}


def _collection_for(data_type: str) -> str:
    """按数据类型取配置里的集合名；未知类型直接抛 ValueError。

    Returns:
    配置里的真实集合名。"""
    field = _COLLECTION_FIELDS.get(data_type)
    if field is None:
        raise ValueError(f"未知的数据类型：{data_type!r}")
    return getattr(get_settings(), field)


async def list_training(data_type: str) -> dict[str, Any]:
    """列出某类训练数据的全部条目（id + 正文）与总数。

    Returns:
    形状 {"type": str, "total": int, "items": list[dict]}。"""
    collection = _collection_for(data_type)
    embedding = EmbeddingClient()
    store = None
    try:
        store = get_vector_store(embedding)
        items = await store.get_all(collection)
    finally:
        if store is not None:
            await store.close()
        await embedding.close()
    return {"type": data_type, "total": len(items), "items": items}


async def add_training(data_type: str, text: str) -> dict[str, Any]:
    """上传一条训练数据：向量化写入当前后端，内容重复时不新增（added=0）。

    Returns:
    形状 {"id": str, "added": int, "total": int}；重复时 added=0。"""
    collection = _collection_for(data_type)
    embedding = EmbeddingClient()
    store = None
    try:
        store = get_vector_store(embedding)
        added = await store.add(collection, [text], [{"source": "upload"}])
        total = await store.count(collection)
    finally:
        if store is not None:
            await store.close()
        await embedding.close()
    return {"id": make_id(text), "added": added, "total": total}


async def delete_training(data_type: str, item_id: str) -> dict[str, Any]:
    """按 id 删除一条训练数据，用删前删后 count 差得到实际删除条数（0 或 1）。

    Returns:
    形状 {"id": str, "deleted": int, "total": int}；deleted=0 表示本来没有。"""
    collection = _collection_for(data_type)
    embedding = EmbeddingClient()
    store = None
    try:
        store = get_vector_store(embedding)
        before = await store.count(collection)
        await store.delete(collection, item_id)
        after = await store.count(collection)
    finally:
        if store is not None:
            await store.close()
        await embedding.close()
    return {"id": item_id, "deleted": before - after, "total": after}
