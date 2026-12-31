import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Vite 配置：5173 端口 + /api 与 /health 代理到后端（目标取 VITE_API_BASE_URL）
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  const target = env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8001'
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true },
        '/health': { target, changeOrigin: true },
      },
    },
    build: {
      // echarts 已单独成块（约 187 kB gzip）且按需注册了图表与组件，放宽提示阈值避免噪音
      chunkSizeWarningLimit: 600,
      rollupOptions: {
        output: {
          // 把体积大的第三方库拆成独立 chunk，利于浏览器缓存与并行加载
          manualChunks(id) {
            const p = id.replace(/\\/g, '/')
            if (!p.includes('node_modules')) return undefined
            if (p.includes('/echarts/') || p.includes('/zrender/')) return 'echarts'
            if (
              p.includes('/react-markdown/') ||
              p.includes('/remark-') ||
              p.includes('/micromark') ||
              p.includes('/mdast-') ||
              p.includes('/unified/') ||
              p.includes('/unist-') ||
              p.includes('/hast-') ||
              p.includes('/vfile')
            ) {
              return 'markdown'
            }
            if (
              p.includes('/react/') ||
              p.includes('/react-dom/') ||
              p.includes('/scheduler/') ||
              p.includes('/react-router')
            ) {
              return 'react'
            }
            return undefined
          },
        },
      },
    },
  }
})
