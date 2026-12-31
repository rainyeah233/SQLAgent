import { useState } from 'react'
import { Alert, Button, Empty, Popconfirm, Spin } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import type { TrainingItem, TrainingType } from '../types/api'

// 各类型的中文名称（用于空态引导与删除确认文案）
const TYPE_LABEL: Record<TrainingType, string> = {
  ddl: 'DDL',
  doc: '业务文档',
  sql: 'SQL 示例',
}

// 各类型空态引导语（邀请行动，而非一句「暂无数据」）
const EMPTY_HINT: Record<TrainingType, string> = {
  ddl: '还没有 DDL 定义，新增第一条表结构供 Agent 检索',
  doc: '还没有业务文档，新增第一篇文档供 Agent 检索',
  sql: '还没有 SQL 示例，新增第一个示例供 Agent 检索',
}

// 单条训练数据：正文默认截断、可展开/收起；删除需二次确认
function TrainingListItem({
  type,
  item,
  onDelete,
}: {
  type: TrainingType
  item: TrainingItem
  onDelete: (id: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  // ddl / sql 属于代码片段用等宽字体，doc 用正文
  const mono = type !== 'doc'
  // 超过约 3 行才截断并提供展开入口，短文本直接完整显示
  const long = item.text.length > 180
  const clamped = long && !expanded

  return (
    <li className="training-item">
      <div className="training-item__body">
        <pre
          className={[
            'training-item__text',
            mono ? 'mono' : '',
            clamped ? 'training-item__text--clamped' : '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {item.text}
        </pre>
        {long && (
          <button
            type="button"
            className="training-item__toggle"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
          >
            {expanded ? '收起' : '展开'}
          </button>
        )}
      </div>
      <Popconfirm
        title={`确认删除这条${TYPE_LABEL[type]}？`}
        description="删除后不可恢复"
        okText="删除"
        cancelText="取消"
        okButtonProps={{ danger: true }}
        onConfirm={() => onDelete(item.id)}
      >
        <Button
          type="text"
          danger
          size="small"
          icon={<DeleteOutlined />}
          aria-label={`删除：${item.text.slice(0, 20)}`}
        />
      </Popconfirm>
    </li>
  )
}

// 训练数据列表：处理加载中 / 出错 / 空 / 筛选无结果 / 正常五态
export default function TrainingList({
  type,
  items,
  total,
  keyword,
  loading,
  error,
  onRetry,
  onAdd,
  onClearSearch,
  onDelete,
}: {
  type: TrainingType
  items: TrainingItem[]
  /** 当前类型未筛选时的总条数 */
  total: number
  /** 已生效的搜索关键字（空串表示未筛选） */
  keyword: string
  loading: boolean
  error: string | null
  onRetry: () => void
  onAdd: () => void
  onClearSearch: () => void
  onDelete: (id: string) => void
}) {
  if (loading) {
    return (
      <div className="training-list__state">
        <Spin size="small" />
        <span className="training-list__state-text">加载中…</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="training-list__state">
        <Alert
          type="error"
          showIcon
          title="加载失败"
          description={error}
          action={
            <Button size="small" onClick={onRetry}>
              重试
            </Button>
          }
        />
      </div>
    )
  }

  if (items.length === 0) {
    // 有数据但筛选无结果：提示关键字并给「清空搜索」入口
    if (keyword && total > 0) {
      return (
        <div className="training-search-empty">
          <Empty description={`没有匹配「${keyword}」的${TYPE_LABEL[type]}`}>
            <Button onClick={onClearSearch}>清空搜索</Button>
          </Empty>
        </div>
      )
    }
    return (
      <div className="training-list__state">
        <Empty description={EMPTY_HINT[type]}>
          <Button type="primary" onClick={onAdd}>
            新增
          </Button>
        </Empty>
      </div>
    )
  }

  return (
    <div className="training-list">
      <div className="training-list__meta">
        {keyword ? `匹配 ${items.length} 条（共 ${total} 条）` : `共 ${total} 条`}
      </div>
      <ul className="training-list__items">
        {items.map((item) => (
          <TrainingListItem key={item.id} type={type} item={item} onDelete={onDelete} />
        ))}
      </ul>
    </div>
  )
}
