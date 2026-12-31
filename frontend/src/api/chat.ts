import { request, streamSse } from './client'
import type { ChatRequest, ChatResponse, SseEvent } from '../types/api'
import { readMockMode } from '../mocks/mode'

/**
 * 对话接口封装（契约 §3）。
 * - chat：非流式，一次性返回（脚本/联调用）。
 * - streamChat：流式，返回 SSE 事件异步迭代器（聊天页用这个）。
 */

export function chat(req: ChatRequest): Promise<ChatResponse> {
  return request<ChatResponse>('/api/chat', {
    method: 'POST',
    body: JSON.stringify(req),
  })
}

/** 模拟查询分支：动态加载 mock 模块，事件由本地脚本生成，不发起网络请求 */
async function* streamMock(
  req: ChatRequest,
  opts: { signal?: AbortSignal },
): AsyncGenerator<SseEvent> {
  const { streamMockChat } = await import('../mocks/mockStream')
  yield* streamMockChat(req, opts)
}

/** 流式对话：opts.signal 用于「停止生成」（abort 时迭代抛 AbortError） */
export function streamChat(
  req: ChatRequest,
  opts: { signal?: AbortSignal } = {},
): AsyncGenerator<SseEvent> {
  // 模拟查询模式（仅开发环境可用）：生产构建未设置 VITE_USE_MOCK=true 时条件为常量 false，此分支与 mock 模块一并被移除
  if ((import.meta.env.VITE_USE_MOCK === 'true' || import.meta.env.DEV) && readMockMode()) {
    return streamMock(req, opts)
  }
  return streamSse<SseEvent>('/api/chat/stream', {
    method: 'POST',
    body: JSON.stringify(req),
    signal: opts.signal,
  })
}
