import { lazy, Suspense } from 'react'
import { App as AntdApp, ConfigProvider, Spin } from 'antd'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import AppHeader from './components/AppHeader'
import ErrorBoundary from './components/ErrorBoundary'
import ChatPage from './pages/ChatPage'
import { appTheme } from './theme'

// 对话页是首屏主页面，保持静态引入；管理页与 404 按路由懒加载，减小首屏包体
const TrainingPage = lazy(() => import('./pages/TrainingPage'))
const SchemaPage = lazy(() => import('./pages/SchemaPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

// 顶栏 + 路由出口，整体包在错误边界里：任一页面渲染抛错都不至于整页白屏
function AppShell() {
  const location = useLocation()
  return (
    <div className="app-shell">
      <ErrorBoundary resetKey={location.pathname}>
        <AppHeader />
        <main className="app-main">
          <Suspense
            fallback={
              <div className="page-loading">
                <Spin size="small" />
                <span>页面加载中…</span>
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<ChatPage />} />
              <Route path="/training" element={<TrainingPage />} />
              <Route path="/schema" element={<SchemaPage />} />
              <Route path="/404" element={<NotFoundPage />} />
              <Route path="*" element={<Navigate to="/404" replace />} />
            </Routes>
          </Suspense>
        </main>
      </ErrorBoundary>
    </div>
  )
}

// 应用根组件：主题 + 顶部导航 + 路由出口
export default function App() {
  return (
    <ConfigProvider theme={appTheme} button={{ autoInsertSpace: false }}>
      <AntdApp>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AntdApp>
    </ConfigProvider>
  )
}
