import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma.service.js';

export interface CreateRegistrationRecord {
  email: string;
  passwordHash: string;
  displayName: string;

  tenantName: string;
  tenantSlug: string;

  refreshTokenHash: string;
  sessionExpiresAt: Date;
}

export interface CreateSessionRecord {
  userId: string;
  refreshTokenHash: string;
  sessionExpiresAt: Date;
}

export interface CreateInvitedRegistrationRecord {
  email: string;
  passwordHash: string;
  displayName: string;

  // 邀请码所属租户。
  tenantId: string;

  refreshTokenHash: string;
  sessionExpiresAt: Date;
}

const userProfileSelect = {
  id: true,
  email: true,
  displayName: true,
  status: true,
  emailVerifiedAt: true,
  lastLoginAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class AuthRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 原子创建：
   * User + Tenant + TenantMembership + AuthSession + RefreshToken。
   *
   * 新注册用户成为自己创建的 Tenant 的 OWNER。
   */
  async createRegistration(input: CreateRegistrationRecord) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash: input.passwordHash,
          displayName: input.displayName,
        },
        select: userProfileSelect,
      });

      const tenant = await tx.tenant.create({
        data: {
          name: input.tenantName,
          slug: input.tenantSlug,
        },
        select: {
          id: true,
          name: true,
          slug: true,
        },
      });

      await tx.tenantMembership.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          role: 'OWNER',
          status: 'ACTIVE',
        },
      });

      const session = await tx.authSession.create({
        data: {
          userId: user.id,
          expiresAt: input.sessionExpiresAt,
        },
      });

      await tx.refreshToken.create({
        data: {
          sessionId: session.id,
          tokenHash: input.refreshTokenHash,
          expiresAt: input.sessionExpiresAt,
        },
      });

      return {
        user,
        tenant,
        sessionId: session.id,
      };
    });
  }

  /**
   * 原子创建：
   * User + TenantMembership + KnowledgeBaseMembership + AuthSession + RefreshToken。
   *
   * 通过邀请码注册的用户只读加入已有租户：
   * 租户角色为 VIEWER，
   * 并为该租户下所有 ACTIVE 知识库授予 VIEWER 角色。
   *
   * 新用户不会再创建自己的租户。
   */
  async createInvitedRegistration(
    input: CreateInvitedRegistrationRecord,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash: input.passwordHash,
          displayName: input.displayName,
        },
        select: userProfileSelect,
      });

      await tx.tenantMembership.create({
        data: {
          tenantId: input.tenantId,
          userId: user.id,
          role: 'VIEWER',
          status: 'ACTIVE',
        },
      });

      // 只读成员需要显式的知识库成员关系才能访问知识库。
      const knowledgeBases = await tx.knowledgeBase.findMany({
        where: {
          tenantId: input.tenantId,
          status: 'ACTIVE',
        },
        select: {
          id: true,
        },
      });

      if (knowledgeBases.length > 0) {
        await tx.knowledgeBaseMembership.createMany({
          data: knowledgeBases.map((knowledgeBase) => ({
            knowledgeBaseId: knowledgeBase.id,
            tenantId: input.tenantId,
            userId: user.id,
            role: 'VIEWER',
            status: 'ACTIVE',
          })),
        });
      }

      const session = await tx.authSession.create({
        data: {
          userId: user.id,
          expiresAt: input.sessionExpiresAt,
        },
      });

      await tx.refreshToken.create({
        data: {
          sessionId: session.id,
          tokenHash: input.refreshTokenHash,
          expiresAt: input.sessionExpiresAt,
        },
      });

      const tenant = await tx.tenant.findUniqueOrThrow({
        where: {
          id: input.tenantId,
        },
        select: {
          id: true,
          name: true,
          slug: true,
        },
      });

      return {
        user,
        tenant,
        sessionId: session.id,
      };
    });
  }

  /**
   * 登录成功后创建一个新的设备会话。
   */
  async createSession(input: CreateSessionRecord) {
    return this.prisma.$transaction(async (tx) => {
      const session = await tx.authSession.create({
        data: {
          userId: input.userId,
          expiresAt: input.sessionExpiresAt,
        },
      });

      await tx.refreshToken.create({
        data: {
          sessionId: session.id,
          tokenHash: input.refreshTokenHash,
          expiresAt: input.sessionExpiresAt,
        },
      });

      return session;
    });
  }

  /**
   * 根据 Token Hash 查找 Refresh Token。
   *
   * 同时获取其所属 Session 和用户状态。
   */
  findRefreshTokenByHash(tokenHash: string) {
    return this.prisma.refreshToken.findUnique({
      where: {
        tokenHash,
      },

      include: {
        session: {
          include: {
            user: {
              select: {
                id: true,
                status: true,
              },
            },
          },
        },
      },
    });
  }

  /**
   * 原子轮换 Refresh Token。
   *
   * 1. 确认 Session 仍然有效。
   * 2. 将当前 Token 标记为已使用。
   * 3. 创建新的 Token 记录。
   *
   * 如果旧 Token 已经被消费，返回 false。
   */
  async rotateRefreshToken(input: {
    sessionId: string;
    currentTokenId: string;
    nextTokenHash: string;
    expiresAt: Date;
    now: Date;
  }): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const sessionUpdated = await tx.authSession.updateMany({
        where: {
          id: input.sessionId,
          revokedAt: null,
          expiresAt: {
            gt: input.now,
          },
        },
        data: {
          lastUsedAt: input.now,
        },
      });

      if (sessionUpdated.count !== 1) {
        return false;
      }

      const consumed = await tx.refreshToken.updateMany({
        where: {
          id: input.currentTokenId,
          sessionId: input.sessionId,
          consumedAt: null,
          expiresAt: {
            gt: input.now,
          },
        },
        data: {
          consumedAt: input.now,
        },
      });

      if (consumed.count !== 1) {
        return false;
      }

      await tx.refreshToken.create({
        data: {
          sessionId: input.sessionId,
          tokenHash: input.nextTokenHash,
          expiresAt: input.expiresAt,
        },
      });

      return true;
    });
  }

  /**
   * 撤销整个登录会话。
   */
  async revokeSession(
    sessionId: string,
    reason: string,
    now: Date = new Date(),
  ): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: {
        id: sessionId,
        revokedAt: null,
      },

      data: {
        revokedAt: now,
        revokedReason: reason,
      },
    });
  }

  /**
   * 通过 Refresh Token 撤销所属会话。
   *
   * 允许重复调用。
   */
  async revokeSessionByRefreshToken(
    tokenHash: string,
  ): Promise<void> {
    const token = await this.findRefreshTokenByHash(tokenHash);

    if (!token) {
      return;
    }

    await this.revokeSession(
      token.sessionId,
      'LOGOUT',
    );
  }

  /**
   * Access Token 验证时检查登录会话。
   */
  async isSessionActive(
    sessionId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<boolean> {
    const session = await this.prisma.authSession.findFirst({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        expiresAt: {
          gt: now,
        },
      },

      include: {
        user: {
          select: {
            status: true,
          },
        },
      },
    });

    return session !== null && session.user.status === 'ACTIVE';
  }
}