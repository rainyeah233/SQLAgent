import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, App, Button, Spin } from 'antd'
import { CopyOutlined, DownOutlined, ReloadOutlined } from '@ant-design/icons'
import AnswerMarkdown from './AnswerMarkdown'
import ChartView from './ChartView'
import ResultTable from './ResultTable'
import SqlCard from './SqlCard'
import StepTimeline from './StepTimeline'
import { stripChartConfig } from '../utils/markdown'
import type { AssistantMessage, ChatMessage, QueryResult, UserMessage } from '../types/chat'

// 判定「用户是否在底部附近」的阈值（像素）
const NEAR_BOTTOM_PX = 80

// 消息流：用户消息（右对齐气泡）+ 助手消息（步骤时间线 + SQL + 结果 + 图表 + 报告）
// 智能贴底滚动：用户停留在底部时跟随新内容，上滑查看历史时不打断，并提供「回到底部」入口
export default function MessageList({
  messages,
  isStreaming,
  sessionKey,
  onRegenerate,
}: {
  messages: ChatMessage[]
  isStreaming: boolean
  sessionKey: string
  onRegenerate: (messageId: string) => void
}) {
  const listRef = useRef<HTMLDivElement>(null)
  const nearBottomRef = useRef(true)
  const lastSessionRef = useRef(sessionKey)
  const [atBottom, setAtBottom] = useState(true)
  const [hasNew, setHasNew] = useState(false)

  const scrollToBottom = useCallback((smooth = false): void => {
    const el = listRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
    // 平滑滚动时交给 onScroll 在到位后收敛状态，避免按钮中途闪回
    if (!smooth) {
      nearBottomRef.current = true
      setAtBottom(true)
      setHasNew(false)
    }
  }, [])

  const handleScroll = (): void => {
    const el = listRef.current
    if (!el) return
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX
    nearBottomRef.current = near
    setAtBottom(near)
    if (near) setHasNew(false)
  }

  // 会话切换：直接回到该会话底部
  useEffect(() => {
    if (lastSessionRef.current === sessionKey) return
    lastSessionRef.current = sessionKey
    scrollToBottom()
  }, [sessionKey, scrollToBottom])

  // 内容变化：仅在用户处于底部附近时跟随；否则只标记「有新内容」
  useEffect(() => {
    if (nearBottomRef.current) {
      const el = listRef.current
      if (el) el.scrollTop = el.scrollHeight
    } else {
      setHasNew(true)
    }
  }, [messages])

  const lastId = messages.length > 0 ? messages[messages.length - 1].id : null

  return (
    <div className="message-area">
      <div
        className="message-list"
        ref={listRef}
        onScroll={handleScroll}
        role="log"
        aria-live={isStreaming ? 'off' : 'polite'}
        aria-label="对话消息"
      >
        {messages.length === 0 ? (
          <EmptyChat />
        ) : (
          messages.map((m) =>
            m.role === 'user' ? (
              <UserMessageItem key={m.id} msg={m} />
            ) : (
              <AssistantMessageItem
                key={m.id}
                msg={m}
                isStreaming={isStreaming}
                canRegenerate={m.id === lastId}
                onRegenerate={onRegenerate}
              />
            ),
          )
        )}
      </div>
      {!atBottom && messages.length > 0 && (
        <button
          type="button"
          className={`back-to-bottom${hasNew ? ' back-to-bottom--new' : ''}`}
          onClick={() => scrollToBottom(true)}
          aria-label="回到底部"
        >
          <DownOutlined aria-hidden="true" />
          {hasNew ? '有新内容，回到底部' : '回到底部'}
        </button>
      )}
    </div>
  )
}

// 空态：说明能力与三步流程；示例问题统一放在左侧会话栏，避免两处重复
function EmptyChat() {
  return (
    <div className="chat-empty">
      <h2 className="chat-empty__title">向 SQLAgent 提问</h2>
      <p className="chat-empty__hint">
        用中文描述你想查询的数据，Agent 会检索训练资料、生成 SQL 并在只读库上执行，返回结果与分析结论。
      </p>
      <ol className="chat-empty__steps">
        <li className="chat-empty__step">
          <span className="chat-empty__step-no">1</span>
          <span>用中文描述问题</span>
        </li>
        <li className="chat-empty__step">
          <span className="chat-empty__step-no">2</span>
          <span>查看执行步骤与生成的 SQL</span>
        </li>
        <li className="chat-empty__step">
          <span className="chat-empty__step-no">3</span>
          <span>阅读结果表格、图表与结论</span>
        </li>
      </ol>
      <p className="chat-empty__tip">不知道从哪问起？可以从左侧「示例问题」开始，或直接在下方输入框提问。</p>
    </div>
  )
}

