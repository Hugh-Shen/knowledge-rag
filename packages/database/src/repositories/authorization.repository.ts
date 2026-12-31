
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
   * 查询用户全部有效的租户成员关系。
   *
   * 用于会话、文档等接口的前置租户选择：
   * 只返回 ACTIVE 的成员关系，且租户本身也是 ACTIVE。
   */
  findTenantMembershipsForUser(userId: string) {
    return this.prisma.tenantMembership.findMany({
      where: {
        userId,
        status: 'ACTIVE',

        tenant: {
          status: 'ACTIVE',
        },
      },

      select: {
        role: true,

        tenant: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },

      orderBy: {
        createdAt: 'asc',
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

  /**
   * 查询当前用户拥有的有效会话。
   *
   * 必须同时匹配：
   * - Conversation ID
   * - Tenant ID
   * - User ID
   *
   * 已软删除的会话不可访问。
   */
  findConversationAccess(
    conversationId: string,
    tenantId: string,
    userId: string,
  ) {
    return this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        tenantId,
        userId,
        deletedAt: null,
      },
    
      select: {
        id: true,
        tenantId: true,
        userId: true,
        archivedAt: true,
        lastMessageSequence: true,
      },
    });
  }

  /**
   * 查询当前用户在指定租户下可以访问的 ACTIVE 知识库。
   *
   * 租户 OWNER / ADMIN 可以访问该租户下所有 ACTIVE 知识库。
   * 普通成员必须拥有有效的 KnowledgeBaseMembership。
   *
   * tenantId 和 userId 必须来自已经验证的服务端上下文。
   */
  findAccessibleKnowledgeBases(
    tenantId: string,
    userId: string,
    isTenantAdmin: boolean,
  ) {
    return this.prisma.knowledgeBase.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',

        ...(isTenantAdmin
          ? {}
          : {
              memberships: {
                some: {
                  tenantId,
                  userId,
                  status: 'ACTIVE',
                },
              },
            }),
      },

      select: {
        id: true,
        tenantId: true,
        name: true,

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

      orderBy: {
        name: 'asc',
      },
    });
  }
}
