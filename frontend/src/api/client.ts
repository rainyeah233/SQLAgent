import { ApiError, apiErrorFromResponse } from './errors'

/**
 * 统一请求层：所有接口请求经此封装，页面/组件不直接 fetch。
 * - request：REST（GET/POST/DELETE），非 2xx 抛 ApiError。
 * - streamSse：SSE 流式解析（fetch + ReadableStream，禁用 EventSource）。
 */

export type RequestOptions = RequestInit & { timeoutMs?: number }

const DEFAULT_TIMEOUT_MS = 30_000

/** REST 请求，返回已解析的 JSON；非 2xx 抛 ApiError，超时抛 AbortError */
export async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers, ...rest } = init
  const controller = new AbortController()
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : undefined
  try {
    const res = await fetch(path, {
      ...rest,
      headers: { 'Content-Type': 'application/json', ...headers },
      signal: controller.signal,
    })
    if (!res.ok) throw await apiErrorFromResponse(res)
    return (await res.json()) as T
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * SSE 流式解析（异步生成器）。
 * 后端 sse-starlette 以 \r\n 分隔：帧形如 "event: <type>\r\ndata: <json>\r\n\r\n"，
 * 并每 15s 发一条 ": ping - ..." 注释心跳帧（无 data 行，被忽略）。
 * 逐帧收集 data: 行（前缀后单个空格可省），拼接后 JSON.parse 作为事件对象 yield。
 * 传入的外部 signal（如「停止生成」按钮）abort 时，reader.read() 抛 AbortError 向上传播。
 */
export async function* streamSse<T>(
  path: string,
  init: RequestOptions = {},
): AsyncGenerator<T> {
  const { timeoutMs = 0, signal: outer, headers, body, ...rest } = init
  const controller = new AbortController()
  const onOuterAbort = (): void => controller.abort(outer?.reason)
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    if (outer) {
      if (outer.aborted) controller.abort(outer.reason)
      else outer.addEventListener('abort', onOuterAbort, { once: true })
    }
    if (timeoutMs > 0) timer = setTimeout(() => controller.abort(), timeoutMs)

    const res = await fetch(path, {
      ...rest,
      method: 'POST',
      headers: { Accept: 'text/event-stream', 'Content-Type': 'application/json', ...headers },
      body,
      signal: controller.signal,
    })
    if (!res.ok) throw await apiErrorFromResponse(res)
    if (!res.body) throw new ApiError(res.status, 'http_error', '服务器未返回可读流')

    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        // stream: true 让 TextDecoder 正确处理跨 chunk 的 UTF-8 多字节字符
        buffer += decoder.decode(value, { stream: true })
        let sep = buffer.indexOf('\r\n\r\n')
        while (sep !== -1) {
          const frame = buffer.slice(0, sep)
          buffer = buffer.slice(sep + 4)
          yield* parseSseFrame<T>(frame)
          sep = buffer.indexOf('\r\n\r\n')
        }
      }
      // 流结束：冲刷 decoder 并处理可能残留的最后一帧
      buffer += decoder.decode()
      yield* parseSseFrame<T>(buffer)
    } finally {
      reader.releaseLock()
    }
  } finally {
    if (timer) clearTimeout(timer)
    outer?.removeEventListener('abort', onOuterAbort)
  }
}

/** 解析一帧 SSE：收集 data: 行并 JSON.parse；无 data 行（ping/注释）返回空数组 */
function parseSseFrame<T>(frame: string): T[] {
  const lines = frame.split(/\r\n|\n|\r/)
  const dataLines: string[] = []
  for (const line of lines) {
    if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''))
  }
  if (dataLines.length === 0) return []
  const data = dataLines.join('\n')
  try {
    return [JSON.parse(data) as T]
  } catch (err) {
    console.warn('[SSE] 忽略无法解析的帧：', data, err)
    return []
  }
}
