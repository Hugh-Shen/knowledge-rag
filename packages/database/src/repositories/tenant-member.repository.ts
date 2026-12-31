import { Injectable } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

/**
 * 租户成员列表使用的字段。
 *
 * 只取出成员管理需要的最少信息，
 * 不包含密码等敏感账户字段。
 */
const tenantMemberSelect = {
  role: true,
  status: true,

  user: {
    select: {
      id: true,
      displayName: true,
      email: true,
    },
  },
} satisfies Prisma.TenantMembershipSelect;

export type TenantMemberRecord =
  Prisma.TenantMembershipGetPayload<{
    select: typeof tenantMemberSelect;
  }>;

/**
 * 租户成员关系的只读查询。
 *
 * 成员关系的增删改属于邀请/认证流程，
 * 该 Repository 只提供成员管理所需的列表查询。
 */
@Injectable()
export class TenantMemberRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 查询租户的有效成员列表。
   *
   * 只返回 ACTIVE 成员关系，且租户本身也是 ACTIVE，
   * 避免把已停用租户的成员暴露出来。
   */
  listActiveMembers(tenantId: string) {
    return this.prisma.tenantMembership.findMany({
      where: {
        tenantId,
        status: 'ACTIVE',

        tenant: {
          status: 'ACTIVE',
        },
      },

      select: tenantMemberSelect,

      orderBy: {
        createdAt: 'asc',
      },
    });
  }
}
