import { useState } from 'react'
import type { StepInfo } from '../types/chat'

// 步骤时间线：竖向轨道 + 状态点，展示工具步骤实时状态，详情可展开。
// 自绘（不用 antd Timeline）：antd v6 的 Timeline 已重构为 Steps 底座，
// 并对每条 item 强制 status=finish + type=dot，无法按步骤区分 running/completed/failed，
// 故用纯 CSS 列表实现「运行中=蓝+脉冲 / 完成=绿 / 失败=红」的语义化状态。
export default function StepTimeline({ steps }: { steps: StepInfo[] }) {
  if (steps.length === 0) return null
  return (
    <ol className="step-timeline">
      {steps.map((step, i) => (
        <StepItem key={step.step_id} step={step} isLast={i === steps.length - 1} />
      ))}
    </ol>
  )
}

function StepItem({ step, isLast }: { step: StepInfo; isLast: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const hasDetail = step.detail.trim().length > 0
  return (
    <li className={`step-item${isLast ? ' step-item--last' : ''}`}>
      <span className={`step-dot step-dot--${step.status}`} aria-hidden="true" />
      <div className="step-item__body">
        <div className="step-item__head">
          <span className="step-item__label">{step.label}</span>
          <span className={`step-item__status step-item__status--${step.status}`}>
            {statusText(step.status)}
          </span>
          {step.duration_ms != null && (
            <span className="step-item__duration">{formatDuration(step.duration_ms)}</span>
          )}
          {hasDetail && (
            <button
              type="button"
              className="step-item__toggle"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
            >
              {expanded ? '收起' : '详情'}
            </button>
          )}
        </div>
        {expanded && hasDetail && <pre className="step-item__detail">{step.detail}</pre>}
      </div>
    </li>
  )
}

function statusText(status: StepInfo['status']): string {
  if (status === 'running') return '进行中'
  if (status === 'completed') return '完成'
  return '失败'
}

function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`
}
