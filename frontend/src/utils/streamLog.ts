import type { SseEvent } from '../types/api'
import type { StreamEventType, StreamRun } from '../types/stream'

/** 单行摘要最大长度：超出截断，避免大 SQL / 大结果撑爆显示屏 */
const SUMMARY_MAX = 160

/** 空的事件计数表（7 种事件类型各 0 次） */
export function emptyCounts(): Record<StreamEventType, number> {
  return { token: 0, step: 0, data: 0, chart: 0, answer: 0, done: 0, error: 0 }
}

/** 显示屏的初始状态：待机、无事件 */
export function initialStreamRun(): StreamRun {
  return {
    status: 'idle',
    startedAt: null,
    endedAt: null,
    sessionId: null,
    errorText: null,
    entries: [],
    counts: emptyCounts(),
  }
}

/** 到达时间格式化为 mm:ss.SSS（与手写 SSE 演示页的日志时间一致） */
export function formatLogTime(ts: number): string {
  const d = new Date(ts)
  const pad = (n: number, len = 2): string => String(n).padStart(len, '0')
  return `${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}

/** 把一个 SSE 事件压成紧凑摘要：JSON 字符串超长截断，保留字段名便于肉眼对照契约 */
export function summarizeEvent(evt: SseEvent): string {
  const compact = JSON.stringify(evt)
  return compact.length > SUMMARY_MAX ? `${compact.slice(0, SUMMARY_MAX)}…` : compact
}