// 用户消息：右对齐浅蓝气泡
function UserMessageItem({ msg }: { msg: UserMessage }) {
  return (
    <div className="msg msg--user">
      <div className="msg__role">你</div>
      <div className="msg__bubble">
        <div className="msg__question">{msg.text}</div>
      </div>
    </div>
  )
}

function AssistantMessageItem({
  msg,
  isStreaming,
  canRegenerate,
  onRegenerate,
}: {
  msg: AssistantMessage
  isStreaming: boolean
  canRegenerate: boolean
  onRegenerate: (messageId: string) => void
}) {
  // 三阶段：thinking（未出任何步骤/数据）、generating（已出步骤/数据、报告还没开始）
  const thinking =
    msg.status === 'streaming' &&
    msg.steps.length === 0 &&
    msg.queries.length === 0 &&
    msg.text.length === 0
  const generating =
    msg.status === 'streaming' &&
    (msg.steps.length > 0 || msg.queries.length > 0) &&
    msg.text.length === 0
  // 流式期间用纯文本 + 光标（react-markdown 逐 token 重渲染会阻塞主线程）；
  // 停止 / 出错后已是终态，改用 Markdown 渲染，避免把 chartconfig 等原始围栏露给用户
  const streamingText = msg.status === 'streaming' ? stripChartConfig(msg.text) : ''
  return (
    <div className="msg msg--assistant">
      <div className="msg__role">SQLAgent</div>
      {thinking && (
        <div className="msg__thinking">
          <Spin size="small" />
          <span>正在分析问题…</span>
        </div>
      )}
      {msg.steps.length > 0 && <StepTimeline steps={msg.steps} />}
      {msg.queries.map((q, i) => (
        <QueryBlock key={i} query={q} />
      ))}
      {msg.chart && <ChartView config={msg.chart} />}
      {generating && (
        <div className="msg__thinking msg__thinking--report">
          <Spin size="small" />
          <span>正在生成分析报告…</span>
        </div>
      )}
      {msg.status === 'streaming'
        ? streamingText.length > 0 && (
            <div className="msg__answer">
              <span className="msg__answer-text">{streamingText}</span>
              <span className="msg__cursor" aria-hidden="true" />
            </div>
          )
        : msg.text.trim().length > 0 && <AnswerMarkdown content={msg.text} />}
      <AssistantFooter
        msg={msg}
        isStreaming={isStreaming}
        canRegenerate={canRegenerate}
        onRegenerate={onRegenerate}
      />
    </div>
  )
}

// 一条查询结果：SQL 卡片 + （成功）结果表格 /（失败）错误提示
function QueryBlock({ query }: { query: QueryResult }) {
  return (
    <div className="query-block">
      <SqlCard sql={query.sql} />
      {query.error ? (
        <Alert
          type="error"
          showIcon
          title="查询执行失败"
          description={query.error}
          className="query-block__error"
        />
      ) : (
        <ResultTable columns={query.columns} rows={query.rows} truncated={query.truncated} />
      )}
    </div>
  )
}

// 助手消息底部：状态提示（停止/失败）+ 复制回答 / 重新生成（仅最后一条消息可重新生成）
function AssistantFooter({
  msg,
  isStreaming,
  canRegenerate,
  onRegenerate,
}: {
  msg: AssistantMessage
  isStreaming: boolean
  canRegenerate: boolean
  onRegenerate: (messageId: string) => void
}) {
  const { message } = App.useApp()
  const hasAnswer = msg.text.trim().length > 0

  const copyAnswer = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(msg.text)
      message.success('回答已复制')
    } catch {
      message.error('复制失败，请手动复制')
    }
  }

  return (
    <>
      {msg.status === 'stopped' && (
        <div className="msg__status msg__status--stopped">已停止生成，以上为已产出内容</div>
      )}
      {msg.status === 'error' && (
        <Alert
          type="error"
          showIcon
          title="生成失败"
          description={msg.error ?? '未知错误，请稍后重试'}
        />
      )}
      {msg.status !== 'streaming' && (hasAnswer || canRegenerate) && (
        <div className="msg__actions">
          {hasAnswer && (
            <Button
              size="small"
              type="text"
              icon={<CopyOutlined />}
              onClick={() => void copyAnswer()}
              aria-label="复制回答"
            >
              复制回答
            </Button>
          )}
          {canRegenerate && (
            <Button
              size="small"
              type="text"
              icon={<ReloadOutlined />}
              onClick={() => onRegenerate(msg.id)}
              disabled={isStreaming}
              aria-label="重新生成回答"
            >
              重新生成
            </Button>
          )}
        </div>
      )}
    </>
  )
}
