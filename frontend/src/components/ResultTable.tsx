import { Empty, Table } from 'antd'
import type { TableProps } from 'antd'
import type { CellValue } from '../types/api'

// 一行数据：antd Table 需要唯一 key（__key），列值用 c0/c1... 索引键存储
type Row = { __key: number } & Record<string, CellValue>

function isNumericColumn(values: CellValue[]): boolean {
  const present = values.filter((v) => v !== null)
  return (
    present.length > 0 &&
    present.every(
      (v) =>
        typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))),
    )
  )
}

function compareCells(a: CellValue, b: CellValue): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  const na = typeof a === 'number' ? a : Number(a)
  const nb = typeof b === 'number' ? b : Number(b)
  const bothNumeric = !Number.isNaN(na) && !Number.isNaN(nb)
  if (bothNumeric) return na - nb
  return String(a).localeCompare(String(b), 'zh-Hans-CN')
}

// 结果表格：紧凑行高、表头浅灰、数字右对齐 + tabular-nums、横向滚动、列排序、行数统计
export default function ResultTable({
  columns,
  rows,
  truncated,
}: {
  columns: string[]
  rows: CellValue[][]
  truncated: boolean
}) {
  // 没有列定义：后端返回了空结果集，给引导式空态而不是空表格
  if (columns.length === 0) {
    return (
      <div className="result-table">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="查询已执行，但没有返回任何列。可以换个问法，或缩小筛选范围后重试。"
        />
      </div>
    )
  }

  const numericFlags = columns.map((_, c) => isNumericColumn(rows.map((r) => r[c])))
  const tableColumns: TableProps<Row>['columns'] = columns.map((name, c) => ({
    title: name,
    key: `c${c}`,
    dataIndex: `c${c}`,
    align: numericFlags[c] ? 'right' : 'left',
    className: numericFlags[c] ? 'cell-num' : undefined,
    sorter: (a: Row, b: Row) => compareCells(a[`c${c}`], b[`c${c}`]),
    ellipsis: true,
  }))

  const dataSource: Row[] = rows.map((row, i) => {
    const rec: Record<string, CellValue> = {}
    row.forEach((v, c) => {
      rec[`c${c}`] = v
    })
    return { __key: i, ...rec }
  })

  return (
    <div className="result-table">
      <div className="result-table__meta">
        共 {rows.length} 行{truncated ? '（已截断，最多显示 200 行）' : ''}
      </div>
      <Table<Row>
        columns={tableColumns}
        dataSource={dataSource}
        rowKey="__key"
        size="small"
        pagination={false}
        scroll={{ x: 'max-content' }}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="查询成功，但没有符合条件的记录"
            />
          ),
        }}
      />
    </div>
  )
}
