import { z } from 'zod';

export const CreateConversationRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type CreateConversationRequest = z.infer<
  typeof CreateConversationRequestSchema
>;

export const UpdateConversationRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
  })
  .strict();

export type UpdateConversationRequest = z.infer<
  typeof UpdateConversationRequestSchema
>;

export const SendMessageRequestSchema = z
  .object({
    content: z.string().trim().min(1).max(4000),

    asOf: z.iso.datetime({
      offset: true,
    }).optional(),
  })
  .strict();

export type SendMessageRequest = z.infer<
  typeof SendMessageRequestSchema
>;

/**
 * 会话列表项。
 *
 * 日期在 HTTP 传输中是 ISO 字符串。
 */
export const ConversationSchema = z.object({
  id: z.string().min(1),
  tenantId: z.string().min(1),
  userId: z.string().min(1),
  title: z.string(),

  lastMessageAt: z.string().nullable(),
  lastMessageSequence: z.number().int(),

  archivedAt: z.string().nullable(),

  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Conversation = z.infer<typeof ConversationSchema>;

/**
 * 会话列表游标分页响应。
 */
export const ConversationListResponseSchema = z.object({
  items: z.array(ConversationSchema),
  nextCursor: z.string().nullable(),
});

export type ConversationListResponse = z.infer<
  typeof ConversationListResponseSchema
>;

export const DeleteConversationResponseSchema = z.object({
  success: z.literal(true),
});

export type DeleteConversationResponse = z.infer<
  typeof DeleteConversationResponseSchema
>;

export const MessageRoleSchema = z.enum(['USER', 'ASSISTANT']);

export type MessageRole = z.infer<typeof MessageRoleSchema>;

export const MessageStatusSchema = z.enum([
  'PENDING',
  'STREAMING',
  'COMPLETED',
  'FAILED',
  'INTERRUPTED',
]);

export type MessageStatus = z.infer<typeof MessageStatusSchema>;

/**
 * 持久化消息。
 *
 * structuredContent 只在 Assistant Message 上有值，
 * 具体结构由 AssistantStructuredContentSchema 描述。
 */
export const MessageSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  sequence: z.number().int(),
  role: MessageRoleSchema,
  content: z.string(),
  structuredContent: z.unknown(),
  status: MessageStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Message = z.infer<typeof MessageSchema>;

/**
 * 历史消息游标分页响应。
 */
export const MessageListResponseSchema = z.object({
  items: z.array(MessageSchema),
  nextBeforeSequence: z.number().int().nullable(),
});

export type MessageListResponse = z.infer<
  typeof MessageListResponseSchema
>;

export const GenerationRunStatusSchema = z.enum([
  'PENDING',
  'RUNNING',
  'COMPLETED',
  'FAILED',
  'INTERRUPTED',
]);

export type GenerationRunStatus = z.infer<
  typeof GenerationRunStatusSchema
>;

/**
 * 一次模型生成过程的持久化记录。
 */
export const GenerationRunSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  userMessageId: z.string().min(1),
  assistantMessageId: z.string().min(1),

  model: z.string(),
  promptVersion: z.string(),
  status: GenerationRunStatusSchema,

  evidenceSnapshot: z.unknown(),
  tokenUsage: z.unknown(),
  latencyMs: z.number().int().nullable(),
  error: z.unknown(),

  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
});

export type GenerationRun = z.infer<typeof GenerationRunSchema>;