import { useState } from 'react'
import { Form, Input, Modal, Radio } from 'antd'
import type { TrainingType } from '../types/api'

// 类型选项：与后端 TrainingType 枚举一一对应（ddl / doc / sql）
const TYPE_OPTIONS: { value: TrainingType; label: string }[] = [
  { value: 'ddl', label: 'DDL' },
  { value: 'doc', label: '业务文档' },
  { value: 'sql', label: 'SQL 示例' },
]

// sql 表单校验结果：问题 + SQL 两个必填输入
type SqlFormValues = { question: string; sql: string }
// doc / ddl 表单校验结果：单一内容输入
type TextFormValues = { text: string }

// 新增训练数据表单：类型 + 内容；sql 类改为「问题 + SQL」，提交前拼约定格式「问题：…\nSQL：…」
// 注：由父组件在打开时条件挂载，每次打开都是全新实例，类型默认值 = 当前 Tab
export default function TrainingForm({
  defaultType,
  submitting,
  onCancel,
  onSubmit,
}: {
  defaultType: TrainingType
  submitting: boolean
  onCancel: () => void
  onSubmit: (type: TrainingType, text: string) => void
}) {
  const [form] = Form.useForm()
  const [type, setType] = useState<TrainingType>(defaultType)

  // SQL 示例最终提交的 text 是「问题：…\nSQL：…」，合计须 ≤ 5000 字（与契约一致）
  const validateSqlTotal = (_: unknown, value: unknown): Promise<void> => {
    if (typeof value !== 'string') return Promise.resolve()
    const question = form.getFieldValue('question')
    const q = typeof question === 'string' ? question : ''
    const combined = `问题：${q.trim()}\nSQL：${value.trim()}`
    if (combined.length > 5000) {
      return Promise.reject(new Error('问题与 SQL 合计最多 5000 字'))
    }
    return Promise.resolve()
  }

  const handleOk = async (): Promise<void> => {
    try {
      if (type === 'sql') {
        const values = (await form.validateFields(['question', 'sql'])) as SqlFormValues
        onSubmit(type, `问题：${values.question.trim()}\nSQL：${values.sql.trim()}`)
      } else {
        const values = (await form.validateFields(['text'])) as TextFormValues
        onSubmit(type, values.text.trim())
      }
    } catch {
      // 必填校验失败：错误提示已由 Form 展示，这里吞掉 rejection 避免未处理的 Promise
    }
  }

  return (
    <Modal
      open
      title="新增训练数据"
      okText="提交"
      cancelText="取消"
      confirmLoading={submitting}
      onOk={handleOk}
      onCancel={onCancel}
      width={640}
    >
      <Form form={form} layout="vertical" requiredMark={false}>
        <Form.Item label="类型">
          <Radio.Group
            options={TYPE_OPTIONS}
            value={type}
            onChange={(e) => setType(e.target.value as TrainingType)}
          />
        </Form.Item>

        {type === 'sql' ? (
          <>
            <Form.Item
              name="question"
              label="问题"
              rules={[
                { required: true, whitespace: true, message: '请输入问题' },
                { max: 500, message: '问题最多 500 字' },
              ]}
            >
              <Input
                placeholder="例如：各品牌的销量排名和 GMV 是多少？"
                maxLength={500}
                showCount
              />
            </Form.Item>
            <Form.Item
              name="sql"
              label="SQL"
              rules={[
                { required: true, whitespace: true, message: '请输入 SQL' },
                { validator: validateSqlTotal },
              ]}
            >
              <Input.TextArea
                className="mono"
                rows={7}
                placeholder="SELECT ..."
                maxLength={5000}
                showCount
              />
            </Form.Item>
          </>
        ) : (
          <Form.Item
            name="text"
            label="内容"
            rules={[
              { required: true, whitespace: true, message: '请输入内容' },
              { max: 5000, message: '最多 5000 字' },
            ]}
          >
            <Input.TextArea
              className="mono"
              rows={9}
              maxLength={5000}
              showCount
              placeholder={type === 'ddl' ? 'CREATE TABLE ...' : '表名 / 描述 / 字段说明 ...'}
            />
          </Form.Item>
        )}
      </Form>
    </Modal>
  )
}
