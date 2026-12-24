
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

import { Reflector } from '@nestjs/core';

import {
  KNOWLEDGE_BASE_ROLES_KEY,
} from '../authorization/authorization.decorators.js';

import type {
  AuthorizationRequest,
  KnowledgeBaseRole,
} from '../authorization/authorization.types.js';

@Injectable()
export class KnowledgeBaseRolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
  ) {}

  canActivate(
    context: ExecutionContext,
  ): boolean {
    const requiredRoles =
      this.reflector.getAllAndOverride<
        KnowledgeBaseRole[]
      >(
        KNOWLEDGE_BASE_ROLES_KEY,
        [
          context.getHandler(),
          context.getClass(),
        ],
      );

    if (!requiredRoles?.length) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<AuthorizationRequest>();

    const knowledgeBase =
      request.knowledgeBaseContext;

    if (!knowledgeBase) {
      throw new ForbiddenException(
        '尚未建立有效的知识库上下文',
      );
    }

    // Tenant Owner / Admin 拥有当前租户下知识库的管理权限。
    if (knowledgeBase.isTenantAdmin) {
      return true;
    }

    if (
      !knowledgeBase.role ||
      !requiredRoles.includes(knowledgeBase.role)
    ) {
      throw new ForbiddenException(
        '当前知识库角色无权执行此操作',
      );
    }

    return true;
  }
}
