"""一键复现：把项目需要的数据一次准备齐。

克隆仓库 + 配好 .env 之后，跑这一个脚本就能把项目跑起来，不用手动挨个准备：

    1. MySQL 业务库   建库 + 建 8 张表 + 灌固定随机种子生成的模拟数据
    2. 训练数据基线   从 training_corpus.py 导出 docs/ddl/sql 三个 JSON
    3. 向量库结构     Milvus 后端建库建集合；Chroma 后端集合自动创建，不用管
    4. 训练数据入库   把三个 JSON 灌进向量库，再跑一次验收

每一步都是幂等的，重复跑安全：MySQL 那步会重建同名表（会清空这 8 张表里的数据），
向量库那步按内容哈希去重，重复灌不会产生重复数据。

用法（在 backend 目录下执行）：
    python scripts/bootstrap.py                # 中途问一次确认
    python scripts/bootstrap.py --yes          # 全自动，不问
    python scripts/bootstrap.py --skip-mysql   # 只准备向量库（MySQL 已经是现成的）
    python scripts/bootstrap.py --skip-vector  # 只准备 MySQL 演示数据
"""

import argparse  # 解析命令行参数
import asyncio  # 向量库部分是异步的
import sys  # 改模块搜索路径
from pathlib import Path  # 处理路径

BACKEND_DIR = Path(__file__).resolve().parent.parent  # backend 根目录
sys.path.insert(0, str(BACKEND_DIR))  # app 包要能 import 到
sys.path.insert(0, str(BACKEND_DIR / "scripts"))  # 同目录的其它脚本也要能 import 到

import export_training_data  # 语料 → JSON
import init_db  # 建 Milvus 库与集合
import init_demo_data  # 建 MySQL 库表 + 灌演示数据
import seed_training  # JSON → 向量库
import verify_vector  # 向量库验收

from app.config import get_settings  # 读 .env 配置


def banner(step: str, title: str) -> None:
    """打印步骤分隔条，让人一眼看出走到哪一步了。"""
    print(f"\n{'=' * 60}\n[{step}] {title}\n{'=' * 60}")


def step_mysql(assume_yes: bool) -> None:
    """第 1 步：MySQL 业务库（建库 + 8 张表 + 模拟数据）。"""
    banner("1/4", "MySQL 业务库")
    init_demo_data.main(assume_yes=assume_yes)


def step_export_training() -> None:
    """第 2 步：把语料模块导出成 data/training/*.json。

    这三个 JSON 已经进 git 了，正常不用跑；这一步是校验语料和基线一致，
    语料改了之后重跑一次就能刷新基线。
    """
    banner("2/4", "训练数据基线（语料 → JSON）")
    export_training_data.export()


def step_vector_schema() -> None:
    """第 3 步：准备向量库结构。

    Milvus 要先建库建集合；Chroma 是本地文件库，集合在写入时自动创建，不用管。
    """
    settings = get_settings()
    banner("3/4", f"向量库结构（后端：{settings.vector_backend}）")
    if settings.vector_backend.strip().lower() == "milvus":
        init_db.main()
    else:
        print("Chroma 后端不需要预建集合，跳过。")


def step_seed_and_verify() -> None:
    """第 4 步：灌训练数据，再跑验收脚本确认向量库可用。"""
    banner("4/4", "训练数据入库 + 验收")
    asyncio.run(seed_training.main())  # 灌数据
    print()
    asyncio.run(verify_vector.main())  # 验收，失败会抛 SystemExit


def main() -> None:
    """按顺序跑完所有步骤。"""
    parser = argparse.ArgumentParser(description="一键准备项目数据（MySQL + 向量库）")
    parser.add_argument("--yes", action="store_true", help="跳过 MySQL 那步的交互确认")
    parser.add_argument("--skip-mysql", action="store_true", help="跳过 MySQL 演示数据准备")
    parser.add_argument("--skip-vector", action="store_true", help="跳过向量库相关步骤")
    args = parser.parse_args()

    env_path = BACKEND_DIR / ".env"
    if not env_path.exists():
        print(f"❌ 没找到 {env_path}")
        print("   先复制一份模板再填连接信息：cp .env.example .env")
        sys.exit(1)

    settings = get_settings()
    print("配置来源:", env_path)
    print("向量后端:", settings.vector_backend)
    print("MySQL:", f"{settings.mysql_host}:{settings.mysql_port}/{settings.mysql_database}")

    if not args.skip_mysql:
        step_mysql(assume_yes=args.yes)
    else:
        print("\n[1/4] MySQL 业务库 —— 已跳过")

    if not args.skip_vector:
        step_export_training()
        step_vector_schema()
        step_seed_and_verify()
    else:
        print("\n[2/4]~[4/4] 向量库相关步骤 —— 已跳过")

    print("\n" + "=" * 60)
    print("✅ 数据准备完成")
    print("=" * 60)
    print("后端启动：cd backend && uvicorn app.main:app --reload --port 8001")
    print("前端启动：cd frontend && npm install && npm run dev")


if __name__ == "__main__":
    main()
