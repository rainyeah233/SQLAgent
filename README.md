# SQLAgent

基于 **FastAPI + LangGraph + Milvus** 的 NL2SQL 智能问数系统：用自然语言提问，自动读取数据库表结构、检索业务知识、生成并校验 SQL、执行查询，返回数据表格、图表配置与分析结论。

## 特性

- **自然语言查数**：自动生成 SQL，支持 MySQL 8 窗口函数、CTE 等语法
- **RAG 增强**：DDL、业务文档、历史 SQL 示例三类训练数据存入 Milvus，提问时按语义召回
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
| 向量库 | Milvus（pymilvus 2.6） |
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
│   │   ├── vector/            # Embedding 客户端、Milvus 向量存储
│   │   ├── agent/             # Prompt、工具、LangGraph 状态图
│   │   └── services/          # 业务服务层
│   ├── scripts/               # 初始化脚本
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
```

## 快速开始

### 1. 环境准备

- Python 3.11+
- Node.js 20.19+ 或 22.12+（Vite 8 的最低要求），仅前端需要
- MySQL 8（提供业务数据，建议只读账号）
- Milvus 2.4+（默认 `http://localhost:19530`）
- 一个 OpenAI 兼容的 LLM 接口与 Embedding 接口

### 2. 安装后端依赖

```bash
cd backend
pip install -r requirements.txt
```

### 3. 配置环境变量

```bash
cp .env.example .env
# 编辑 .env，填写 LLM / Embedding / Milvus / MySQL 连接信息
```

### 4. 启动后端

```bash
uvicorn app.main:app --reload --port 8001
```

健康检查：

```bash
curl http://127.0.0.1:8001/health
```

接口文档：`http://127.0.0.1:8001/docs`

### 5. 安装前端依赖

```bash
cd frontend
npm install
```

### 6. 启动前端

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

### 7. 前端环境变量（可选）

放在 `frontend/.env.local`，两个变量都有默认值，不配也能跑：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `VITE_API_BASE_URL` | `http://127.0.0.1:8001` | 开发代理指向的后端地址 |
| `VITE_USE_MOCK` | 未设置 | 设为 `true` 时生产构建也保留模拟查询代码 |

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
- 待办：后端 lifespan 补 `close_engine()` 释放连接、会话存档换持久化 Checkpointer、容器化与部署脚本
