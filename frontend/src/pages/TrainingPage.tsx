import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { App, Button, Input, Tabs } from 'antd'
import { PlusOutlined } from '@ant-design/icons'
import { addTraining, deleteTraining, listTraining } from '../api/training'
import { ApiError } from '../api/errors'
import TrainingForm from '../components/TrainingForm'
import TrainingList from '../components/TrainingList'
import type { TrainingItem, TrainingType } from '../types/api'

// 三个 Tab 与后端 type 枚举的对应关系（顺序：DDL / 业务文档 / SQL 示例）
const TABS: { key: TrainingType; label: string }[] = [
  { key: 'ddl', label: 'DDL' },
  { key: 'doc', label: '业务文档' },
  { key: 'sql', label: 'SQL 示例' },
]

// 训练数据管理页：三个 Tab 增删查闭环 + 关键字筛选
export default function TrainingPage() {
  const { message } = App.useApp()
  const [activeType, setActiveType] = useState<TrainingType>('ddl')
  const [items, setItems] = useState<TrainingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [keyword, setKeyword] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // 请求序号：快速切换 Tab 时丢弃过期响应
  const reqSeq = useRef(0)

  // 首次进入 + 切换 Tab 时拉取对应类型列表（状态更新均在 await 之后）
  useEffect(() => {
    let cancelled = false
    const seq = ++reqSeq.current
    async function run(): Promise<void> {
      try {
        const res = await listTraining(activeType)
        if (cancelled || seq !== reqSeq.current) return
        setItems(res.items)
        setError(null)
      } catch (err) {
        if (cancelled || seq !== reqSeq.current) return
        setError(err instanceof ApiError ? err.message : '加载训练数据失败')
      } finally {
        if (!cancelled && seq === reqSeq.current) setLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [activeType])

  // 主动重新加载：silent=true 用于增删后的刷新，保留当前列表不闪「加载中」
  const reload = useCallback(async (type: TrainingType, silent = false): Promise<void> => {
    const seq = ++reqSeq.current
    if (!silent) {
      setLoading(true)
      setError(null)
    }
    try {
      const res = await listTraining(type)
      if (seq !== reqSeq.current) return
      setItems(res.items)
      setError(null)
    } catch (err) {
      if (seq !== reqSeq.current) return
      setError(err instanceof ApiError ? err.message : '加载训练数据失败')
    } finally {
      if (seq === reqSeq.current) setLoading(false)
    }
  }, [])

  const handleTabChange = (key: string): void => {
    const next = key as TrainingType
    if (next === activeType) return
    setActiveType(next)
    setKeyword('')
    setItems([])
    setLoading(true)
    setError(null)
  }

  const handleAdd = async (type: TrainingType, text: string): Promise<void> => {
    setSubmitting(true)
    try {
      const res = await addTraining(type, text)
      if (res.added === 0) {
        // 重复内容：保留弹窗让用户修改，不刷新列表
        message.warning('内容已存在，未重复添加')
        return
      }
      message.success('新增成功')
      setFormOpen(false)
      if (type !== activeType) {
        // 换类型提交：先切 Tab，由 effect 触发加载
        setKeyword('')
        setItems([])
        setLoading(true)
        setError(null)
        setActiveType(type)
      } else {
        void reload(type, true)
      }
    } catch (err) {
      message.error(err instanceof ApiError ? err.message : '新增失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string): Promise<void> => {
    try {
      await deleteTraining(activeType, id)
      message.success('删除成功')
      void reload(activeType, true)
    } catch (err) {
      message.error(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  // 关键字筛选（大小写不敏感，只匹配内容正文）
  const kw = keyword.trim().toLowerCase()
  const filtered = useMemo(
    () => (kw ? items.filter((i) => i.text.toLowerCase().includes(kw)) : items),
    [items, kw],
  )

  return (
    <section className="training-page" aria-label="训练数据管理">
      <header className="training-page__head">
        <div>
          <h1 className="training-page__title">训练数据</h1>
          <p className="training-page__subtitle">
            管理 DDL、业务文档与 SQL 示例，供 Agent 检索参考
          </p>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setFormOpen(true)}>
          新增
        </Button>
      </header>

      <Tabs
        className="training-page__tabs"
        activeKey={activeType}
        onChange={handleTabChange}
        items={TABS.map((t) => ({ key: t.key, label: t.label }))}
      />

      <div className="training-toolbar">
        <Input.Search
          className="training-search"
          placeholder="搜索内容关键字"
          allowClear
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          aria-label="搜索训练数据"
        />
      </div>

      <TrainingList
        type={activeType}
        items={filtered}
        total={items.length}
        keyword={kw}
        loading={loading}
        error={error}
        onRetry={() => void reload(activeType)}
        onAdd={() => setFormOpen(true)}
        onClearSearch={() => setKeyword('')}
        onDelete={handleDelete}
      />

      {formOpen && (
        <TrainingForm
          defaultType={activeType}
          submitting={submitting}
          onCancel={() => setFormOpen(false)}
          onSubmit={handleAdd}
        />
      )}
    </section>
  )
}
