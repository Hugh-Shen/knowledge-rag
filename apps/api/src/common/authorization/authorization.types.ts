
import type { Request } from 'express';

import type { AuthenticatedUser } from '../../auth/auth.types.js';

/**
 * 租户级角色。
 *
 * VIEWER 表示通过邀请码加入的只读成员，
 * 不能生成邀请码，也不能管理租户设置。
 */
export type TenantRole = 'OWNER' | 'ADMIN' | 'VIEWER';

/**
 * 知识库级角色。
 */
export type KnowledgeBaseRole =
  | 'ADMIN'
  | 'EDITOR'
  | 'VIEWER';

/**
 * 已通过 TenantMembership 验证的租户上下文。
 */
export interface TenantContext {
  tenantId: string;
  role: TenantRole;
}

/**
 * 已通过 KnowledgeBase 查询和成员关系验证的知识库上下文。
 *
 * tenant 管理员可能没有单独的 KnowledgeBaseMembership，
 * 因此 role 允许为 null。
 */
export interface KnowledgeBaseContext {
  knowledgeBaseId: string;
  tenantId: string;
  role: KnowledgeBaseRole | null;
  isTenantAdmin: boolean;
}

/**
 * API 请求经过各级 Guard 后逐步补充的可信上下文。
 */
export type AuthorizationRequest = Request & {
  user?: AuthenticatedUser;
  tenantContext?: TenantContext;
  knowledgeBaseContext?: KnowledgeBaseContext;
  conversationContext?: ConversationContext;
};

/**
 * 已通过数据库验证的会话上下文。
 */
export interface ConversationContext {
  conversationId: string;
  tenantId: string;
  userId: string;
  archivedAt: Date | null;
  lastMessageSequence: number;
}
