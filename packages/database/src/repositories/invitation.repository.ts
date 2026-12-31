import { Injectable } from '@nestjs/common';

import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

export interface CreateInvitationRecord {
  tenantId: string;
  createdByUserId: string;
  code: string;
  expiresAt: Date;
}

const invitationSelect = {
  id: true,
  tenantId: true,
  code: true,
  expiresAt: true,
  createdAt: true,
} satisfies Prisma.TenantInvitationSelect;

/**
 * 租户邀请码的存取。
 *
 * 只负责邀请码本身的读写，
 * 不判断调用者是否有生成邀请码的权限。
 */
@Injectable()
export class InvitationRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 生成一个新的租户邀请码。
   */
  create(input: CreateInvitationRecord) {
    return this.prisma.tenantInvitation.create({
      data: {
        tenantId: input.tenantId,
        createdByUserId: input.createdByUserId,
        code: input.code,
        expiresAt: input.expiresAt,
      },

      select: invitationSelect,
    });
  }

  /**
   * 按邀请码查询仍然可用的记录。
   *
   * 已过期或租户已经停用时视为不可用。
   */
  findActiveByCode(
    code: string,
    now: Date = new Date(),
  ) {
    return this.prisma.tenantInvitation.findFirst({
      where: {
        code,

        expiresAt: {
          gt: now,
        },

        tenant: {
          status: 'ACTIVE',
        },
      },

      select: {
        id: true,
        tenantId: true,
      },
    });
  }
}
