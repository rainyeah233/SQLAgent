import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Button, Input } from 'antd'
import { SendOutlined, StopOutlined } from '@ant-design/icons'

// 问题长度上限：与契约「question 1~500 字」保持一致
const MAX_QUESTION_LEN = 500

// 底部输入区：Enter 发送、Shift+Enter 换行；发送/停止随流式状态切换
export default function ChatInput({
  isStreaming,
  onSend,
  onStop,
}: {
  isStreaming: boolean
  onSend: (text: string) => void
  onStop: () => void
}) {
  const [value, setValue] = useState('')
  const canSend = !isStreaming && value.trim().length > 0

  const handleSend = (): void => {
    if (!canSend) return
    onSend(value)
    setValue('')
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    // 中文输入法组词时按 Enter 是确认候选词，不应触发发送
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="chat-input">
      <div className="chat-input__box">
        <Input.TextArea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="用中文描述数据问题，例如：各渠道的订单量是多少？"
          autoSize={{ minRows: 1, maxRows: 6 }}
          maxLength={MAX_QUESTION_LEN}
          showCount
          aria-label="问题输入框"
          aria-describedby="chat-input-hint"
        />
        {isStreaming ? (
          <Button key="stop" danger icon={<StopOutlined />} onClick={onStop} aria-label="停止生成">
            停止
          </Button>
        ) : (
          <Button
            key="send"
            type="primary"
            icon={<SendOutlined />}
            onClick={handleSend}
            disabled={!canSend}
            aria-label="发送"
          >
            发送
          </Button>
        )}
      </div>
      <div className="chat-input__hint" id="chat-input-hint">
        {isStreaming
          ? '正在生成回答，可点击「停止」中断，已产出内容会保留'
          : `Enter 发送，Shift+Enter 换行，最多 ${MAX_QUESTION_LEN} 字`}
      </div>
    </div>
  )
}
