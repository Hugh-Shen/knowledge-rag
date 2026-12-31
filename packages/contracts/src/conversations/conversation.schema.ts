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