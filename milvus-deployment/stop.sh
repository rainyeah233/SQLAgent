#!/bin/bash
# 停止 Milvus 服务（保留数据卷，下次启动数据还在）
#
# 用法：
#   cd milvus-deployment
#   ./stop.sh
#
# 连带删掉数据卷（不可恢复，会清空向量库）：
#   docker compose down -v

set -e

cd "$(dirname "$0")"  # 切到本脚本所在目录

echo "停止 Milvus 服务..."
docker compose down

echo ""
echo "已停止。数据卷保留在 volumes/ 目录，下次启动数据还在。"
echo "要连数据一起清掉：docker compose down -v"
