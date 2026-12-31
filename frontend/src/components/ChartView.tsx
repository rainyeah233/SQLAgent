import { useEffect, useMemo, useRef } from 'react'
import { Button } from 'antd'
import { DownloadOutlined } from '@ant-design/icons'
import * as echarts from 'echarts/core'
import { BarChart, LineChart, PieChart, ScatterChart } from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { EChartsOption } from 'echarts'
import type { ChartConfig } from '../types/api'

// 只注册用到的图表与组件，保持打包体积可控（不引整包 echarts）
echarts.use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  CanvasRenderer,
])

// 主色系配色（沿用单一蓝 + 低饱和扩展，避免默认高饱和多色）
const CHART_COLORS = ['#2D6CDF', '#16A34A', '#D97706', '#7C3AED', '#0EA5E9', '#0891B2', '#CA8A04', '#64748B']

type ChartType = 'bar' | 'line' | 'pie' | 'scatter'

function isChartType(v: unknown): v is ChartType {
  return v === 'bar' || v === 'line' || v === 'pie' || v === 'scatter'
}

function toNumber(v: unknown): number {
  return typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : 0
}

function toStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
}

// 后端配置里图表标题在 options.plugins.title.text（Chart.js 风格），抽出来放到卡片头部展示
function extractTitle(options: Record<string, unknown> | undefined): string {
  if (!options) return ''
  const plugins = options.plugins
  if (typeof plugins !== 'object' || plugins === null) return ''
  const title = (plugins as Record<string, unknown>).title
  if (typeof title !== 'object' || title === null) return ''
  const text = (title as Record<string, unknown>).text
  return typeof text === 'string' ? text : ''
}

// 把后端 chart 事件的 Chart.js 风格 config 转成 ECharts option（数据体 labels+datasets）
function toEChartsOption(config: ChartConfig): EChartsOption {
  const type: ChartType = isChartType(config.type) ? config.type : 'bar'
  const data = config.data ?? {}
  const labels = toStringArray(data.labels)
  const rawDatasets = Array.isArray(data.datasets) ? data.datasets : []
  const datasets = rawDatasets.map((d) => {
    const rec = (typeof d === 'object' && d !== null ? d : {}) as Record<string, unknown>
    const label = typeof rec.label === 'string' ? rec.label : ''
    const values = Array.isArray(rec.data) ? rec.data.map(toNumber) : []
    return { label, data: values }
  })

  const base: EChartsOption = {
    color: CHART_COLORS,
    tooltip: { trigger: type === 'pie' ? 'item' : 'axis', confine: true },
    legend:
      datasets.length > 1
        ? { bottom: 0, icon: 'roundRect', itemWidth: 14, itemHeight: 8 }
        : undefined,
  }

  if (type === 'pie') {
    return {
      ...base,
      series: [
        {
          type: 'pie',
          radius: ['42%', '68%'],
          center: ['50%', '48%'],
          data: labels.map((l, i) => ({ name: l, value: datasets[0]?.data[i] ?? 0 })),
          label: { color: '#6E7681' },
          itemStyle: { borderColor: '#FFFFFF', borderWidth: 1 },
        },
      ],
    }
  }

  if (type === 'scatter') {
    const axis = { type: 'value' as const, splitLine: { lineStyle: { color: '#EEF0F3' } } }
    const series =
      datasets.length >= 2
        ? [
            {
              type: 'scatter' as const,
              name: `${datasets[0].label} / ${datasets[1].label}`,
              data: datasets[0].data.map((x, i) => [x, datasets[1].data[i] ?? 0] as [number, number]),
            },
          ]
        : datasets.map((d) => ({
            type: 'scatter' as const,
            name: d.label,
            data: d.data.map((v, i) => [Number(labels[i]) || i, v] as [number, number]),
          }))
    return {
      ...base,
      grid: { left: 8, right: 16, top: 16, bottom: datasets.length > 1 ? 32 : 8, containLabel: true },
      xAxis: axis,
      yAxis: axis,
      series,
    }
  }

  // bar / line 共用的类目轴
  return {
    ...base,
    grid: { left: 8, right: 16, top: 16, bottom: datasets.length > 1 ? 32 : 8, containLabel: true },
    xAxis: {
      type: 'category',
      data: labels,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#E4E7EC' } },
      axisLabel: { color: '#6E7681', rotate: labels.length > 8 ? 30 : 0 },
    },
    yAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: '#EEF0F3' } },
      axisLabel: { color: '#6E7681' },
    },
    series: datasets.map((d) =>
      type === 'line'
        ? { type: 'line', name: d.label, data: d.data, smooth: true, showSymbol: false, lineStyle: { width: 2 }, areaStyle: { opacity: 0.1 } }
        : { type: 'bar', name: d.label, data: d.data, barMaxWidth: 36 },
    ),
  }
}

