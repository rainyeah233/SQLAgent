# SQLAgent

基于 **FastAPI + LangGraph** 的 NL2SQL 智能问数系统：用自然语言提问，自动读取数据库表结构、检索业务知识、生成并校验 SQL、执行查询，返回数据表格、图表配置与分析结论。向量库支持 ChromaDB（本地文件，零部署）与 Milvus（独立服务）双后端，通过 `.env` 的 `VECTOR_BACKEND` 切换。

## 界面预览

> 下面截图均为真实运行结果：连真实 MySQL 业务库 + 真实大模型，问「各品牌的销量排名是多少？」，Agent 走完 4 个工具、生成 2 条 SQL、返回真实数据与图表。
>
> 缩略图已按原比例缩小，**点击任意一张可打开原图大图**。

### 对话页

| ① 工具调用步骤、SQL 与查询结果 | ② 结果表格与 ECharts 图表 |
|---|---|
| <a href="screenshots/01-对话页-步骤与结果.png"><img src="screenshots/01-对话页-步骤与结果.png" width="460" alt="对话页：工具调用步骤与查询结果"></a> | <a href="screenshots/02-对话页-结果表格与图表.png"><img src="screenshots/02-对话页-结果表格与图表.png" width="460" alt="对话页：结果表格与 ECharts 图表"></a> |

| ③ AI 分析结论 | ④ 右侧 SSE 事件流调试面板 |
|---|---|
| <a href="screenshots/03-对话页-分析结论.png"><img src="screenshots/03-对话页-分析结论.png" width="460" alt="对话页：AI 分析结论"></a> | <a href="screenshots/04-对话页-SSE事件流.png"><img src="screenshots/04-对话页-SSE事件流.png" width="460" alt="对话页：SSE 事件流调试面板"></a> |

### 训练数据页与表结构页

| ⑤ 训练数据页：管理 DDL / 文档 / SQL 示例 | ⑥ 表结构页：浏览库表与字段注释 |
|---|---|
| <a href="screenshots/05-训练数据页.png"><img src="screenshots/05-训练数据页.png" width="460" alt="训练数据页"></a> | <a href="screenshots/06-表结构页.png"><img src="screenshots/06-表结构页.png" width="460" alt="表结构页"></a> |

## 特性

- **自然语言查数**：自动生成 SQL，支持 MySQL 8 窗口函数、CTE 等语法
- **RAG 增强**：DDL、业务文档、历史 SQL 示例三类训练数据存入向量库，提问时按语义召回
- **只读安全**：SQL 语法校验、仅允许查询语句、自动限制返回行数、执行超时控制
- **流式输出**：SSE 推送执行步骤、SQL、查询数据、图表配置与分析结论
- **多轮对话**：基于 LangGraph Checkpointer 的会话记忆，前端会话侧栏可切换与续聊
- **训练数据管理**：通过 REST API 维护 DDL / 文档 / SQL 示例，前端提供可视化增删改查
- **可视化前端**：React 单页应用，实时步骤条、SQL 卡片、数据表格、ECharts 图表、Markdown 结论
- **流式调试面板**：右侧可展开原始 SSE 事件流水，便于排查断流与事件顺序

## 技术栈

| 层 | 选型 |
|---|---|
| Web 框架 | FastAPI + Uvicorn |
| 配置管理 | pydantic-settings |
| Agent 编排 | LangChain 1.x + LangGraph 1.x |
| 数据库 | MySQL 8（SQLAlchemy 2.0 async + aiomysql，只读） |
| 向量库 | ChromaDB 1.5（本地文件，默认）/ Milvus 2.6（独立服务），`.env` 的 `VECTOR_BACKEND` 切换 |
| Embedding | OpenAI 兼容接口（硅基流动） |
| 流式协议 | SSE（sse-starlette） |
| 前端框架 | React 19 + TypeScript 5.9 + Vite 8 + React Router 7 |
| 前端 UI | Ant Design 6 + ECharts 6 + react-markdown（remark-gfm） |

