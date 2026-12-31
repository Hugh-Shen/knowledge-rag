import { z } from 'zod';

/**
 * 租户级角色。
 *
 * VIEWER 表示通过邀请码加入的只读成员。
 */
export const TenantRoleSchema = z.enum([
  'OWNER',
  'ADMIN',
  'VIEWER',
]);

export type TenantRole = z.infer<typeof TenantRoleSchema>;

/**
 * 租户成员关系与知识库成员关系共用的状态。
 *
 * 成员列表接口只返回 ACTIVE 的有效成员，
 * 该枚举用于保持契约与数据库 MembershipStatus 一致。
 */
export const MembershipStatusSchema = z.enum([
  'ACTIVE',
  'SUSPENDED',
  'REVOKED',
]);

export type MembershipStatus = z.infer<
  typeof MembershipStatusSchema
>;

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

  role: TenantRoleSchema,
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
 * 知识库列表的访问能力。
 *
 * - read：只要能读取就返回，用于对话检索范围。
 * - write：需要可写入权限才返回，用于上传文档等场景。
 */
export const KnowledgeBaseCapabilitySchema = z.enum([
  'read',
  'write',
]);

export type KnowledgeBaseCapability = z.infer<
  typeof KnowledgeBaseCapabilitySchema
>;

/**
 * 租户下当前用户可访问的知识库概要。
 *
 * role 为 null 表示用户是租户管理员但未单独加入该知识库。
 */
export const KnowledgeBaseSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  description: z.string().nullable(),
  role: z.enum(['ADMIN', 'EDITOR', 'VIEWER']).nullable(),
  isTenantAdmin: z.boolean(),
});

export type KnowledgeBaseSummary = z.infer<
  typeof KnowledgeBaseSummarySchema
>;

/**
 * 当前用户在租户下的知识库能力。
 *
 * 全部由服务端根据租户角色和知识库成员关系计算，
 * 前端只负责展示，不自行推断权限。
 */
export const KnowledgeBaseScopeSchema = z.object({
  tenantRole: TenantRoleSchema,

  // 是否可以在该租户下上传或修改文档。
  canWriteDocuments: z.boolean(),

  // 是否可以新建知识库。
  canManageKnowledgeBases: z.boolean(),
});

export type KnowledgeBaseScope = z.infer<
  typeof KnowledgeBaseScopeSchema
>;

/**
 * 知识库列表与当前用户的能力。
 */
export const KnowledgeBaseListResponseSchema = z.object({
  items: z.array(KnowledgeBaseSummarySchema),
  scope: KnowledgeBaseScopeSchema,
});

export type KnowledgeBaseListResponse = z.infer<
  typeof KnowledgeBaseListResponseSchema
>;

/**
 * 新建知识库请求。
 *
 * 只创建知识库本身，
 * 成员由后续独立的成员管理接口处理。
 */
export const CreateKnowledgeBaseRequestSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2)
    .max(120),

  description: z
    .string()
    .trim()
    .max(500)
    .optional(),
});

export type CreateKnowledgeBaseRequest = z.infer<
  typeof CreateKnowledgeBaseRequestSchema
>;

/**
 * 新建知识库响应。
 */
export const CreateKnowledgeBaseResponseSchema = z.object({
  knowledgeBase: KnowledgeBaseSummarySchema,
});

export type CreateKnowledgeBaseResponse = z.infer<
  typeof CreateKnowledgeBaseResponseSchema
>;
