import { Table, Tag } from 'antd'
import type { TableProps } from 'antd'
import type { ColumnInfo, TableInfo } from '../types/api'

// 键值中文标签：PRI=主键、MUL=索引、空串=无
function renderKey(key: string) {
  if (key === 'PRI') return <Tag color="blue">主键</Tag>
  if (key === 'MUL') return <Tag>索引</Tag>
  return '—'
}

// 默认值：null/undefined 显示空，其余转字符串（契约 §5）
function renderDefault(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

// 表结构字段表：字段名 / 类型 / 可空 / 键 / 默认值 / 注释
export default function TableColumns({ table }: { table: TableInfo }) {
  const columns: TableProps<ColumnInfo>['columns'] = [
    { title: '字段名', dataIndex: 'name', key: 'name', className: 'mono', width: 180 },
    { title: '类型', dataIndex: 'type', key: 'type', className: 'mono', width: 140 },
    {
      title: '可空',
      dataIndex: 'nullable',
      key: 'nullable',
      width: 72,
      render: (v: boolean) => (v ? '是' : '否'),
    },
    {
      title: '键',
      dataIndex: 'key',
      key: 'key',
      width: 90,
      render: (v: string) => renderKey(v),
    },
    {
      title: '默认值',
      dataIndex: 'default',
      key: 'default',
      className: 'mono',
      width: 140,
      render: (v: unknown) => renderDefault(v),
    },
    {
      title: '注释',
      dataIndex: 'comment',
      key: 'comment',
      render: (v: string) => v || '—',
    },
  ]

  return (
    <Table<ColumnInfo>
      columns={columns}
      dataSource={table.columns}
      rowKey="name"
      size="small"
      pagination={false}
      scroll={{ x: 'max-content' }}
    />
  )
}