// 配置里是否有可绘制的数据（无数据时不渲染空白画布，给可读提示）
function hasChartData(config: ChartConfig): boolean {
  const labels = config.data?.labels
  const datasets = config.data?.datasets
  const hasLabels = Array.isArray(labels) && labels.length > 0
  const hasValues =
    Array.isArray(datasets) &&
    datasets.some((d) => Array.isArray(d.data) && d.data.length > 0)
  return hasLabels && hasValues
}

// 把后端配置转成 ECharts option 时的安全包装：配置异常返回 null 而不是抛错
function safeBuildOption(config: ChartConfig): EChartsOption | null {
  try {
    return toEChartsOption(config)
  } catch {
    return null
  }
}

// 图表组件：卡片头部（标题 + 保存图片）+ ECharts 画布；随容器尺寸自适应
export default function ChartView({ config }: { config: ChartConfig }) {
  const ref = useRef<HTMLDivElement>(null)
  const chartRef = useRef<ReturnType<typeof echarts.init> | null>(null)
  const drawable = hasChartData(config)
  const option = useMemo(() => (drawable ? safeBuildOption(config) : null), [config, drawable])
  const title = extractTitle(config.options).trim() || '图表'

  useEffect(() => {
    const el = ref.current
    if (!el || !option) return
    // 复位上一次渲染失败时留下的就地提示
    el.textContent = ''
    el.classList.remove('chart-view--empty')
    let chart: ReturnType<typeof echarts.init> | null = null
    let ro: ResizeObserver | null = null
    try {
      chart = echarts.init(el)
      chart.setOption(option)
      chartRef.current = chart
      ro = new ResizeObserver(() => chart?.resize())
      ro.observe(el)
    } catch {
      // 渲染期异常（极少见，如画布不可用）：销毁实例并就地给出可读提示，不让页面崩溃
      chart?.dispose()
      chartRef.current = null
      el.textContent = '图表渲染失败，配置可能不受支持'
      el.classList.add('chart-view--empty')
    }
    return () => {
      ro?.disconnect()
      chart?.dispose()
      if (chartRef.current === chart) chartRef.current = null
    }
  }, [option])

  // 把当前图表导出为 2 倍分辨率 PNG（白底，便于贴进文档）
  const handleSaveImage = (): void => {
    const chart = chartRef.current
    if (!chart) return
    const url = chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#FFFFFF' })
    const link = document.createElement('a')
    link.href = url
    link.download = `${title.replace(/[\\/:*?"<>|]/g, '_')}.png`
    link.click()
  }

  return (
    <div className="chart-card">
      <div className="chart-card__head">
        <span className="chart-card__title" title={title}>
          {title}
        </span>
        <Button
          size="small"
          type="text"
          icon={<DownloadOutlined />}
          onClick={handleSaveImage}
          disabled={!drawable || !option}
          aria-label={`保存图片：${title}`}
        >
          保存图片
        </Button>
      </div>
      {!drawable ? (
        <div className="chart-view chart-view--empty">图表配置缺少可绘制的数据</div>
      ) : !option ? (
        <div className="chart-view chart-view--empty">图表配置无法解析，暂不能绘制</div>
      ) : (
        <div ref={ref} className="chart-view" />
      )}
    </div>
  )
}
