import { z } from 'zod';

import { MembershipStatusSchema } from '../tenants/tenant.schema.js';

/**
 * 知识库级角色。
 *
 * 与租户角色 TenantRole 的授权范围不同：
 * 知识库 ADMIN 只是某个知识库的管理者，
 * 不代表拥有租户级管理权限。
 */
export const KnowledgeBaseRoleSchema = z.enum([
  'ADMIN',
  'EDITOR',
  'VIEWER',
]);

export type KnowledgeBaseRole = z.infer<
  typeof KnowledgeBaseRoleSchema
>;

/**
 * 知识库成员概要。
 *
 * 只返回成员管理所需的最少信息。
 */
export const KnowledgeBaseMemberSummarySchema = z.object({
  userId: z.string().min(1),
  displayName: z.string(),
  email: z.string(),
  role: KnowledgeBaseRoleSchema,
  status: MembershipStatusSchema,
});

export type KnowledgeBaseMemberSummary = z.infer<
  typeof KnowledgeBaseMemberSummarySchema
>;

/**
 * 知识库成员列表。
 */
export const KnowledgeBaseMemberListResponseSchema = z.object({
  items: z.array(KnowledgeBaseMemberSummarySchema),
});

export type KnowledgeBaseMemberListResponse = z.infer<
  typeof KnowledgeBaseMemberListResponseSchema
>;

/**
 * 添加知识库成员。
 *
 * userId 必须属于该知识库所在的租户。
 */
export const AddKnowledgeBaseMemberRequestSchema = z.object({
  userId: z.string().min(1),
  role: KnowledgeBaseRoleSchema,
});

export type AddKnowledgeBaseMemberRequest = z.infer<
  typeof AddKnowledgeBaseMemberRequestSchema
>;

/**
 * 修改知识库成员角色。
 */
export const UpdateKnowledgeBaseMemberRoleRequestSchema =
  z.object({
    role: KnowledgeBaseRoleSchema,
  });

export type UpdateKnowledgeBaseMemberRoleRequest = z.infer<
  typeof UpdateKnowledgeBaseMemberRoleRequestSchema
>;

/**
 * 添加或修改成员后的返回结果。
 */
export const KnowledgeBaseMemberResponseSchema = z.object({
  member: KnowledgeBaseMemberSummarySchema,
});

export type KnowledgeBaseMemberResponse = z.infer<
  typeof KnowledgeBaseMemberResponseSchema
>;

/**
 * 移除知识库成员后的返回结果。
 *
 * 只移除 KnowledgeBaseMembership，
 * 不影响用户的租户成员关系。
 */
export const RemoveKnowledgeBaseMemberResponseSchema = z.object({
  removed: z.literal(true),
  userId: z.string().min(1),
});

export type RemoveKnowledgeBaseMemberResponse = z.infer<
  typeof RemoveKnowledgeBaseMemberResponseSchema
>;
