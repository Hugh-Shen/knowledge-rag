import { z } from 'zod';

/**
 * 当前用户所属的租户概要。
 *
 * role 来自服务端验证过的 TenantMembership，
 * 前端不能自行推断或伪造。
 */
export const TenantSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  slug: z.string(),

  // VIEWER 表示通过邀请码加入的只读成员。
  role: z.enum(['OWNER', 'ADMIN', 'VIEWER']),
});

export type TenantSummary = z.infer<typeof TenantSummarySchema>;

/**
 * 当前用户的租户列表。
 */
export const TenantListResponseSchema = z.object({
  items: z.array(TenantSummarySchema),
});

export type TenantListResponse = z.infer<
  typeof TenantListResponseSchema
>;

/**
 * 租户下当前用户可访问的知识库概要。
 *
 * role 为 null 表示用户是租户管理员但未单独加入该知识库。
 */
export const KnowledgeBaseSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  role: z.enum(['ADMIN', 'EDITOR', 'VIEWER']).nullable(),
  isTenantAdmin: z.boolean(),
});

export type KnowledgeBaseSummary = z.infer<
  typeof KnowledgeBaseSummarySchema
>;

/**
 * 知识库列表。
 */
export const KnowledgeBaseListResponseSchema = z.object({
  items: z.array(KnowledgeBaseSummarySchema),
});

export type KnowledgeBaseListResponse = z.infer<
  typeof KnowledgeBaseListResponseSchema
>;
