import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { streamChat } from '../api/chat'
import { ApiError } from '../api/errors'
import type { SseEvent } from '../types/api'
import type {
  AssistantMessage,
  ChatMessage,
  Session,
  StepInfo,
  UserMessage,
} from '../types/chat'
import type { StreamLogEntry, StreamRun, StreamRunStatus } from '../types/stream'
import { formatLogTime, initialStreamRun, summarizeEvent } from '../utils/streamLog'
import { isMockActive } from '../mocks/mode'

const STORAGE_KEY = 'sqlagent.sessions'
const TITLE_MAX = 20

// ---------- 纯工具函数 ----------

function uid(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function newSession(): Session {
  return { id: uid(), sessionId: null, title: '新会话', updatedAt: Date.now() }
}

function isSession(v: unknown): v is Session {
  if (typeof v !== 'object' || v === null) return false
  const s = v as Record<string, unknown>
  return typeof s.id === 'string' && typeof s.title === 'string' && typeof s.updatedAt === 'number'
}

function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(isSession)
      .map((s) => ({ ...s, sessionId: typeof s.sessionId === 'string' ? s.sessionId : null }))
      .sort((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

function saveSessions(sessions: Session[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions))
  } catch {
    // 隐私模式 / 配额满：静默失败，不阻塞交互
  }
}

const MESSAGES_KEY = 'sqlagent.messages'

// 会话消息持久化（纯前端 localStorage，无后端历史接口）：刷新/重开页面后仍能看到历史并继续追问
function isStoredMessage(v: unknown): v is ChatMessage {
  if (typeof v !== 'object' || v === null) return false
  const m = v as Record<string, unknown>
  if (m.role === 'user') return typeof m.id === 'string' && typeof m.text === 'string'
  if (m.role !== 'assistant') return false
  const statusOk =
    m.status === 'streaming' || m.status === 'done' || m.status === 'error' || m.status === 'stopped'
  return (
    typeof m.id === 'string' &&
    typeof m.text === 'string' &&
    Array.isArray(m.steps) &&
    Array.isArray(m.queries) &&
    (m.chart === null || (typeof m.chart === 'object' && m.chart !== null)) &&
    statusOk
  )
}

function loadMessages(): Record<string, ChatMessage[]> {
  try {
    const raw = localStorage.getItem(MESSAGES_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const out: Record<string, ChatMessage[]> = {}
    for (const [sid, list] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue
      const msgs: ChatMessage[] = []
      for (const item of list) {
        if (!isStoredMessage(item)) continue
        if (item.role === 'assistant' && item.status === 'streaming') {
          // 刷新会中断进行中的流：把残留的 streaming 收敛为「已停止」，进行中的步骤标失败
          msgs.push({
            ...item,
            status: 'stopped',
            steps: item.steps.map((s) => (s.status === 'running' ? { ...s, status: 'failed' } : s)),
          })
        } else {
          msgs.push(item)
        }
      }
      if (msgs.length > 0) out[sid] = msgs
    }
    return out
  } catch {
    return {}
  }
}

function saveMessages(map: Record<string, ChatMessage[]>): void {
  try {
    localStorage.setItem(MESSAGES_KEY, JSON.stringify(map))
  } catch {
    // 配额满（结果数据较大）时放弃本次写入，不影响当前会话使用
  }
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError'
}

function formatTitle(text: string): string {
  return text.length > TITLE_MAX ? `${text.slice(0, TITLE_MAX)}…` : text
}

/** 处理单个 SSE 事件，通过 patch 局部更新当前助手消息 */
function handleEvent(
  evt: SseEvent,
  patch: (updater: (m: AssistantMessage) => AssistantMessage) => void,
  onSessionId: (sid: string) => void,
): void {
  switch (evt.type) {
    case 'token':
      patch((m) => ({ ...m, text: m.text + evt.content }))
      break
    case 'step':
      patch((m) => ({ ...m, steps: upsertStep(m.steps, evt) }))
      break
    case 'data':
      patch((m) => ({
        ...m,
        queries: [
          ...m.queries,
          {
            sql: evt.sql,
            columns: evt.columns,
            rows: evt.rows,
            truncated: evt.truncated,
            error: evt.error,
          },
        ],
      }))
      break
    case 'chart':
      patch((m) => ({ ...m, chart: evt.config }))
      break
    case 'answer':
      patch((m) => ({ ...m, text: evt.content }))
      break
    case 'done':
      patch((m) => ({ ...m, status: 'done' }))
      // 模拟查询的 session_id 是本地生成的，不覆盖真实后端的会话 id（切回真实查询后仍可续聊）
      if (!isMockActive()) onSessionId(evt.session_id)
      break
    case 'error':
      // 契约 §3.2.7：展示 message，并把「进行中」的步骤标记为失败
      patch((m) => failRunningSteps({ ...m, status: 'error', error: evt.message }))
      break
  }
}

/** 流终止（error / 网络异常 / 用户停止）时，把仍处于 running 的步骤标记为失败，避免时间线一直「进行中」 */
function failRunningSteps(m: AssistantMessage): AssistantMessage {
  if (!m.steps.some((s) => s.status === 'running')) return m
  return {
    ...m,
    steps: m.steps.map((s) => (s.status === 'running' ? { ...s, status: 'failed' } : s)),
  }
}

/** 用 step_id 配对：running 先到则新增，completed/failed 后到则更新状态与耗时 */
function upsertStep(steps: StepInfo[], evt: Extract<SseEvent, { type: 'step' }>): StepInfo[] {
  const idx = steps.findIndex((s) => s.step_id === evt.step_id)
  if (idx === -1) {
    return [
      ...steps,
      {
        step_id: evt.step_id,
        tool: evt.tool,
        label: evt.label,
        detail: evt.detail,
        status: evt.status,
        duration_ms: evt.duration_ms,
      },
    ]
  }
  const next = [...steps]
  const prev = next[idx]
  next[idx] = {
    ...prev,
    tool: evt.tool,
    label: evt.label,
    detail: evt.detail || prev.detail,
    status: evt.status,
    duration_ms: evt.duration_ms,
  }
  return next
}

// 首次挂载读取一次（避免 useState 初始化与 currentId 各读一遍导致不一致）
const initialSessions = loadSessions()
const initialMessages = loadMessages()

/** 对话状态：会话持久化 + 消息流 + 流式生成（SSE） */
export function useChat() {
  const [sessions, setSessions] = useState<Session[]>(initialSessions)
  const [currentId, setCurrentId] = useState<string>(initialSessions[0]?.id ?? '')
  const [messagesBySession, setMessagesBySession] =
    useState<Record<string, ChatMessage[]>>(initialMessages)
  const messagesRef = useRef(messagesBySession)
  // 流式回调里需要读到最新消息，用 effect 同步 ref（不在渲染期写 ref）
  useEffect(() => {
    messagesRef.current = messagesBySession
  }, [messagesBySession])
  const [isStreaming, setIsStreaming] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  // 右侧事件流显示屏的观测数据：只保留最近一次请求的 SSE 流水
  const [streamRun, setStreamRun] = useState<StreamRun>(initialStreamRun)
  const entrySeqRef = useRef(0)

  const currentSession = useMemo(
    () => sessions.find((s) => s.id === currentId) ?? null,
    [sessions, currentId],
  )
  const messages = useMemo(() => messagesBySession[currentId] ?? [], [messagesBySession, currentId])

  // 会话列表变化即持久化
  useEffect(() => {
    saveSessions(sessions)
  }, [sessions])

  // 消息持久化：非流式状态变化时立即写入
  useEffect(() => {
    if (!isStreaming) saveMessages(messagesBySession)
  }, [isStreaming, messagesBySession])

  // 流式期间定时写入（每 800ms），刷新/关闭页面不丢已产出内容
  useEffect(() => {
    if (!isStreaming) return
    const timer = window.setInterval(() => saveMessages(messagesRef.current), 800)
    return () => window.clearInterval(timer)
  }, [isStreaming])

  const updateSession = useCallback((id: string, patch: Partial<Session>) => {
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s)))
  }, [])

  const createSession = useCallback(() => {
    const s = newSession()
    setSessions((prev) => [s, ...prev])
    setCurrentId(s.id)
  }, [])

  const switchSession = useCallback((id: string) => {
    setCurrentId(id)
  }, [])

  // 重命名会话（仅本地记录，空标题忽略）
  const renameSession = useCallback(
    (id: string, title: string) => {
      const text = title.trim()
      if (!text) return
      updateSession(id, { title: formatTitle(text) })
    },
    [updateSession],
  )

  // 删除会话：同时移除本地消息记录；删除当前会话时切到剩余会话，没有则留空（下次发送自动新建）
  const deleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => prev.filter((s) => s.id !== id))
      setMessagesBySession((prev) => {
        if (!(id in prev)) return prev
        const next = { ...prev }
        delete next[id]
        return next
      })
      setCurrentId((prev) => {
        if (prev !== id) return prev
        const rest = sessions.filter((s) => s.id !== id)
        return rest[0]?.id ?? ''
      })
    },
    [sessions],
  )

  const updateMessage = useCallback(
    (sessionId: string, messageId: string, updater: (m: AssistantMessage) => AssistantMessage) => {
      setMessagesBySession((prev) => {
        const list = prev[sessionId] ?? []
        return {
          ...prev,
          [sessionId]: list.map((m) =>
            m.role === 'assistant' && m.id === messageId ? updater(m) : m,
          ),
        }
      })
    },
    [],
  )

  // 把收到的 SSE 事件记到右侧显示屏：时间 + 类型 + 摘要，并更新计数与运行状态
  const recordEvent = useCallback((evt: SseEvent): void => {
    const entry: StreamLogEntry = {
      id: entrySeqRef.current++,
      time: formatLogTime(Date.now()),
      type: evt.type,
      summary: summarizeEvent(evt),
    }
    setStreamRun((prev) => ({
      ...prev,
      status: prev.status === 'connecting' ? 'streaming' : prev.status,
      sessionId: evt.type === 'done' ? evt.session_id : prev.sessionId,
      errorText: evt.type === 'error' ? evt.message : prev.errorText,
      entries: [...prev.entries, entry],
      counts: { ...prev.counts, [evt.type]: prev.counts[evt.type] + 1 },
    }))
  }, [])

  // 发起一次流式请求并把事件写回指定助手消息；send 与 regenerate 共用
  const runStream = useCallback(
    async (
      targetId: string,
      backendSessionId: string | null,
      question: string,
      assistantId: string,
    ): Promise<void> => {
      setIsStreaming(true)
      const controller = new AbortController()
      abortRef.current = controller
      const patch = (updater: (m: AssistantMessage) => AssistantMessage): void =>
        updateMessage(targetId, assistantId, updater)

      // 显示屏重置为本次请求：建立连接中、清空上次流水
      entrySeqRef.current = 0
      setStreamRun({
        ...initialStreamRun(),
        status: 'connecting',
        startedAt: Date.now(),
        sessionId: isMockActive() ? null : backendSessionId,
      })
      let finalStatus: StreamRunStatus = 'error'
      let errorText: string | null = null

      try {
        for await (const evt of streamChat(
          { question, session_id: backendSessionId },
          { signal: controller.signal },
        )) {
          handleEvent(evt, patch, (sid) => updateSession(targetId, { sessionId: sid }))
          recordEvent(evt)
          if (evt.type === 'done') finalStatus = 'done'
          if (evt.type === 'error') {
            finalStatus = 'error'
            errorText = evt.message
          }
        }
        // 正常结束：done 事件已置 done；若流在未收到 done/error 时闭合，视为连接中断（保留已产出内容）
        patch((m) =>
          m.status === 'streaming'
            ? failRunningSteps({ ...m, status: 'error', error: '连接意外中断，回答可能不完整，请重试' })
            : m,
        )
      } catch (err) {
        if (isAbortError(err)) {
          // 用户主动停止：保留已产出内容，未完成的步骤标记失败
          if (finalStatus !== 'done') finalStatus = 'stopped'
          patch((m) => failRunningSteps({ ...m, status: 'stopped' }))
        } else {
          const message = err instanceof ApiError ? err.message : '网络异常，请检查后端服务后重试'
          finalStatus = 'error'
          errorText = message
          patch((m) => failRunningSteps({ ...m, status: 'error', error: message }))
        }
      } finally {
        setIsStreaming(false)
        abortRef.current = null
        // 显示屏收尾：写入终态与结束时间（已收到 error 事件时保留其 message）
        setStreamRun((prev) => ({
          ...prev,
          status: finalStatus,
          endedAt: Date.now(),
          errorText: errorText ?? prev.errorText,
        }))
      }
    },
    [recordEvent, updateMessage, updateSession],
  )

  const send = useCallback(
    async (question: string) => {
      const text = question.trim()
      if (!text || isStreaming) return

      // 无当前会话则自动新建
      let targetId = currentId
      let backendSessionId: string | null = null
      const existing = sessions.find((s) => s.id === currentId)
      if (!existing) {
        const s = newSession()
        setSessions((prev) => [s, ...prev])
        setCurrentId(s.id)
        targetId = s.id
      } else {
        backendSessionId = existing.sessionId
      }

      const isFirst = (messagesBySession[targetId]?.length ?? 0) === 0
      const userMsg: UserMessage = { role: 'user', id: uid(), text }
      const assistantMsg: AssistantMessage = {
        role: 'assistant',
        id: uid(),
        text: '',
        steps: [],
        queries: [],
        chart: null,
        status: 'streaming',
      }

      setMessagesBySession((prev) => {
        const list = prev[targetId] ?? []
        return { ...prev, [targetId]: [...list, userMsg, assistantMsg] }
      })

      if (isFirst) updateSession(targetId, { title: formatTitle(text) })

      await runStream(targetId, backendSessionId, text, assistantMsg.id)
    },
    [currentId, sessions, isStreaming, messagesBySession, updateSession, runStream],
  )

  // 重新生成：找到该助手消息之前的用户提问，丢弃旧回答后用同一问题重跑
  const regenerate = useCallback(
    async (sessionKey: string, assistantId: string): Promise<void> => {
      if (isStreaming) return
      const list = messagesBySession[sessionKey] ?? []
      const idx = list.findIndex((m) => m.role === 'assistant' && m.id === assistantId)
      if (idx === -1) return
      let question = ''
      for (let i = idx - 1; i >= 0; i--) {
        const prev = list[i]
        if (prev.role === 'user') {
          question = prev.text
          break
        }
      }
      if (!question) return
      const backendSessionId = sessions.find((s) => s.id === sessionKey)?.sessionId ?? null
      const next: AssistantMessage = {
        role: 'assistant',
        id: uid(),
        text: '',
        steps: [],
        queries: [],
        chart: null,
        status: 'streaming',
      }
      setMessagesBySession((prev) => {
        const cur = prev[sessionKey] ?? []
        return { ...prev, [sessionKey]: [...cur.slice(0, idx), next] }
      })
      await runStream(sessionKey, backendSessionId, question, next.id)
    },
    [isStreaming, messagesBySession, sessions, runStream],
  )

  const stop = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  return {
    sessions,
    currentSession,
    messages,
    isStreaming,
    streamRun,
    send,
    stop,
    regenerate,
    createSession,
    switchSession,
    renameSession,
    deleteSession,
  }
}
