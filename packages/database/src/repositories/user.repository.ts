import { Injectable } from '@nestjs/common';

import { Prisma } from '../generated/prisma/client.js';

import { PrismaService } from '../prisma.service.js';

/**
 * 仅返回认证流程所需的用户字段。
 *
 * passwordHash 只能在认证内部使用，
 * 不应该直接返回给前端。
 */
const authUserSelect = {
  id: true,
  email: true,
  passwordHash: true,
  displayName: true,
  status: true,
} satisfies Prisma.UserSelect;

export type AuthUserRecord = Prisma.UserGetPayload<{
  select: typeof authUserSelect;
}>;

/**
 * 用户公开资料。
 *
 * 不包含 passwordHash。
 */
const userProfileSelect = {
  id: true,
  email: true,
  displayName: true,
  status: true,
  emailVerifiedAt: true,
  lastLoginAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type UserProfileRecord = Prisma.UserGetPayload<{
  select: typeof userProfileSelect;
}>;

/**
 * 创建用户所需的持久化数据。
 *
 * passwordHash 必须由认证业务层生成，
 * Repository 不负责密码处理。
 */
export interface CreateUserRecord {
  email: string;
  passwordHash: string;
  displayName: string;
}

@Injectable()
export class UserRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 根据邮箱查询认证所需信息。
   *
   * 包含 passwordHash，仅允许认证业务内部使用。
   */
  findForAuthentication(email: string) {
    return this.prisma.user.findUnique({
      where: {
        email,
      },
      select: authUserSelect,
    });
  }

  /**
   * 查询用户公开资料。
   *
   * 不返回 passwordHash。
   */
  findProfileById(userId: string) {
    return this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: userProfileSelect,
    });
  }

  /**
   * 创建用户。
   *
   * 用户邮箱标准化和密码 Hash
   * 应由上层认证业务负责。
   */
  create(input: CreateUserRecord) {
    return this.prisma.user.create({
      data: {
        email: input.email,
        passwordHash: input.passwordHash,
        displayName: input.displayName,
      },
      select: userProfileSelect,
    });
  }

  /**
   * 更新最近登录时间。
   */
  updateLastLogin(
    userId: string,
    loginAt: Date = new Date(),
  ) {
    return this.prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        lastLoginAt: loginAt,
      },
      select: userProfileSelect,
    });
  }
}