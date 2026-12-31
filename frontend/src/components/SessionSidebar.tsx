import { useState } from 'react'
import type { ReactNode } from 'react'
import { App, Button, Dropdown, Input, Modal } from 'antd'
import type { MenuProps } from 'antd'
import {
  DeleteOutlined,
  EditOutlined,
  EllipsisOutlined,
  MessageOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import { EXAMPLE_QUESTIONS } from '../utils/examples'
import type { Session } from '../types/chat'

const TITLE_MAX = 20

// 会话时间显示：今天显示时刻，昨天加「昨天」，更早显示日期
function formatSessionTime(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  if (d.toDateString() === now.toDateString()) return hm
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return `昨天 ${hm}`
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`
}

// 左侧会话栏：新建会话 + 会话列表（重命名/删除）+ 示例问题（IDE 工具面板风格：分组标题 + 列表项）
export default function SessionSidebar({
  sessions,
  currentId,
  isStreaming,
  onNew,
  onSwitch,
  onExample,
  onRename,
  onDelete,
  mockSlot,
  showExamples = true,
}: {
  sessions: Session[]
  currentId: string
  isStreaming: boolean
  onNew: () => void
  onSwitch: (id: string) => void
  onExample: (q: string) => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  /** 模拟查询控件插槽（仅在允许 mock 的环境由 ChatPage 传入） */
  mockSlot?: ReactNode
  /** 是否显示示例问题（模拟查询开启时隐藏，改为展示演示场景） */
  showExamples?: boolean
}) {
  const { modal } = App.useApp()
  // 重命名弹窗：记录正在编辑的会话与输入框内容
  const [renaming, setRenaming] = useState<Session | null>(null)
  const [renameText, setRenameText] = useState('')

  const openRename = (s: Session): void => {
    setRenaming(s)
    setRenameText(s.title)
  }

  const confirmRename = (): void => {
    if (!renaming) return
    const text = renameText.trim()
    if (!text) return
    onRename(renaming.id, text)
    setRenaming(null)
  }

  const confirmDelete = (s: Session): void => {
    modal.confirm({
      title: `删除会话「${s.title}」？`,
      content: '仅从本机移除这条会话记录与消息，不影响服务端。',
      okText: '删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: () => onDelete(s.id),
    })
  }

  const handleMenuClick = (s: Session, key: string): void => {
    if (key === 'rename') openRename(s)
    if (key === 'delete') confirmDelete(s)
  }

  return (
    <aside className="session-sidebar" id="session-sidebar" aria-label="会话栏">
      <div className="session-sidebar__new">
        <Button block icon={<PlusOutlined />} onClick={onNew} disabled={isStreaming}>
          新建会话
        </Button>
      </div>

      <section className="session-sidebar__group">
        <h3 className="session-sidebar__group-title">会话</h3>
        {sessions.length === 0 ? (
          <p className="session-sidebar__empty">暂无会话，开始提问后自动保存</p>
        ) : (
          <ul className="session-list">
            {sessions.map((s) => {
              const active = s.id === currentId
              const items: MenuProps['items'] = [
                { key: 'rename', label: '重命名', icon: <EditOutlined /> },
                { key: 'delete', label: '删除', icon: <DeleteOutlined />, danger: true },
              ]
              return (
                <li key={s.id} className={`session-row${active ? ' session-row--active' : ''}`}>
                  <button
                    type="button"
                    className={`session-item${active ? ' session-item--active' : ''}`}
                    onClick={() => onSwitch(s.id)}
                    disabled={isStreaming}
                    title={s.title}
                    aria-label={`会话：${s.title}`}
                    aria-current={active ? 'true' : undefined}
                  >
                    <MessageOutlined className="session-item__icon" />
                    <span className="session-item__body">
                      <span className="session-item__title">{s.title}</span>
                      <span className="session-item__time">{formatSessionTime(s.updatedAt)}</span>
                    </span>
                  </button>
                  <Dropdown
                    menu={{ items, onClick: ({ key }) => handleMenuClick(s, key) }}
                    trigger={['click']}
                    disabled={isStreaming}
                  >
                    <button
                      type="button"
                      className="session-item__more"
                      aria-label={`会话操作：${s.title}`}
                      disabled={isStreaming}
                    >
                      <EllipsisOutlined />
                    </button>
                  </Dropdown>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {mockSlot}

      {showExamples && (
        <section className="session-sidebar__group">
          <h3 className="session-sidebar__group-title">示例问题</h3>
          <ul className="example-list">
            {EXAMPLE_QUESTIONS.map((q) => (
              <li key={q}>
                <button
                  type="button"
                  className="example-item"
                  onClick={() => onExample(q)}
                  disabled={isStreaming}
                  aria-label={`示例问题：${q}`}
                >
                  {q}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Modal
        open={renaming !== null}
        title="重命名会话"
        okText="保存"
        cancelText="取消"
        onOk={confirmRename}
        onCancel={() => setRenaming(null)}
        width={420}
        destroyOnHidden
      >
        <Input
          value={renameText}
          onChange={(e) => setRenameText(e.target.value)}
          onPressEnter={confirmRename}
          maxLength={TITLE_MAX}
          showCount
          placeholder="会话名称"
          aria-label="会话名称"
          autoFocus
        />
      </Modal>
    </aside>
  )
}
