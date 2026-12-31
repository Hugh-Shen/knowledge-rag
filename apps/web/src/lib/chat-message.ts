import { AssistantStructuredContentSchema } from '@knowledge-rag/contracts'
import type { AssistantStructuredContent, GeneratedAnswerStatus, MessageStatus } from '@knowledge-rag/contracts'

export type StatusVariant = 'default' | 'secondary' | 'destructive' | 'outline' | 'warning'

export interface AnswerStatusMeta {
  label: string
  variant: StatusVariant
  description: string
}

const ANSWER_STATUS_META: Record<GeneratedAnswerStatus, AnswerStatusMeta> = {
  answered: {
    label: '已答复',
    variant: 'secondary',
    description: '',
  },
  insufficient_evidence: {
    label: '证据不足',
    variant: 'warning',
    description: '检索到的证据不足以支撑确定性的回答，请补充资料或调整提问。',
  },
  conflicting_evidence: {
    label: '证据冲突',
    variant: 'warning',
    description: '不同来源的文档存在冲突，回答已标注版本差异，请人工确认。',
  },
  clarification_required: {
    label: '需要澄清',
    variant: 'outline',
    description: '当前问题信息不足，需要补充后才能给出可靠回答。',
  },
}

export function getAnswerStatusMeta(status: GeneratedAnswerStatus): AnswerStatusMeta {
  return ANSWER_STATUS_META[status]
}

const MESSAGE_STATUS_META: Record<MessageStatus, AnswerStatusMeta | null> = {
  PENDING: { label: '排队中', variant: 'outline', description: '正在准备生成。' },
  STREAMING: { label: '生成中', variant: 'outline', description: '模型正在生成回答。' },
  COMPLETED: null,
  FAILED: { label: '生成失败', variant: 'destructive', description: '本次生成失败，可重新发送该问题。' },
  INTERRUPTED: { label: '已停止', variant: 'outline', description: '生成被中断，回答可能不完整。' },
}

export function getMessageStatusMeta(status: MessageStatus): AnswerStatusMeta | null {
  return MESSAGE_STATUS_META[status]
}

/**
 * 解析 Assistant Message 的 structuredContent。
 *
 * 历史数据可能不是最新结构，解析失败时返回 null，由调用方降级为纯文本展示。
 */
export function parseAssistantStructuredContent(
  value: unknown,
): AssistantStructuredContent | null {
  const parsed = AssistantStructuredContentSchema.safeParse(value)

  return parsed.success ? parsed.data : null
}