## 目录结构

```
SQLAgent/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI 入口、CORS、健康检查
│   │   ├── config.py          # 配置管理（读取 .env）
│   │   ├── api/routes/        # REST / SSE 路由
│   │   ├── db/                # MySQL 异步连接、表结构读取、只读 SQL 执行
│   │   ├── vector/            # Embedding 客户端、向量存储（Chroma / Milvus 双实现）
│   │   ├── agent/             # Prompt、工具、LangGraph 状态图
│   │   └── services/          # 业务服务层
│   ├── scripts/               # 数据准备脚本：bootstrap.py 一键复现，其余为各步骤单独跑
│   ├── data/
│   │   ├── training/          # 训练数据基线：docs.json（13 段）+ ddl.json（8 条）+ sql.json（15 条）
│   │   └── chroma/            # Chroma 本地持久化目录（后端为 chroma 时自动生成，不进 git）
│   ├── tests/                 # 测试
│   ├── .env.example
│   └── requirements.txt
└── frontend/                  # 前端工程（Vite + React + TS）
    ├── src/
    │   ├── api/               # 后端接口封装（REST + SSE 客户端）
    │   ├── components/        # 步骤条、SQL 卡片、数据表格、图表、消息列表等
    │   ├── hooks/             # useChat：SSE 消费与会话状态管理
    │   ├── mocks/             # 前端模拟查询（不连后端也能跑通全流程）
    │   ├── pages/             # 对话页 / 训练数据页 / 表结构页
    │   ├── types/             # 流式事件类型定义
    │   └── utils/             # Markdown 渲染、流式日志
    ├── package.json
    ├── vite.config.ts         # 5173 端口 + /api、/health 代理到后端
    └── tsconfig.json
├── milvus-deployment/         # Milvus 本地部署（Docker Compose），只有用 milvus 后端才需要
├── screenshots/               # README 界面预览截图（真实运行结果）
├── 项目架构图.html            # 系统架构图（自包含，双击打开）
├── 项目结构图解.html          # 手绘风格代码图解（自包含，双击打开）
└── README.md
```

## 快速开始

### 1. 环境准备

- Python 3.11+
- Node.js 20.19+ 或 22.12+（Vite 8 的最低要求），仅前端需要
- MySQL 8（提供业务数据，建议只读账号）
- 向量库二选一：
  - **ChromaDB**：不需要额外装服务，pip 装完即用，数据落 `backend/data/chroma/`
  - **Milvus 2.4+**：需要自己起一个服务（默认 `http://localhost:19530`）
- 一个 OpenAI 兼容的 LLM 接口与 Embedding 接口

### 2. 安装后端依赖

```bash
cd backend
pip install -r requirements.txt
```

### 3. 配置环境变量

```bash
cp .env.example .env
# 编辑 .env，填写 LLM / Embedding / 向量库 / MySQL 连接信息
```

`.env` 里决定用哪个向量库，两种后端接口完全一致，换后端不用改业务代码：

| 变量 | 取值 | 说明 |
|---|---|---|
| `VECTOR_BACKEND` | `chroma`（示例默认）/ `milvus` | 选 ChromaDB 还是 Milvus |
| `CHROMA_PERSIST_DIR` | `data/chroma` | Chroma 数据落盘目录，相对 `backend/` |
| `MILVUS_URI` | `http://localhost:19530` | 选 milvus 时才生效 |

### 4. 准备数据

一条命令跑完：

```bash
cd backend
python scripts/bootstrap.py --yes
```

它依次做四件事，任何一步失败就停下报错：

