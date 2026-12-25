
import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import { AuthorizationRepository } from '@knowledge-rag/database';

import type {
  AuthorizationRequest,
} from '../authorization/authorization.types.js';

/**
 * 验证当前用户是否拥有目标 Conversation。
 *
 * 前置条件：
 * 1. JwtAccessGuard 已经验证用户身份。
 * 2. TenantMembershipGuard 已经验证租户成员关系。
 *
 * 该 Guard 不负责验证知识库角色，
 * 只负责 Conversation 的用户归属和租户归属。
 */
@Injectable()
export class ConversationAccessGuard implements CanActivate {
  constructor(
    private readonly authorizationRepository: AuthorizationRepository,
  ) {}

  async canActivate(
    context: ExecutionContext,
  ): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthorizationRequest>();

    const user = request.user;
    const tenant = request.tenantContext;

    if (!user) {
      throw new UnauthorizedException('请先登录');
    }

    if (!tenant) {
      throw new ForbiddenException(
        '尚未建立有效的租户上下文',
      );
    }

    const conversationId =
      request.params.conversationId;

    if (
      typeof conversationId !== 'string' ||
      !conversationId
    ) {
      throw new BadRequestException(
        '缺少 conversationId',
      );
    }

    const conversation =
      await this.authorizationRepository.findConversationAccess(
        conversationId,
        tenant.tenantId,
        user.userId,
      );

    /**
     * 不区分以下情况：
     * - 会话不存在
     * - 会话属于其他用户
     * - 会话属于其他租户
     * - 会话已经软删除
     *
     * 统一返回 404，避免暴露其他用户的资源信息。
     */
    if (!conversation) {
      throw new NotFoundException(
        '会话不存在或不可访问',
      );
    }

    request.conversationContext = {
      conversationId: conversation.id,
      tenantId: conversation.tenantId,
      userId: conversation.userId,
      knowledgeBaseId: conversation.knowledgeBaseId,
      archivedAt: conversation.archivedAt,
      lastMessageSequence: conversation.lastMessageSequence,
    };

    return true;
  }
}
