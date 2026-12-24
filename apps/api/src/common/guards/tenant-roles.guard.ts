
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

import { Reflector } from '@nestjs/core';

import {
  TENANT_ROLES_KEY,
} from '../authorization/authorization.decorators.js';

import type {
  AuthorizationRequest,
  TenantRole,
} from '../authorization/authorization.types.js';

@Injectable()
export class TenantRolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
  ) {}

  canActivate(
    context: ExecutionContext,
  ): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<
      TenantRole[]
    >(
      TENANT_ROLES_KEY,
      [
        context.getHandler(),
        context.getClass(),
      ],
    );

    // 没有声明角色要求时，不额外限制角色。
    // TenantMembershipGuard 仍然需要执行。
    if (!requiredRoles?.length) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<AuthorizationRequest>();

    const tenant = request.tenantContext;

    if (!tenant || !requiredRoles.includes(tenant.role)) {
      throw new ForbiddenException(
        '当前租户角色无权执行此操作',
      );
    }

    return true;
  }
}
