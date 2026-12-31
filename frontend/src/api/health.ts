import { request } from './client'
import type { HealthResponse } from '../types/health'

// 后端健康检查接口封装（契约 §2.1），探活专用、短超时
export function fetchHealth(timeoutMs = 4000): Promise<HealthResponse> {
  return request<HealthResponse>('/health', { timeoutMs })
}
