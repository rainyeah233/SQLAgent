import type { ApiErrorBody } from '../types/api'

/**
 * 统一的 API 错误。client 层在非 2xx 时抛出；message 是给用户看的说明，
 * detail（若存在）可折叠展示，如 422 校验错误的字段级明细。
 */
export class ApiError extends Error {
  /** HTTP 状态码 */
  readonly status: number
  /** 业务错误码（契约 §1，如 invalid_sql / llm_timeout） */
  readonly code: string
  /** 可选明细，仅部分错误携带 */
  readonly detail?: string

  constructor(status: number, code: string, message: string, detail?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.detail = detail
  }
}

/** 收窄：判断 unknown 是否为契约 §1 的统一错误体 */
function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return typeof record.code === 'string' && typeof record.message === 'string'
}

/** 把非 2xx 响应解析为 ApiError；响应体不是 JSON 或字段缺失时退回 http_error 兜底 */
export async function apiErrorFromResponse(res: Response): Promise<ApiError> {
  let body: unknown = null
  try {
    body = await res.json()
  } catch {
    // 响应体不是 JSON（极少见），走下方兜底
  }
  if (isApiErrorBody(body)) {
    return new ApiError(res.status, body.code, body.message, body.detail)
  }
  const fallback = res.statusText
    ? `请求失败（${res.statusText}）`
    : `请求失败（HTTP ${res.status}）`
  return new ApiError(res.status, 'http_error', fallback)
}
