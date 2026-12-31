import { ConversationStreamEventSchema } from '@knowledge-rag/contracts'
import type { ConversationStreamEvent } from '@knowledge-rag/contracts'

export interface ParsedSseBlock {
  event: string
  data: string
}

/**
 * 解析一个 SSE 数据块。
 *
 * 后端写入格式为 `event: xxx\ndata: {...}\n\n`，
 * 心跳为以冒号开头的注释行（`: keep-alive`），需要忽略。
 */
export function parseSseBlock(block: string): ParsedSseBlock | null {
  let eventName = 'message'

  const dataLines: string[] = []

  for (const line of block.split('\n')) {
    if (line.startsWith(':')) {
      continue
    }

    if (line.startsWith('event:')) {
      eventName = line.slice('event:'.length).trim()
      continue
    }

    if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).replace(/^ /, ''))
    }
  }

  if (dataLines.length === 0) {
    return null
  }

  return {
    event: eventName,
    data: dataLines.join('\n'),
  }
}

/**
 * 校验并转换 SSE 事件。
 *
 * 无法识别的事件直接忽略，避免后端新增事件类型导致前端崩溃。
 */
export function parseStreamEvent(block: ParsedSseBlock): ConversationStreamEvent | null {
  let payload: unknown

  try {
    payload = JSON.parse(block.data)
  } catch {
    return null
  }

  const parsed = ConversationStreamEventSchema.safeParse(payload)

  return parsed.success ? parsed.data : null
}
