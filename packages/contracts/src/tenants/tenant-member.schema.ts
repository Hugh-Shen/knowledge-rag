import { z } from 'zod';

import {
  MembershipStatusSchema,
  TenantRoleSchema,
} from './tenant.schema.js';

/**
 * 租户成员概要。
 *
 * 只返回成员管理所需的最少信息，
 * 不包含密码、会话等敏感账户字段。
 */
export const TenantMemberSummarySchema = z.object({
  userId: z.string().min(1),
  displayName: z.string(),
  email: z.string(),
  tenantRole: TenantRoleSchema,
  status: MembershipStatusSchema,
});

export type TenantMemberSummary = z.infer<
  typeof TenantMemberSummarySchema
>;

/**
 * 当前租户的有效成员列表。
 */
export const TenantMemberListResponseSchema = z.object({
  items: z.array(TenantMemberSummarySchema),
});

export type TenantMemberListResponse = z.infer<
  typeof TenantMemberListResponseSchema
>;
