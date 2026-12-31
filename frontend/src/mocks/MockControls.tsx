import { Switch } from 'antd'
import { MOCK_SCENARIOS } from './scenarios'

/**
 * 模拟查询控件：侧栏里的开关 + 演示场景列表。
 * 仅在允许 mock 的环境（开发环境 / VITE_USE_MOCK=true）由 ChatPage 动态加载，生产构建不包含。
 */
export default function MockControls({
  mockMode,
  isStreaming,
  onToggle,
  onPick,
}: {
  mockMode: boolean
  isStreaming: boolean
  onToggle: (on: boolean) => void
  onPick: (question: string) => void
}) {
  return (
    <section className="session-sidebar__group mock-panel" aria-label="模拟查询">
      <div className="mock-panel__head">
        <h3 className="session-sidebar__group-title">模拟查询</h3>
        <Switch
          size="small"
          checked={mockMode}
          disabled={isStreaming}
          onChange={onToggle}
          aria-label="模拟查询开关"
        />
      </div>

      {mockMode ? (
        <>
          <p className="mock-panel__hint">演示场景：本地 mock 事件，不请求后端</p>
          <ul className="example-list">
            {MOCK_SCENARIOS.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  className="example-item mock-item"
                  onClick={() => onPick(s.question)}
                  disabled={isStreaming}
                  aria-label={`演示场景：${s.name}，${s.description}`}
                >
                  <span className="mock-item__name">{s.name}</span>
                  <span className="mock-item__desc">{s.description}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="mock-panel__hint">
          开启后使用本地模拟事件，演示工具调用、失败重试与错误处理。
        </p>
      )}
    </section>
  )
}