1. **MySQL 业务库**：建库（不存在就建）+ 建 8 张表 + 灌固定种子生成的模拟数据
2. **训练数据基线**：从 `scripts/training_corpus.py` 导出 `data/training/{docs,ddl,sql}.json`
3. **向量库结构**：Milvus 后端先建库建集合；Chroma 后端集合自动创建，不用管
4. **训练数据入库 + 验收**：把三个 JSON 灌进向量库，再跑一遍验收脚本

各步骤对应的脚本，可以单独跑：

| 脚本 | 作用 | 什么时候跑 |
|---|---|---|
| `scripts/bootstrap.py` | 把下面这些串起来 | 新环境一键复现 |
| `scripts/init_demo_data.py` | 建 MySQL 库表 + 灌 8 张演示表 | bootstrap 第 1 步；换机器重装时 |
| `scripts/export_training_data.py` | 语料模块 → `data/training/*.json` | 改了 `training_corpus.py` 之后 |
| `scripts/init_db.py` | 建 Milvus 库与三个集合 | 用 Milvus 后端时（Chroma 不需要） |
| `scripts/seed_training.py` | `data/training/*.json` → 向量库（幂等） | bootstrap 第 4 步 |
| `scripts/verify_vector.py` | 向量库验收：条数 / 检索 / 幂等 / 增删闭环 | bootstrap 最后一步 |

MySQL 那步会 DROP 掉 8 张同名表重建，库里若有别的同名表数据会丢；不加 `--yes` 会先问一句。

MySQL 灌完的 8 张表：

| 表 | 行数 |
|---|---|
| `dim_product` | 800 |
| `dim_location` | 7 |
| `dim_calendar` | 366 |
| `fact_sales_electronics` | 55,231 |
| `dim_clothing_product` | 2,000 |
| `dim_clothing_customer` | 5,000 |
| `dim_clothing_calendar` | 366 |
| `fact_sales_clothing` | 20,000 |

用 Milvus 后端的话，先把服务起起来（Chroma 不需要）：

```bash
cd milvus-deployment
./start.sh        # Docker 起 Milvus，等 http://localhost:9091/healthz 返回 ok
```

### 5. 启动后端

```bash
uvicorn app.main:app --reload --port 8001
```

健康检查：

```bash
curl http://127.0.0.1:8001/health
```

接口文档：`http://127.0.0.1:8001/docs`

### 6. 安装前端依赖

```bash
cd frontend
npm install
```

### 7. 启动前端

```bash
npm run dev
```

浏览器打开 `http://127.0.0.1:5173`。开发服务器会把 `/api` 与 `/health` 代理到后端 `http://127.0.0.1:8001`，**前后端同时启动即可直接联调**，不需要额外改后端 CORS 配置。

其它命令：

```bash
npm run build     # 类型检查 + 生产构建，产物在 dist/
npm run preview   # 本地预览生产构建
npm run lint      # ESLint 检查
```

### 8. 前端环境变量（可选）

放在 `frontend/.env.local`，两个变量都有默认值，不配也能跑：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `VITE_API_BASE_URL` | `http://127.0.0.1:8001` | 开发代理指向的后端地址 |
| `VITE_USE_MOCK` | 未设置 | 设为 `true` 时生产构建也保留模拟查询代码 |

## 从零复现

克隆仓库后按这份清单走一遍，就能得到一个和当前环境完全一致的可运行实例。所有随机性都固定住了 —— 同样的随机种子、同一份训练数据、同一套表结构，两台机器跑出来的数据逐行一致。

### 一次性准备（4 步）

| # | 步骤 | 命令 |
|---|---|---|
| 1 | 装后端依赖 | `cd backend && pip install -r requirements.txt` |
| 2 | 配环境变量 | `cp backend/.env.example backend/.env`，填 LLM / Embedding / MySQL / 向量库 |
| 3 | 准备数据 | `cd backend && python scripts/bootstrap.py --yes` |
| 4 | 装前端依赖 | `cd frontend && npm install` |

用 Milvus 后端的话，第 3 步之前先把服务起起来（Chroma 后端不用）：

