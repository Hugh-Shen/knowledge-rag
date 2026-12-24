
import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { AuthorizationRepository } from '@knowledge-rag/database';

import type { AuthorizationRequest } from '../authorization/authorization.types.js';

@Injectable()
export class TenantMembershipGuard implements CanActivate {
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

    if (!user) {
      throw new UnauthorizedException('请先登录');
    }

    // tenantId 只是资源定位参数，不能作为权限证明。
    const tenantId = request.params.tenantId;

    if (typeof tenantId !== 'string' || !tenantId) {
      throw new BadRequestException('缺少 tenantId');
    }

    const membership =
      await this.authorizationRepository.findTenantMembership(
        tenantId,
        user.userId,
      );

    if (
      !membership ||
      membership.status !== 'ACTIVE' ||
      membership.tenant.status !== 'ACTIVE'
    ) {
      throw new ForbiddenException(
        '当前用户无权访问该租户',
      );
    }

    // 只有通过数据库成员关系验证后，才写入可信上下文。
    request.tenantContext = {
      tenantId: membership.tenantId,
      role: membership.role,
    };

    return true;
  }
}
