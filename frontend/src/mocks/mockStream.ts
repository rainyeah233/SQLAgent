/**
 * 模拟流式对话：按场景脚本逐条产出与真实后端同构的 SseEvent（带延迟、可被 AbortSignal 中断）。
 * 只在模拟查询模式开启时由 src/api/chat.ts 动态加载，生产构建不包含。
 */
import type { ChatRequest, SseEvent } from '../types/api'
import { MOCK_SCENARIOS } from './scenarios'
import type { MockScenario } from './scenarios'

/** 按提问文本匹配场景；未匹配到（自由输入）时走默认的「完整流程」 */
export function pickMockScenario(question: string): MockScenario {
  const q = question.trim()
  return MOCK_SCENARIOS.find((s) => s.question === q) ?? MOCK_SCENARIOS[0]
}

function abortError(): DOMException {
  return new DOMException('用户已停止生成', 'AbortError')
}

/** 可被 AbortSignal 打断的等待：用户点「停止」时抛 AbortError，与真实 fetch 流中断的表现一致 */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError())
      return
    }
    const onAbort = (): void => {
      window.clearTimeout(timer)
      reject(abortError())
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** 模拟流式对话：逐条产出事件，延迟与中断行为对齐真实 SSE 消费方 */
export async function* streamMockChat(
  req: ChatRequest,
  opts: { signal?: AbortSignal } = {},
): AsyncGenerator<SseEvent> {
  const scenario = pickMockScenario(req.question)
  for (const step of scenario.build()) {
    await sleep(step.delayMs, opts.signal)
    yield step.event
  }
}
