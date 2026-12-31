import { useEffect, useRef, useState } from 'react'
import type { StreamRun, StreamRunStatus } from '../types/stream'
import { STREAM_EVENT_TYPES } from '../types/stream'

const STATUS_TEXT: Record<StreamRunStatus, string> = {
  idle: '待机',
  connecting: '连接中',
  streaming: '接收中',
  done: '已完成',
  stopped: '已停止',
  error: '出错',
}

// 状态药丸的语义色：live=主色脉冲、ok=成功绿、stopped=警告橙、err=失败红、idle=灰
const STATUS_TONE: Record<StreamRunStatus, string> = {
  idle: 'idle',
  connecting: 'live',
  streaming: 'live',
  done: 'ok',
  stopped: 'stopped',
  error: 'err',
}

// 显示屏顶部右侧「SSE 事件流」：像仪表盘一样按到达顺序实时滚动显示每个事件（时间 + 类型 + 摘要）
// 只消费 useChat 记录的事件，不直接发请求；没有事件（待机/建立连接）时给可读提示
export default function StreamMonitor({ run }: { run: StreamRun }) {
  const logRef = useRef<HTMLDivElement>(null)
  const active = run.status === 'connecting' || run.status === 'streaming'
  const [now, setNow] = useState<number>(() => Date.now())

  // 进行中每 100ms 刷新一次计时（首次刷新在 100ms 内完成）
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(timer)
  }, [active])

  // 新事件到达时滚到底部（只依赖条数，避免内容变化触发）
  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [run.entries.length])

  const elapsedMs =
    run.startedAt === null
      ? 0
      : Math.max(0, (run.endedAt ?? (active ? now : run.startedAt)) - run.startedAt)
  const elapsedText = `${(elapsedMs / 1000).toFixed(1)}s`

  // 空屏文案：按状态区分「待机引导」「连接中」「出错且没收到任何事件」
  let emptyText = '等待提问。提问后，这里会按到达顺序显示每个 SSE 事件。'
  if (run.status === 'connecting') {
    emptyText = '正在建立连接，等待第一个事件…'
  } else if (run.status === 'error') {
    emptyText = run.errorText
      ? `本次请求未收到事件：${run.errorText}`
      : '本次请求未收到任何事件，请检查后端服务后重试。'
  }

  return (
    <section className="stream-monitor" aria-label="SSE 事件流显示屏">
      <div className="stream-monitor__head">
        <h2 className="stream-monitor__title">SSE 事件流</h2>
        <span className={`stream-pill stream-pill--${STATUS_TONE[run.status]}`}>
          <span className="stream-pill__dot" aria-hidden="true" />
          <span role="status">{STATUS_TEXT[run.status]}</span>
        </span>
      </div>

      <div className="stream-monitor__meta">
        <span>
          用时 <b>{elapsedText}</b>
        </span>
        <span>
          事件 <b>{run.entries.length}</b>
        </span>
        <span>
          session <b>{run.sessionId ? run.sessionId.slice(0, 8) : '—'}</b>
        </span>
      </div>

      <div className="stream-monitor__chips" aria-label="各类事件计数">
        {STREAM_EVENT_TYPES.map((t) => (
          <span
            key={t}
            className={`stream-chip stream-chip--${t}${run.counts[t] === 0 ? ' stream-chip--zero' : ''}`}
            title={`${t} 事件：${run.counts[t]} 次`}
          >
            {t}
            <b>{run.counts[t]}</b>
          </span>
        ))}
      </div>

      <div
        className="stream-monitor__screen"
        ref={logRef}
        role="log"
        aria-live="off"
        aria-label="事件流水（按到达顺序）"
      >
        {run.entries.length === 0 ? (
          <div className="stream-monitor__empty">{emptyText}</div>
        ) : (
          run.entries.map((e) => (
            <div className="stream-row" key={e.id}>
              <span className="stream-row__time">{e.time}</span>
              <span className={`stream-row__type stream-row__type--${e.type}`}>{e.type}</span>
              <span className="stream-row__payload">{e.summary}</span>
            </div>
          ))
        )}
      </div>
    </section>
  )
}
