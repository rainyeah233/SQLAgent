# Milvus 本地部署

用 Docker Compose 起一套本地 Milvus Standalone，**只有 `.env` 里 `VECTOR_BACKEND=milvus` 时才需要**。

用 ChromaDB 后端（`.env` 里 `VECTOR_BACKEND=chroma`）的话，这个目录完全用不上 —— Chroma 是纯本地文件库，pip 装完即用，不需要起任何服务。

## 前置条件

- Docker 与 Docker Compose（`docker compose version` 能跑通）
- 首次启动会拉 etcd / MinIO / Milvus / Attu 四个镜像，约 2~3 GB

## 使用

```bash
cd milvus-deployment
./start.sh          # 启动（Windows 用 Git Bash 或 WSL）
```

等健康检查通过再往下走：

```bash
curl http://localhost:9091/healthz     # 返回 ok 才算就绪
```

停止：

```bash
./stop.sh           # 停止，数据卷保留
docker compose down -v   # 连数据卷一起删（会清空向量库）
```

## 端口

| 服务 | 端口 | 用途 |
|---|---|---|
| Milvus gRPC | 19530 | 项目实际连的端口，对应 `.env` 的 `MILVUS_URI` |
| Milvus HTTP | 9091 | 健康检查、Metrics |
| Attu | 8000 | 可视化管理界面，浏览器打开就能看集合里的数据 |
| MinIO | 9000 / 9001 | Milvus 的对象存储，控制台账号 `minioadmin` / `minioadmin` |

## 起服务之后还要做

回到 `backend` 目录：

```bash
python scripts/init_db.py          # 建库（sqlagent）+ 建三个集合
python scripts/seed_training.py    # 灌 13 文档 / 8 DDL / 15 SQL
```

或者直接跑一键脚本，它会自动判断后端类型，Milvus 就走建库 + 灌数据两步：

```bash
python scripts/bootstrap.py --skip-mysql
```

## 数据放在哪

`volumes/` 目录（etcd / minio / milvus 三份），已写进 `.gitignore`，不进 git。删掉这个目录就等于清空整个 Milvus 实例，重新跑 `init_db.py` + `seed_training.py` 即可重建 —— 向量数据本身就是从 `backend/data/training/*.json` 灌出来的，随时可以重建。
