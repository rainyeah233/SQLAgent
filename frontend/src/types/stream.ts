/**
 * 事件流显示屏的数据模型（纯前端观测状态，不是接口契约）。
 * 数据来源：useChat 消费 SSE 流时收到的每一个 SseEvent。
 */
import type { SseEvent } from './api'

/** 事件类型：与契约 §3.2 的 7 种 SSE 事件一一对应 */
export type StreamEventType = SseEvent['type']

/** 显示屏上事件类型的固定展示顺序（用于统计芯片） */
export const STREAM_EVENT_TYPES: readonly StreamEventType[] = [
  'token',
  'step',
  'data',
  'chart',
  'answer',
  'done',
  'error',
]

/** 一次流式请求的运行状态：待机 / 建立连接 / 接收中 / 正常结束 / 用户停止 / 出错 */
export type StreamRunStatus = 'idle' | 'connecting' | 'streaming' | 'done' | 'stopped' | 'error'

/** 显示屏里的一行：到达时间（mm:ss.SSS）+ 事件类型 + 紧凑摘要 */
export type StreamLogEntry = {
  id: number
  time: string
  type: StreamEventType
  summary: string
}

/** 一次流式请求的完整观测数据（只保留最近一次请求） */
export type StreamRun = {
  status: StreamRunStatus
  startedAt: number | null
  endedAt: number | null
  sessionId: string | null
  errorText: string | null
  entries: StreamLogEntry[]
  counts: Record<StreamEventType, number>
}
