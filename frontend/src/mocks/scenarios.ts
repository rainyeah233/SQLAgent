/**
 * 模拟查询的演示场景脚本（仅开发/演示用，生产构建不会包含）。
 * 每个场景产出的都是契约 §3.2 定义的 7 种 SseEvent，不新增事件类型或字段，
 * 因此对话页的步骤时间线、SQL 卡片、表格、图表、报告与右侧事件流显示屏都按真实路径渲染。
 */
import type { ChartConfig, SseEvent } from '../types/api'

/** 带延迟的一条脚本事件：delayMs = 距离上一条事件多久后发出 */
export type MockScriptStep = { delayMs: number; event: SseEvent }

/** 一个演示场景：提问文本、侧栏名称与说明、事件脚本构造器 */
export type MockScenario = {
  id: string
  /** 点击场景后作为用户提问发送的文本，也用于场景匹配与会话标题 */
  question: string
  /** 侧栏展示的短名称 */
  name: string
  /** 侧栏展示的一句话说明 */
  description: string
  /** 构造本次请求的完整事件脚本（每次生成新的 mock session_id） */
  build: () => MockScriptStep[]
}

/** 生成 32 位十六进制的 mock session_id（形状与契约 done.session_id 一致） */
function mockSessionId(): string {
  const bytes = new Uint8Array(16)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

const wait = (ms: number, event: SseEvent): MockScriptStep => ({ delayMs: ms, event })

// ---------- 工具步骤事件构造（字段与契约 step 事件一致） ----------

const TOOL_LABEL = {
  check_mysql_version: '检查 MySQL 版本',
  get_all_tables_info: '获取所有表结构',
  search_training_data: '检索训练资料',
  execute_sql: '执行 SQL',
} as const

type MockTool = keyof typeof TOOL_LABEL

/** step running：同一 step_id 先到，不带 duration_ms */
function stepStart(id: string, tool: MockTool, detail = ''): SseEvent {
  return { type: 'step', step_id: id, tool, label: TOOL_LABEL[tool], detail, status: 'running' }
}

/** step completed/failed：用 step_id 配对，带 duration_ms */
function stepEnd(
  id: string,
  tool: MockTool,
  status: 'completed' | 'failed',
  durationMs: number,
): SseEvent {
  return {
    type: 'step',
    step_id: id,
    tool,
    label: TOOL_LABEL[tool],
    detail: '',
    status,
    duration_ms: durationMs,
  }
}

/** 把一段回答文本切成若干 token 事件，模拟逐片到达 */
function tokenSteps(text: string, delayMs = 24, chunkSize = 3): MockScriptStep[] {
  const chars = Array.from(text)
  const steps: MockScriptStep[] = []
  for (let i = 0; i < chars.length; i += chunkSize) {
    steps.push({
      delayMs,
      event: { type: 'token', content: chars.slice(i, i + chunkSize).join('') },
    })
  }
  return steps
}

// ---------- 演示用的查询、数据与图表（数值彼此一致） ----------

const SQL_CHANNEL = [
  'SELECT channel, COUNT(DISTINCT order_id) AS order_count',
  'FROM fact_sales_clothing',
  'GROUP BY channel',
  'ORDER BY order_count DESC',
].join('\n')

const SQL_CHANNEL_WRONG = [
  'SELECT channel_name AS channel, COUNT(DISTINCT order_id) AS order_count',
  'FROM fact_sales_clothing',
  'GROUP BY channel_name',
].join('\n')

const CHANNEL_DATA: SseEvent = {
  type: 'data',
  sql: SQL_CHANNEL,
  columns: ['channel', 'order_count'],
  rows: [
    ['线上', 14003],
    ['线下', 5997],
  ],
  truncated: false,
}

const CHANNEL_CHART: ChartConfig = {
  type: 'bar',
  data: {
    labels: ['线上', '线下'],
    datasets: [{ label: '订单量（单）', data: [14003, 5997] }],
  },
  options: { plugins: { title: { display: true, text: '各销售渠道订单量' } } },
}

const NOTE = '> 演示数据：本回答由前端模拟事件生成，并非真实查询结果。'

const FULL_ANSWER = `${NOTE}

## 核心发现

- 线上渠道订单量为 **14,003 单**，占全部订单的 70.0%。
- 线下渠道订单量为 **5,997 单**，占全部订单的 30.0%。
- 线上订单量约为线下的 2.3 倍，是主要订单来源。

## 详细分析

按销售渠道对服装业务订单去重计数：线上 14,003 单、线下 5,997 单，合计 20,000 单。线上渠道贡献约七成订单量。

## 建议

- 优先保障线上渠道的库存与履约能力。
- 线下门店可结合活动与导购提升转化。`

const RETRY_ANSWER = `${NOTE}

## 核心发现

- 第一次 SQL 因字段名 \`channel_name\` 不存在而执行失败。
- Agent 读取错误信息后改为 \`channel\` 字段重试，查询成功。
- 线上渠道 14,003 单（70.0%），线下 5,997 单（30.0%）。

## 详细分析

执行 SQL 时后端返回 \`Unknown column 'channel_name' in 'field list'\`。失败不会终止流程：Agent 根据表结构把字段改为 \`channel\` 并重新执行，第二次查询返回 2 行结果。

## 建议

- 这类「失败 → 修正 → 重试」是多步 Agent 的典型路径，可在右侧事件流中看到完整经过。`

// 流式中途出错场景只输出到「核心发现」为止，后续内容因出错没有产出
const PARTIAL_ANSWER = `${NOTE}

## 核心发现

- 线上渠道订单量为 **14,003 单**，占全部订单的 70.0%。
- 线下渠道订单量为 **5,997 单**，占全部订单的 30.0%。`

/** 全部演示场景：顺序即侧栏展示顺序，第一个为自由输入时的默认场景 */
export const MOCK_SCENARIOS: MockScenario[] = [
  {
    id: 'full',
    name: '完整流程',
    description: '工具调用 → 表格 → 图表 → 报告',
    question: '【演示】完整流程：各渠道的订单量',
    build: () => [
      wait(80, stepStart('mock-1', 'check_mysql_version')),
      wait(700, stepEnd('mock-1', 'check_mysql_version', 'completed', 620)),
      wait(120, stepStart('mock-2', 'get_all_tables_info')),
      wait(900, stepEnd('mock-2', 'get_all_tables_info', 'completed', 860)),
      wait(120, stepStart('mock-3', 'search_training_data', '各渠道 订单量 统计')),
      wait(1100, stepEnd('mock-3', 'search_training_data', 'completed', 1040)),
      wait(120, stepStart('mock-4', 'execute_sql', SQL_CHANNEL)),
      wait(600, stepEnd('mock-4', 'execute_sql', 'completed', 180)),
      wait(60, CHANNEL_DATA),
      wait(200, { type: 'chart', config: CHANNEL_CHART }),
      ...tokenSteps(FULL_ANSWER),
      wait(60, { type: 'answer', content: FULL_ANSWER }),
      wait(60, { type: 'done', session_id: mockSessionId() }),
    ],
  },
  {
    id: 'retry',
    name: '失败后继续',
    description: 'SQL 执行失败，修正后重试成功',
    question: '【演示】失败后继续：修正 SQL 并重试',
    build: () => [
      wait(80, stepStart('mock-1', 'check_mysql_version')),
      wait(650, stepEnd('mock-1', 'check_mysql_version', 'completed', 600)),
      wait(120, stepStart('mock-2', 'search_training_data', '各渠道 订单量 统计')),
      wait(950, stepEnd('mock-2', 'search_training_data', 'completed', 900)),
      wait(120, stepStart('mock-3', 'execute_sql', SQL_CHANNEL_WRONG)),
      wait(500, stepEnd('mock-3', 'execute_sql', 'failed', 160)),
      wait(60, {
        type: 'data',
        sql: SQL_CHANNEL_WRONG,
        columns: [],
        rows: [],
        truncated: false,
        error: "Unknown column 'channel_name' in 'field list'",
      }),
      // 失败不终止：Agent 根据错误信息修正 SQL 后继续执行
      wait(500, stepStart('mock-4', 'execute_sql', SQL_CHANNEL)),
      wait(650, stepEnd('mock-4', 'execute_sql', 'completed', 190)),
      wait(60, CHANNEL_DATA),
      wait(200, { type: 'chart', config: CHANNEL_CHART }),
      ...tokenSteps(RETRY_ANSWER),
      wait(60, { type: 'answer', content: RETRY_ANSWER }),
      wait(60, { type: 'done', session_id: mockSessionId() }),
    ],
  },
  {
    id: 'stream-error',
    name: '流式中途出错',
    description: '已产出部分内容后出错，保留并提示',
    question: '【演示】流式中途出错',
    build: () => [
      wait(80, stepStart('mock-1', 'check_mysql_version')),
      wait(600, stepEnd('mock-1', 'check_mysql_version', 'completed', 560)),
      wait(120, stepStart('mock-2', 'get_all_tables_info')),
      wait(850, stepEnd('mock-2', 'get_all_tables_info', 'completed', 800)),
      wait(120, stepStart('mock-3', 'search_training_data', '各渠道 订单量 统计')),
      wait(950, stepEnd('mock-3', 'search_training_data', 'completed', 900)),
      wait(120, stepStart('mock-4', 'execute_sql', SQL_CHANNEL)),
      wait(600, stepEnd('mock-4', 'execute_sql', 'completed', 170)),
      wait(60, CHANNEL_DATA),
      wait(200, { type: 'chart', config: CHANNEL_CHART }),
      ...tokenSteps(PARTIAL_ANSWER),
      // 回答生成到一半，Agent 进入下一步补充检索后出错：流以 error 结束，不发 done
      wait(200, stepStart('mock-5', 'search_training_data', '补充检索：渠道占比明细')),
      wait(700, {
        type: 'error',
        code: 'internal_error',
        message: '模型服务调用失败，请稍后重试',
        detail: '上游 LLM 返回 500（mock 演示）',
      }),
    ],
  },
  {
    id: 'llm-timeout',
    name: 'LLM 响应超时',
    description: '模型响应超时（llm_timeout）',
    question: '【演示】LLM 响应超时',
    build: () => [
      wait(80, stepStart('mock-1', 'check_mysql_version')),
      wait(600, stepEnd('mock-1', 'check_mysql_version', 'completed', 560)),
      wait(120, stepStart('mock-2', 'get_all_tables_info')),
      wait(850, stepEnd('mock-2', 'get_all_tables_info', 'completed', 800)),
      wait(120, stepStart('mock-3', 'search_training_data', '各渠道 订单量 统计')),
      wait(1200, {
        type: 'error',
        code: 'llm_timeout',
        message: '模型响应超时，请稍后重试',
        detail: '上游 LLM 在 60s 内未返回（mock 演示）',
      }),
    ],
  },
  {
    id: 'step-limit',
    name: 'Agent 步数超限',
    description: '分析步数达到上限（agent_step_limit）',
    question: '【演示】Agent 步数超限',
    build: () => [
      wait(80, stepStart('mock-1', 'check_mysql_version')),
      wait(550, stepEnd('mock-1', 'check_mysql_version', 'completed', 500)),
      wait(100, stepStart('mock-2', 'get_all_tables_info')),
      wait(800, stepEnd('mock-2', 'get_all_tables_info', 'completed', 760)),
      wait(100, stepStart('mock-3', 'search_training_data', '各渠道 订单量 统计')),
      wait(850, stepEnd('mock-3', 'search_training_data', 'completed', 800)),
      wait(100, stepStart('mock-4', 'execute_sql', SQL_CHANNEL)),
      wait(550, stepEnd('mock-4', 'execute_sql', 'completed', 160)),
      wait(60, CHANNEL_DATA),
      wait(100, stepStart('mock-5', 'search_training_data', '补充检索：月度趋势')),
      wait(800, {
        type: 'error',
        code: 'agent_step_limit',
        message: '分析步数已达上限，未能生成最终回答',
        detail: 'Agent 已执行 12 步（mock 演示）',
      }),
    ],
  },
]
