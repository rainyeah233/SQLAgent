/**
 * 对话页 UI 层模型（非契约，仅用于前端状态组织）。
 * 契约类型（QueryData/StepStatus/ChartConfig 等）见 ./api。
 */
import type { CellValue, ChartConfig, StepStatus } from './api'

// 助手消息生成终态：流式进行中 / 正常结束 / 失败 / 用户停止
export type MessageStatus = 'streaming' | 'done' | 'error' | 'stopped'

// 一条查询结果的 UI 模型（由 SSE `data` 事件演化，含可选的失败信息）
export type QueryResult = {
  sql: string
  columns: string[]
  rows: CellValue[][]
  truncated: boolean
  error?: string
}

// 一个工具步骤在时间线上的实时状态（由 `step` 事件 running→completed/failed 演化）
export type StepInfo = {
  step_id: string
  tool: string
  label: string
  detail: string
  status: StepStatus
  duration_ms?: number
}

// 用户消息
export type UserMessage = {
  role: 'user'
  id: string
  text: string
}

// 助手消息：步骤时间线 + 查询结果 + 图表 + 回答文本
export type AssistantMessage = {
  role: 'assistant'
  id: string
  text: string // 流式累加的 token（终态被 answer 事件整体替换）
  steps: StepInfo[]
  queries: QueryResult[] // data 事件（执行顺序）
  chart: ChartConfig | null // chart 事件（可空，无则不画图）
  status: MessageStatus
  error?: string // error 事件 message / 网络异常提示
}

export type ChatMessage = UserMessage | AssistantMessage

// 会话（localStorage 持久化）：id 本地键、sessionId 后端续聊用、title 首问截断、updatedAt 排序
export type Session = {
  id: string
  sessionId: string | null
  title: string
  updatedAt: number
}
