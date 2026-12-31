import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, App, Button, Empty, Input, Spin } from 'antd'
import { CopyOutlined } from '@ant-design/icons'
import { listTables } from '../api/schema'
import { ApiError } from '../api/errors'
import SqlCard from '../components/SqlCard'
import TableColumns from '../components/TableColumns'
import type { TableInfo } from '../types/api'

// 反引号包裹标识符（MySQL 风格，内部反引号转义）
function quoteId(name: string): string {
  return `\`${name.replace(/`/g, '``')}\``
}

// 默认值转 SQL 字面量：字符串加引号，布尔转 1/0，其余原样
function formatDefault(value: unknown): string {
  if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`
  if (typeof value === 'boolean') return value ? '1' : '0'
  return String(value)
}

// 由字段元数据拼出 CREATE TABLE 语句（仅展示用，不提交后端）
function buildCreateTableSql(table: TableInfo): string {
  const lines: string[] = []
  for (const col of table.columns) {
    let line = `  ${quoteId(col.name)} ${col.type}`
    if (!col.nullable) line += ' NOT NULL'
    if (col.default !== null && col.default !== undefined) {
      line += ` DEFAULT ${formatDefault(col.default)}`
    }
    if (col.comment) line += ` COMMENT '${col.comment.replace(/'/g, "''")}'`
    lines.push(line)
  }
  const pks = table.columns.filter((c) => c.key === 'PRI').map((c) => quoteId(c.name))
  if (pks.length > 0) lines.push(`  PRIMARY KEY (${pks.join(', ')})`)
  const idxs = table.columns.filter((c) => c.key === 'MUL').map((c) => quoteId(c.name))
  if (idxs.length > 0) lines.push(`  KEY ${quoteId(`idx_${table.table}`)} (${idxs.join(', ')})`)
  let sql = `CREATE TABLE ${quoteId(table.table)} (\n${lines.join(',\n')}\n)`
  if (table.comment) sql += ` COMMENT='${table.comment.replace(/'/g, "''")}'`
  return `${sql};`
}

// 表结构浏览页：左表清单（可搜索）+ 右字段表 + 建表语句
export default function SchemaPage() {
  const { message } = App.useApp()
  const [tables, setTables] = useState<TableInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<string | null>(null)

  // 复制当前表名（剪贴板 API 仅在安全上下文可用，失败时给出可读提示）
  const handleCopyTableName = async (name: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(name)
      message.success('表名已复制')
    } catch {
      message.error('复制失败，请手动选择表名复制')
    }
  }

  // 首次进入拉取全部表结构（状态更新均在 await 之后）
  useEffect(() => {
    let cancelled = false
    async function run(): Promise<void> {
      try {
        const res = await listTables()
        if (cancelled) return
        setTables(res.tables)
        setSelected((prev) => prev ?? res.tables[0]?.table ?? null)
        setError(null)
      } catch (err) {
        if (cancelled) return
        setError(err instanceof ApiError ? err.message : '加载表结构失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void run()
    return () => {
      cancelled = true
    }
  }, [])

  // 失败后手动重试
  const handleRetry = useCallback(async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      const res = await listTables()
      setTables(res.tables)
      setSelected((prev) => prev ?? res.tables[0]?.table ?? null)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '加载表结构失败')
    } finally {
      setLoading(false)
    }
  }, [])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return tables
    return tables.filter(
      (t) =>
        t.table.toLowerCase().includes(kw) || t.comment.toLowerCase().includes(kw),
    )
  }, [tables, keyword])

  const current = tables.find((t) => t.table === selected) ?? null

  // 首次加载（尚无数据）时的整页状态
  if (loading && tables.length === 0) {
    return (
      <section className="schema-page schema-page--state" aria-label="表结构页">
        <Spin size="small" />
        <span className="schema-page__state-text">加载中…</span>
      </section>
    )
  }

  if (error && tables.length === 0) {
    return (
      <section className="schema-page schema-page--state" aria-label="表结构页">
        <Alert
          type="error"
          showIcon
          title="加载失败"
          description={error}
          action={
            <Button size="small" onClick={() => void handleRetry()}>
              重试
            </Button>
          }
        />
      </section>
    )
  }

  return (
    <section className="schema-page" aria-label="表结构页">
      <aside className="schema-page__side" aria-label="表清单">
        <div className="schema-page__side-head">
          <Input.Search
            placeholder="搜索表名或注释"
            allowClear
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            aria-label="搜索表名或注释"
          />
        </div>
        <div className="schema-page__side-meta">共 {tables.length} 张表</div>
        {filtered.length === 0 ? (
          <div className="schema-page__side-empty" role="status">
            {tables.length === 0 ? '还没有可浏览的表' : `没有匹配「${keyword.trim()}」的表`}
          </div>
        ) : (
          <ul className="schema-page__list" aria-label="表清单">
            {filtered.map((t) => (
              <li key={t.table}>
                <button
                  type="button"
                  className={`schema-page__item${t.table === selected ? ' schema-page__item--active' : ''}`}
                  onClick={() => setSelected(t.table)}
                  title={t.comment}
                  aria-label={`查看表 ${t.table}${t.comment ? `：${t.comment}` : ''}`}
                  aria-current={t.table === selected ? 'true' : undefined}
                >
                  <span className="schema-page__item-name mono">{t.table}</span>
                  <span className="schema-page__item-comment">{t.comment || '—'}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <main className="schema-page__detail">
        {current ? (
          <>
            <header className="schema-page__detail-head">
              <div className="schema-page__table-name-row">
                <h2 className="schema-page__table-name mono">{current.table}</h2>
                <Button
                  type="text"
                  size="small"
                  icon={<CopyOutlined />}
                  className="schema-page__copy"
                  onClick={() => void handleCopyTableName(current.table)}
                  aria-label={`复制表名 ${current.table}`}
                >
                  复制表名
                </Button>
              </div>
              {current.comment && (
                <p className="schema-page__table-comment">{current.comment}</p>
              )}
            </header>
            <section className="schema-page__section">
              <h3 className="schema-page__section-title">
                字段（{current.columns.length}）
              </h3>
              <TableColumns table={current} />
            </section>
            <section className="schema-page__section">
              <h3 className="schema-page__section-title">建表语句</h3>
              <SqlCard sql={buildCreateTableSql(current)} />
            </section>
          </>
        ) : (
          <div className="schema-page__detail-empty">
            <Empty description="请选择左侧表查看结构" />
          </div>
        )}
      </main>
    </section>
  )
}
