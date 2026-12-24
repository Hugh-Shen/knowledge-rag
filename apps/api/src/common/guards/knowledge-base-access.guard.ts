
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

import type { AuthorizationRequest } from '../authorization/authorization.types.js';

@Injectable()
export class KnowledgeBaseAccessGuard implements CanActivate {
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

    const knowledgeBaseId =
      request.params.knowledgeBaseId;

    if (
      typeof knowledgeBaseId !== 'string' ||
      !knowledgeBaseId
    ) {
      throw new BadRequestException(
        '缺少 knowledgeBaseId',
      );
    }

    const knowledgeBase =
      await this.authorizationRepository.findKnowledgeBaseAccess(
        tenant.tenantId,
        knowledgeBaseId,
        user.userId,
      );

    // 同时匹配 knowledgeBaseId 和 tenantId。
    // 不存在或不属于当前租户时统一返回 404，
    // 避免通过响应判断其他租户是否存在某个知识库。
    if (!knowledgeBase) {
      throw new NotFoundException(
        '知识库不存在或不可访问',
      );
    }

    const isTenantAdmin =
      tenant.role === 'OWNER' ||
      tenant.role === 'ADMIN';

    const membership = knowledgeBase.memberships[0];

    // 普通成员必须有有效的 KnowledgeBaseMembership。
    // 租户 Owner / Admin 根据本项目策略可以直接访问。
    if (!membership && !isTenantAdmin) {
      throw new ForbiddenException(
        '当前用户不是该知识库的有效成员',
      );
    }

    request.knowledgeBaseContext = {
      knowledgeBaseId: knowledgeBase.id,
      tenantId: knowledgeBase.tenantId,
      role: membership?.role ?? null,
      isTenantAdmin,
    };

    return true;
  }
}
