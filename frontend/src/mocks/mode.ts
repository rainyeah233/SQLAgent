/**
 * 模拟查询开关（纯前端）：默认关闭 = 真实查询。
 * - 开发环境始终可用；生产构建只有显式设置 VITE_USE_MOCK=true 才会包含 mock 代码。
 * - 开关状态存 localStorage，刷新后保持。
 */
const STORAGE_KEY = 'sqlagent.mock'

/** 是否允许使用模拟查询：生产构建未开启 VITE_USE_MOCK 时为常量 false，mock 代码随之被摇树移除 */
export const MOCK_AVAILABLE = import.meta.env.VITE_USE_MOCK === 'true' || import.meta.env.DEV

/** 读取当前是否处于模拟查询模式（默认 false） */
export function readMockMode(): boolean {
  if (!MOCK_AVAILABLE) return false
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

/** 当前是否正在使用模拟查询（可用且开关开启） */
export function isMockActive(): boolean {
  return MOCK_AVAILABLE && readMockMode()
}

/** 写入模拟查询开关状态 */
export function writeMockMode(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(STORAGE_KEY, '1')
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 隐私模式 / 配额满：忽略，本次会话内由调用方 state 保持生效
  }
}