```bash
cd milvus-deployment && ./start.sh
```

### 每天启动

```bash
# 终端 1：后端
cd backend && uvicorn app.main:app --reload --port 8001

# 终端 2：前端
cd frontend && npm run dev
```

浏览器打开 `http://127.0.0.1:5173`。

### 怎么确认复现成功

| 检查项 | 命令 | 期望 |
|---|---|---|
| 后端存活 | `curl http://127.0.0.1:8001/health` | 200 |
| 向量库数据 | `cd backend && python scripts/verify_vector.py` | `13/13 通过` |
| MySQL 业务库 | `cd backend && python scripts/init_demo_data.py --yes` | 打印 8 张表行数，与上面那张表一致 |
| 前端页面 | 浏览器打开 `http://127.0.0.1:5173` | 对话页能提问、能出图表 |

### 数据从哪来

| 数据 | 存在哪 | 谁生成 | 怎么进到目标里 |
|---|---|---|---|
| MySQL 8 张演示表 | MySQL 库 `sqlagent` | `scripts/init_demo_data.py`，随机种子固定 20241221 | 脚本直接建表灌数 |
| 训练语料（源码） | `backend/scripts/training_corpus.py` | 人工维护：13 段业务文档 + 8 条建表语句 + 15 条「问题 + SQL」 | `scripts/export_training_data.py` 导出成 JSON |
| 训练数据基线 | `backend/data/training/*.json` | 从语料模块导出，**已进 git** | 仓库里就有，不用生成 |
| 向量库数据 | Chroma 目录 `backend/data/chroma/` 或 Milvus 三个集合 | `scripts/seed_training.py` | 从 JSON 灌进去，按内容哈希去重，重复跑不产生重复数据 |

一句话：**业务库的数据由脚本生成，向量库的数据由 JSON 灌进去，而 JSON 是进 git 的** —— 所以换机器只要重跑一遍 `bootstrap.py`，就回到同一个状态。

## 前端页面

| 路由 | 页面 | 说明 |
|---|---|---|
| `/` | 对话页 | 提问、看流式步骤条与 SQL、数据表格、图表、结论；左侧会话侧栏可切换历史会话 |
| `/training` | 训练数据页 | 维护 DDL / 业务文档 / SQL 示例三类向量数据 |
| `/schema` | 表结构页 | 查数据库实时表结构 |

**模拟查询模式**：开发环境自带假数据源，不连后端也能跑通「提问 → 步骤条 → SQL → 表格 → 图表 → 结论」全流程，方便前端单独调试；左侧会话侧栏里有「模拟查询」开关和演示场景列表，开关状态存在浏览器本地存储里。生产构建默认不含这套代码，设 `VITE_USE_MOCK=true` 才会保留。

## 项目状态

- 后端：Agent 主链路、流式对话、多轮会话、训练数据与表结构接口、统一异常处理已完成
- 前端：对话页、训练数据页、表结构页已实现，SSE 流式渲染、图表、Markdown、会话侧栏、流式调试面板可用
- 数据：MySQL 演示数据与向量库训练数据各有一次性脚本，环境可从零重建
- 待办：后端 lifespan 补 `close_engine()` 释放连接、会话存档换持久化 Checkpointer、容器化与部署脚本

## 项目图解

根目录放了两份自包含 HTML，**双击即可在浏览器打开**，不需要起服务、不联网：

| 文件 | 内容 |
|---|---|
| [`项目架构图.html`](项目架构图.html) | 系统架构图：客户端 → 接口层 → 智能体层 → 数据层，四层十个节点，带上下游高亮交互 |
| [`项目结构图解.html`](项目结构图解.html) | 手绘风格代码图解：7 屏讲清「它把大白话翻成数据库听得懂的话 → 四层各干各的 → 自己决定下一步做什么 → 只读准绳 → 一边算一边往外递」，中英双语可切换 |
