import { useState } from 'react'
import type { ReactNode } from 'react'
import { App } from 'antd'
import { CopyOutlined, DownOutlined, RightOutlined } from '@ant-design/icons'

// SQL 关键字集合（用于浅色语法高亮）
const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'GROUP', 'BY', 'ORDER', 'LIMIT', 'OFFSET', 'JOIN',
  'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS', 'ON', 'AS', 'AND', 'OR',
  'NOT', 'NULL', 'IS', 'IN', 'BETWEEN', 'LIKE', 'HAVING', 'UNION', 'ALL',
  'DISTINCT', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE',
  'TABLE', 'DROP', 'ALTER', 'ADD', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES',
  'DESC', 'ASC', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'CASE', 'WHEN', 'THEN',
  'ELSE', 'END', 'IF', 'EXISTS', 'WITH', 'OVER', 'PARTITION', 'CAST', 'COALESCE',
])

// 词法分词正则：注释 / 字符串 / 数字 / 标识符 / 空白 / 单字符，按优先级排列
const TOKEN_RE =
  /(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|\s+|.)/g

function classifyToken(token: string): string | null {
  if (token.startsWith('--') || token.startsWith('/*')) return 'sql-tok--comment'
  const c = token[0]
  if (c === "'" || c === '"') return 'sql-tok--string'
  if (c >= '0' && c <= '9') return 'sql-tok--number'
  if (c === ' ' || c === '\t' || c === '\n' || c === '\r') return null
  if (/[A-Za-z_]/.test(c)) {
    return SQL_KEYWORDS.has(token.toUpperCase()) ? 'sql-tok--keyword' : 'sql-tok--ident'
  }
  return 'sql-tok--punct'
}

function highlightSql(sql: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const re = new RegExp(TOKEN_RE.source, 'g')
  let m: RegExpExecArray | null
  let key = 0
  while ((m = re.exec(sql)) !== null) {
    const cls = classifyToken(m[0])
    nodes.push(cls ? <span key={key++} className={cls}>{m[0]}</span> : m[0])
  }
  return nodes
}

// SQL 卡片：深色等宽底 + 浅色关键字高亮 + 右上角复制 + 默认折叠
export default function SqlCard({ sql }: { sql: string }) {
  const [expanded, setExpanded] = useState(false)
  const { message } = App.useApp()

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(sql)
      message.success('SQL 已复制')
    } catch {
      message.error('复制失败，请手动复制')
    }
  }

  return (
    <div className="sql-card">
      <div className="sql-card__head">
        <button
          type="button"
          className="sql-card__toggle"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          {expanded ? <DownOutlined /> : <RightOutlined />}
          <span>SQL</span>
        </button>
        <button type="button" className="sql-card__copy" onClick={copy} aria-label="复制 SQL">
          <CopyOutlined /> 复制
        </button>
      </div>
      {expanded && <pre className="sql-card__code">{highlightSql(sql)}</pre>}
    </div>
  )
}
