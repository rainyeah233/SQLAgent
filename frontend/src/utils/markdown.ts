// Markdown 文本处理工具：把后端回答里的 chartconfig 围栏剥离掉（图表已由 ChartView 单独渲染）
// 同时兼容围栏已闭合与流式/中断时尚未闭合两种情况
export function stripChartConfig(content: string): string {
  return content.replace(/```chartconfig[\s\S]*?(?:```|$)/g, '')
}
