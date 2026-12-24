
import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma.service.js';

/**
 * 统一提供租户和知识库的授权查询。
 *
 * Repository 只返回数据库中的成员关系和资源状态，
 * 不负责决定某个角色是否允许执行某项业务操作。
 */
@Injectable()
export class AuthorizationRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 查询用户在指定租户中的成员关系。
   *
   * 同时查询 Tenant 状态，避免租户已经停用，
   * 但成员关系仍然是 ACTIVE 时继续允许访问。
   */
  findTenantMembership(
    tenantId: string,
    userId: string,
  ) {
    return this.prisma.tenantMembership.findUnique({
      where: {
        tenantId_userId: {
          tenantId,
          userId,
        },
      },
      select: {
        tenantId: true,
        userId: true,
        role: true,
        status: true,

        tenant: {
          select: {
            status: true,
          },
        },
      },
    });
  }

  /**
   * 查询指定租户下的知识库及当前用户的有效成员关系。
   *
   * tenantId 和 knowledgeBaseId 必须同时匹配，
   * 不能只根据客户端传入的 knowledgeBaseId 判断权限。
   */
  findKnowledgeBaseAccess(
    tenantId: string,
    knowledgeBaseId: string,
    userId: string,
  ) {
    return this.prisma.knowledgeBase.findFirst({
      where: {
        id: knowledgeBaseId,
        tenantId,
        status: 'ACTIVE',
      },

      select: {
        id: true,
        tenantId: true,
        status: true,

        memberships: {
          where: {
            tenantId,
            userId,
            status: 'ACTIVE',
          },

          select: {
            role: true,
          },
        },
      },
    });
  }
}
