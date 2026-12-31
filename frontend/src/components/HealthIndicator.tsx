import { useCallback, useEffect, useRef, useState } from 'react'
import { Tooltip } from 'antd'
import { fetchHealth } from '../api/health'

type HealthState = 'checking' | 'ok' | 'down'

const LABELS: Record<HealthState, string> = {
  checking: '检测中',
  ok: '后端在线',
  down: '后端离线',
}

const HINTS: Record<HealthState, string> = {
  checking: '正在检测后端服务…',
  ok: '后端服务正常',
  down: '后端服务不可达，请检查服务是否已启动',
}

// 顶部导航健康指示灯：定时探活 /health，绿=在线、红=离线/超时；点击立即重新检测
export default function HealthIndicator() {
  const [state, setState] = useState<HealthState>('checking')
  const [checkedAt, setCheckedAt] = useState<number | null>(null)
  const busyRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const probe = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    try {
      await fetchHealth()
      if (mountedRef.current) setState('ok')
    } catch {
      if (mountedRef.current) setState('down')
    } finally {
      busyRef.current = false
      if (mountedRef.current) setCheckedAt(Date.now())
    }
  }, [])

  useEffect(() => {
    // 首次探活放到下一个宏任务，避免在 effect 内同步触发状态更新
    const kickoff = setTimeout(() => void probe(), 0)
    const timer = setInterval(() => void probe(), 30_000)
    return () => {
      clearTimeout(kickoff)
      clearInterval(timer)
    }
  }, [probe])

  const handleClick = (): void => {
    if (busyRef.current) return
    setState('checking')
    void probe()
  }

  const timeText = checkedAt
    ? new Date(checkedAt).toLocaleTimeString('zh-CN', { hour12: false })
    : ''

  return (
    <Tooltip
      title={`${HINTS[state]}${timeText ? `（最近检测 ${timeText}）` : ''}，点击重新检测`}
    >
      <button
        type="button"
        className="health-indicator"
        onClick={handleClick}
        aria-label={`后端状态：${LABELS[state]}，点击重新检测`}
      >
        <span className={`health-dot health-dot--${state}`} aria-hidden="true" />
        <span className="health-indicator__text" role="status">
          {LABELS[state]}
        </span>
      </button>
    </Tooltip>
  )
}
