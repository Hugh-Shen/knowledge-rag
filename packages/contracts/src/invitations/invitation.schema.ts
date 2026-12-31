import { z } from 'zod';

/**
 * 生成租户邀请码请求。
 *
 * 邀请码只存在时间限制：超过 expiresAt 后不能再用于注册。
 */
export const CreateInvitationRequestSchema = z.object({
  // 有效期天数，默认 7 天。
  expiresInDays: z
    .number()
    .int()
    .min(1)
    .max(90)
    .default(7),
});

export type CreateInvitationRequest = z.infer<
  typeof CreateInvitationRequestSchema
>;

/**
 * 租户邀请码。
 *
 * expiresAt / createdAt 在 HTTP 传输中是 ISO 字符串。
 */
export const InvitationSchema = z.object({
  id: z.string().min(1),
  tenantId: z.string().min(1),
  code: z.string().min(1),

  expiresAt: z.string(),
  createdAt: z.string(),
});

export type Invitation = z.infer<typeof InvitationSchema>;

/**
 * 生成邀请码响应。
 */
export const CreateInvitationResponseSchema = z.object({
  invitation: InvitationSchema,
});

export type CreateInvitationResponse = z.infer<
  typeof CreateInvitationResponseSchema
>;
