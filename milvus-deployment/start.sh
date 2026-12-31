#!/bin/bash
# 启动 Milvus 服务（Windows 用 Git Bash / WSL 执行，Linux/macOS 直接跑）
#
# 用法：
#   cd milvus-deployment
#   ./start.sh
#
# 起来之后：
#   gRPC 端口      19530（项目 .env 里 MILVUS_URI=http://localhost:19530）
#   HTTP 端口      9091
#   Attu 管理界面  http://localhost:8000
#   MinIO 控制台   http://localhost:9001（minioadmin / minioadmin）
#
# 启动后回到 backend 目录跑：
#   python scripts/init_db.py          # 建库建集合
#   python scripts/seed_training.py    # 灌训练数据

set -e

cd "$(dirname "$0")"  # 切到本脚本所在目录，保证 docker-compose 找到文件

echo "启动 Milvus 服务..."
docker compose up -d

echo ""
echo "等待服务就绪（首次拉镜像可能要几分钟）..."
sleep 15

echo ""
echo "容器状态："
docker compose ps

echo ""
echo "服务地址："
echo "  gRPC 端口     : 19530"
echo "  HTTP 端口     : 9091"
echo "  Attu 管理界面 : http://localhost:8000"
echo "  MinIO 控制台  : http://localhost:9001  (minioadmin/minioadmin)"
echo ""
echo "健康检查（等返回 ok 再继续）："
echo "  curl http://localhost:9091/healthz"
