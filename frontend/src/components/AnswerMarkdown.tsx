import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { stripChartConfig } from '../utils/markdown'

// 分析结论：react-markdown + GFM 渲染三节报告；chartconfig 围栏先剥离再渲染
export default function AnswerMarkdown({ content }: { content: string }) {
  return (
    <div className="answer-markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{stripChartConfig(content)}</ReactMarkdown>
    </div>
  )
}
