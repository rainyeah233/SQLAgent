import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Button, Result } from 'antd'

type Props = {
  children: ReactNode
  /** 路由变化时复位错误状态，用户可继续使用其它页面 */
  resetKey?: string
}
type State = { error: Error | null }

// 全局错误边界：捕获组件树渲染期抛出的异常，展示可读兜底页而不是整页白屏
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // 控制台保留堆栈便于定位；生产环境可在此接入错误上报
    console.error('[ErrorBoundary] 渲染异常：', error, info.componentStack)
  }

  componentDidUpdate(prevProps: Props): void {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null })
    }
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children
    return (
      <div className="error-boundary" role="alert">
        <Result
          status="error"
          title="页面出错了"
          subTitle="界面在渲染时遇到异常。可以重试，或重新加载页面；已保存在本地的会话记录不受影响。"
          extra={[
            <Button key="retry" type="primary" onClick={() => this.setState({ error: null })}>
              重试
            </Button>,
            <Button key="reload" onClick={() => window.location.reload()}>
              重新加载页面
            </Button>,
          ]}
        />
      </div>
    )
  }
}
