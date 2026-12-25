
import {
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';

import type {
  AuthorizationRequest,
  ConversationContext,
  KnowledgeBaseContext,
  KnowledgeBaseRole,
  TenantContext,
  TenantRole,
} from './authorization.types.js';

/**
 * 角色要求对应的 Metadata Key。
 *
 * Guard 通过 Reflector 读取 Controller 或 Handler 上的角色要求。
 */
export const TENANT_ROLES_KEY = 'authorization:tenant-roles';

export const KNOWLEDGE_BASE_ROLES_KEY =
  'authorization:knowledge-base-roles';

/**
 * 声明接口需要哪些租户角色。
 *
 * 例如：
 * @TenantRoles('OWNER', 'ADMIN')
 */
export const TenantRoles = (...roles: TenantRole[]) =>
  SetMetadata(TENANT_ROLES_KEY, roles);

/**
 * 声明接口需要哪些知识库角色。
 *
 * 例如：
 * @KnowledgeBaseRoles('ADMIN', 'EDITOR')
 */
export const KnowledgeBaseRoles = (
  ...roles: KnowledgeBaseRole[]
) => SetMetadata(KNOWLEDGE_BASE_ROLES_KEY, roles);

/**
 * 从已验证的 Request 中获取租户上下文。
 */
export const CurrentTenant = createParamDecorator(
  (
    _data: unknown,
    context: ExecutionContext,
  ): TenantContext | undefined => {
    const request = context
      .switchToHttp()
      .getRequest<AuthorizationRequest>();

    return request.tenantContext;
  },
);

/**
 * 从已验证的 Request 中获取知识库上下文。
 */
export const CurrentKnowledgeBase = createParamDecorator(
  (
    _data: unknown,
    context: ExecutionContext,
  ): KnowledgeBaseContext | undefined => {
    const request = context
      .switchToHttp()
      .getRequest<AuthorizationRequest>();

    return request.knowledgeBaseContext;
  },
);

/**
 * 从已验证的 Request 中获取会话上下文。
 */
export const CurrentConversation = createParamDecorator(
  (
    _data: unknown,
    context: ExecutionContext,
  ): ConversationContext | undefined => {
    const request = context
      .switchToHttp()
      .getRequest<AuthorizationRequest>();

    return request.conversationContext;
  },
);
