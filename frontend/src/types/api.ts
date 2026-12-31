/**
 * 前端接口契约对应的 TS 类型（docs/前端接口契约.md §7）。
 * 字段与契约一一对应，禁止臆造；单元格等未知结构用 unknown + 类型收窄。
 */

// ===== 训练数据类型（契约 §4）=====
export type TrainingType = 'doc' | 'ddl' | 'sql'

// ===== 查询结果单元格与一条 SQL 的执行结果（契约 §3）=====
// 单元格是任意可序列化值（字符串/数字/null），渲染时按字符串处理、null 显示为空
export type CellValue = string | number | null

export type QueryData = {
  sql: string
  columns: string[]
  rows: CellValue[][]
  truncated: boolean
}

// ===== 对话接口（契约 §3.1 / §3.2）=====
export type ChatRequest = {
  question: string
  session_id?: string | null
}

export type ChatResponse = {
  question: string
  queries: QueryData[]
  answer: string
  session_id: string
}

// ===== 步骤状态（契约 §3.2.2）=====
export type StepStatus = 'running' | 'completed' | 'failed'

// ===== 图表配置（契约 §3.2.4，服务端校验过的 ECharts 配置对象，透传不强求完整类型）=====
export type ChartConfig = {
  type?: string
  data?: Record<string, unknown>
  options?: Record<string, unknown>
}

// ===== SSE 事件统一信封（契约 §3.2，共 7 种）=====
export type SseEvent =
  | { type: 'token'; content: string }
  | {
      type: 'step'
      step_id: string
      tool: string
      label: string
      detail: string
      status: StepStatus
      duration_ms?: number
    }
  | {
      type: 'data'
      sql: string
      columns: string[]
      rows: CellValue[][]
      truncated: boolean
      error?: string
    }
  | { type: 'chart'; config: ChartConfig }
  | { type: 'answer'; content: string }
  | { type: 'done'; session_id: string }
  | { type: 'error'; code: string; message: string; detail?: string }

// ===== 训练数据管理（契约 §4）=====
export type TrainingItem = { id: string; text: string }
export type TrainingList = { type: TrainingType; total: number; items: TrainingItem[] }
export type TrainingAdd = { id: string; added: number; total: number }
export type TrainingDelete = { id: string; deleted: number; total: number }

// ===== 表结构（契约 §5）=====
export type ColumnInfo = {
  name: string
  type: string
  nullable: boolean
  key: string
  default: unknown
  comment: string
}
export type TableInfo = { table: string; comment: string; columns: ColumnInfo[] }
export type SchemaResponse = { total: number; tables: TableInfo[] }

// ===== 统一错误体（契约 §1）=====
export type ApiErrorBody = { code: string; message: string; detail?: string }
