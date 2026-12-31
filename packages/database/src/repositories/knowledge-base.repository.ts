import { Injectable } from '@nestjs/common';

import type { KnowledgeBaseRole } from '../generated/prisma/enums.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

export interface CreateKnowledgeBaseRecord {
  tenantId: string;
  name: string;

  // 同一租户内唯一。
  slug: string;

  description?: string | null;
}

export interface AddKnowledgeBaseMemberRecord {
  knowledgeBaseId: string;
  tenantId: string;
  userId: string;
  role: KnowledgeBaseRole;
}

/**
 * 知识库成员列表使用的字段。
 *
 * KnowledgeBaseMembership 通过 TenantMembership 关联到 User，
 * 因此用户信息需要嵌套获取。
 * 只取出成员管理需要的最少信息，不包含敏感账户字段。
 */
const knowledgeBaseMemberSelect = {
  userId: true,
  role: true,
  status: true,

  tenantMembership: {
    select: {
      user: {
        select: {
          displayName: true,
          email: true,
        },
      },
    },
  },
} satisfies Prisma.KnowledgeBaseMembershipSelect;

export type KnowledgeBaseMemberRecord =
  Prisma.KnowledgeBaseMembershipGetPayload<{
    select: typeof knowledgeBaseMemberSelect;
  }>;

/**
 * 知识库本身及其成员关系的读写。
 *
 * 是否允许创建知识库、是否允许管理成员由调用方的
 * 权限守卫和业务规则决定，Repository 只负责落库。
 */
@Injectable()
export class KnowledgeBaseRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  create(input: CreateKnowledgeBaseRecord) {
    return this.prisma.knowledgeBase.create({
      data: {
        tenantId: input.tenantId,
        name: input.name,
        slug: input.slug,

        description: input.description ?? null,
      },

      select: {
        id: true,
        tenantId: true,
        name: true,
        description: true,
      },
    });
  }

  /**
   * 查询某个用户在该知识库中的成员关系。
   *
   * 同时匹配 tenantId，避免跨租户读取成员关系。
   */
  findMember(input: {
    knowledgeBaseId: string;
    tenantId: string;
    userId: string;
  }) {
    return this.prisma.knowledgeBaseMembership.findFirst({
      where: {
        knowledgeBaseId: input.knowledgeBaseId,
        tenantId: input.tenantId,
        userId: input.userId,
      },

      select: knowledgeBaseMemberSelect,
    });
  }

  /**
   * 查询知识库的有效成员列表。
   *
   * 只返回 ACTIVE 成员关系，且必须属于指定租户。
   */
  listMembers(input: {
    knowledgeBaseId: string;
    tenantId: string;
  }) {
    return this.prisma.knowledgeBaseMembership.findMany({
      where: {
        knowledgeBaseId: input.knowledgeBaseId,
        tenantId: input.tenantId,
        status: 'ACTIVE',
      },

      select: knowledgeBaseMemberSelect,

      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  /**
   * 添加知识库成员。
   *
   * 目标用户必须是该知识库所属租户的成员，
   * 该约束由 KnowledgeBaseMembership 的复合外键保证。
   */
  addMember(input: AddKnowledgeBaseMemberRecord) {
    return this.prisma.knowledgeBaseMembership.create({
      data: {
        knowledgeBaseId: input.knowledgeBaseId,
        tenantId: input.tenantId,
        userId: input.userId,
        role: input.role,
        status: 'ACTIVE',
      },

      select: knowledgeBaseMemberSelect,
    });
  }

  /**
   * 修改知识库成员角色。
   *
   * 只更新角色，不影响 TenantMembership。
   */
  updateMemberRole(input: {
    knowledgeBaseId: string;
    userId: string;
    role: KnowledgeBaseRole;
  }) {
    return this.prisma.knowledgeBaseMembership.update({
      where: {
        knowledgeBaseId_userId: {
          knowledgeBaseId: input.knowledgeBaseId,
          userId: input.userId,
        },
      },

      data: {
        role: input.role,
      },

      select: knowledgeBaseMemberSelect,
    });
  }

  /**
   * 移除知识库成员关系。
   *
   * 只删除 KnowledgeBaseMembership，
   * 不删除 User，也不删除 TenantMembership。
   */
  removeMember(input: {
    knowledgeBaseId: string;
    userId: string;
  }) {
    return this.prisma.knowledgeBaseMembership.delete({
      where: {
        knowledgeBaseId_userId: {
          knowledgeBaseId: input.knowledgeBaseId,
          userId: input.userId,
        },
      },
    });
  }
}
