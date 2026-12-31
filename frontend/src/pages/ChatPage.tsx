import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { Button } from 'antd'
import { CloseOutlined, CodeOutlined, MenuOutlined } from '@ant-design/icons'
import ChatInput from '../components/ChatInput'
import MessageList from '../components/MessageList'
import SessionSidebar from '../components/SessionSidebar'
import StreamMonitor from '../components/StreamMonitor'
import { useChat } from '../hooks/useChat'
import { readMockMode, writeMockMode } from '../mocks/mode'

// 模拟查询入口只在允许 mock 的环境（开发环境 / VITE_USE_MOCK=true）启用；
// 这里用编译期可判定的常量，生产构建未开启时动态 import 分支为死代码，mock 模块不进入产物
const MOCK_ENABLED = import.meta.env.VITE_USE_MOCK === 'true' || import.meta.env.DEV
const MockControls = MOCK_ENABLED ? lazy(() => import('../mocks/MockControls')) : null

// 对话页：左会话栏 + 中对话流（消息流 + 底部输入）+ 右事件流面板（SSE 显示屏 + 预留扩展区）
export default function ChatPage() {
  const {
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
  } = useChat()
  // 窄屏（≤1280px）下事件流面板默认收起，用顶部按钮展开为浮层
  const [inspectorOpen, setInspectorOpen] = useState(false)
  // 窄屏（≤1024px）下会话栏默认收起，用顶部按钮展开为浮层
  const [sidebarOpen, setSidebarOpen] = useState(false)
  // 模拟查询开关（默认关闭 = 真实查询），状态存 localStorage
  const [mockMode, setMockMode] = useState<boolean>(() => readMockMode())

  // Esc 关闭窄屏下展开的浮层（会话栏 / 事件流面板）
  useEffect(() => {
    if (!sidebarOpen && !inspectorOpen) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setSidebarOpen(false)
        setInspectorOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sidebarOpen, inspectorOpen])

  const handleSwitch = useCallback(
    (id: string) => {
      switchSession(id)
      setSidebarOpen(false)
    },
    [switchSession],
  )

  const handleExample = useCallback(
    (q: string) => {
      void send(q)
      setSidebarOpen(false)
    },
    [send],
  )

  // 切换模拟查询：只写入本地开关，不新建会话（当前会话里可随时切换真实/模拟）
  const handleToggleMock = useCallback((on: boolean) => {
    writeMockMode(on)
    setMockMode(on)
  }, [])

  const handleRegenerate = useCallback(
    (messageId: string) => {
      if (!currentSession) return
      void regenerate(currentSession.id, messageId)
    },
    [currentSession, regenerate],
  )

  return (
    <div
      className={`chat-page${sidebarOpen ? ' chat-page--sidebar-open' : ''}${
        inspectorOpen ? ' chat-page--inspector-open' : ''
      }`}
    >
      <SessionSidebar
        sessions={sessions}
        currentId={currentSession?.id ?? ''}
        isStreaming={isStreaming}
        onNew={createSession}
        onSwitch={handleSwitch}
        onExample={handleExample}
        onRename={renameSession}
        onDelete={deleteSession}
        showExamples={!mockMode}
        mockSlot={
          MockControls ? (
            <Suspense fallback={null}>
              <MockControls
                mockMode={mockMode}
                isStreaming={isStreaming}
                onToggle={handleToggleMock}
                onPick={handleExample}
              />
            </Suspense>
          ) : undefined
        }
      />
      {sidebarOpen && (
        <div
          className="chat-sidebar-mask"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <div className="chat-main">
        <div className="chat-toolbar">
          <Button
            type="text"
            size="small"
            className="chat-toolbar__sessions"
            icon={sidebarOpen ? <CloseOutlined /> : <MenuOutlined />}
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label={sidebarOpen ? '收起会话栏' : '展开会话栏'}
            aria-expanded={sidebarOpen}
            aria-controls="session-sidebar"
          >
            {sidebarOpen ? '收起会话' : '会话'}
          </Button>
          <Button
            type="text"
            size="small"
            icon={<CodeOutlined />}
            onClick={() => setInspectorOpen((v) => !v)}
            aria-label={inspectorOpen ? '收起事件流面板' : '展开事件流面板'}
            aria-expanded={inspectorOpen}
            aria-controls="stream-inspector"
          >
            {inspectorOpen ? '收起事件流' : '事件流'}
          </Button>
        </div>
        {mockMode && (
          <div className="mock-banner" role="status">
            模拟查询模式：以下回答为演示数据，不会请求后端；关闭侧栏「模拟查询」开关即可回到真实查询。
          </div>
        )}
        <MessageList
          messages={messages}
          isStreaming={isStreaming}
          sessionKey={currentSession?.id ?? ''}
          onRegenerate={handleRegenerate}
        />
        <ChatInput isStreaming={isStreaming} onSend={send} onStop={stop} />
      </div>
      {inspectorOpen && (
        <div
          className="chat-inspector-mask"
          onClick={() => setInspectorOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside className="chat-inspector" id="stream-inspector" aria-label="事件流面板">
        <StreamMonitor run={streamRun} />
        {/* 下方留白：预留给后续功能扩展 */}
        <div className="chat-inspector__reserve" aria-hidden="true" />
      </aside>
    </div>
  )
}
