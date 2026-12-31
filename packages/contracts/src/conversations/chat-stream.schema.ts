import { z } from 'zod';

import {
  GenerationRunSchema,
  MessageSchema,
} from './conversation.schema.js';

/**
 * 生成结果状态。
 *
 * 与 rag-core 的 GenerationStatus 保持一致。
 */
export const GeneratedAnswerStatusSchema = z.enum([
  'answered',
  'insufficient_evidence',
  'conflicting_evidence',
  'clarification_required',
]);

export type GeneratedAnswerStatus = z.infer<
  typeof GeneratedAnswerStatusSchema
>;

/**
 * 回答分段。
 *
 * evidenceIds 是后端映射后的稳定 Evidence ID。
 */
export const AnswerSegmentSchema = z.object({
  content: z.string(),
  evidenceIds: z.array(z.string()),
});

export type AnswerSegment = z.infer<typeof AnswerSegmentSchema>;

/**
 * 结构化回答。
 */
export const GeneratedAnswerSchema = z.object({
  status: GeneratedAnswerStatusSchema,
  segments: z.array(AnswerSegmentSchema),
  uncertainties: z.array(z.string()),
  clarificationQuestion: z.string().nullable(),
});

export type GeneratedAnswer = z.infer<
  typeof GeneratedAnswerSchema
>;

export const CitationSourceRangeSchema = z.object({
  chunkId: z.string(),
  startIndex: z.number().int(),
  endIndex: z.number().int(),
});

export type CitationSourceRange = z.infer<
  typeof CitationSourceRangeSchema
>;

/**
 * 引用来源。
 *
 * 文件名、版本、页码和文本区间全部由后端 SourceMappingService
 * 映射并完成权限校验，前端不自行拼接文档链接。
 */
export const GenerationCitationSchema = z.object({
  evidenceId: z.string().min(1),

  documentId: z.string().min(1),
  documentName: z.string(),

  documentVersionId: z.string().min(1),
  versionNumber: z.number().int(),
  versionLabel: z.string().nullable(),

  chunkIds: z.array(z.string()),
  pageNumbers: z.array(z.number().int()),

  sourceRanges: z.array(CitationSourceRangeSchema),
});

export type GenerationCitation = z.infer<
  typeof GenerationCitationSchema
>;

export const GenerationTokenUsageSchema = z.object({
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  totalTokens: z.number().int(),
});

export type GenerationTokenUsage = z.infer<
  typeof GenerationTokenUsageSchema
>;

/**
 * Assistant Message structuredContent 的结构。
 *
 * 前端渲染最终答案与引用的权威来源：
 * 无论流式生成还是幂等重放，answer.completed 都携带该字段。
 */
export const AssistantStructuredContentSchema = z.object({
  answer: GeneratedAnswerSchema,
  citations: z.array(GenerationCitationSchema),

  model: z.string(),
  promptVersion: z.string(),
  generatedAt: z.string(),

  tokenUsage: GenerationTokenUsageSchema.nullable().optional(),

  context: z.object({
    evidenceCount: z.number().int(),
    usedTokens: z.number().int(),
    maxTokens: z.number().int(),
    asOf: z.string(),
  }),
});

export type AssistantStructuredContent = z.infer<
  typeof AssistantStructuredContentSchema
>;

/**
 * SSE: 生成开始。
 */
export const GenerationStartedEventSchema = z.object({
  event: z.literal('generation.started'),

  data: z.object({
    conversationId: z.string(),
    userMessageId: z.string(),
    assistantMessageId: z.string(),
    generationRunId: z.string(),

    model: z.string().optional(),
    promptVersion: z.string().optional(),
    replayed: z.boolean().optional(),
    status: z.string().optional(),
  }),
});

export type GenerationStartedEvent = z.infer<
  typeof GenerationStartedEventSchema
>;

/**
 * SSE: 增量文本。
 *
 * 这是尚未完成校验的临时展示文本，
 * 最终结果必须以 answer.completed 为准。
 */
export const AnswerDeltaEventSchema = z.object({
  event: z.literal('answer.delta'),

  data: z.object({
    assistantMessageId: z.string(),
    delta: z.string(),
  }),
});

export type AnswerDeltaEvent = z.infer<
  typeof AnswerDeltaEventSchema
>;

/**
 * SSE: 生成完成。
 */
export const AnswerCompletedEventSchema = z.object({
  event: z.literal('answer.completed'),

  data: z.object({
    conversationId: z.string(),
    userMessage: MessageSchema,
    assistantMessage: MessageSchema,
    generationRun: GenerationRunSchema,
    replayed: z.boolean(),
  }),
});

export type AnswerCompletedEvent = z.infer<
  typeof AnswerCompletedEventSchema
>;

/**
 * SSE: 生成失败。
 */
export const GenerationErrorEventSchema = z.object({
  event: z.literal('generation.error'),

  data: z.object({
    conversationId: z.string(),
    userMessageId: z.string(),
    assistantMessageId: z.string(),
    generationRunId: z.string(),

    code: z.string(),
    message: z.string(),
    replayed: z.boolean().optional(),
  }),
});

export type GenerationErrorEvent = z.infer<
  typeof GenerationErrorEventSchema
>;

/**
 * 会话流式接口发送的全部 SSE 事件。
 */
export const ConversationStreamEventSchema = z.discriminatedUnion(
  'event',
  [
    GenerationStartedEventSchema,
    AnswerDeltaEventSchema,
    AnswerCompletedEventSchema,
    GenerationErrorEventSchema,
  ],
);

export type ConversationStreamEvent = z.infer<
  typeof ConversationStreamEventSchema
>;
