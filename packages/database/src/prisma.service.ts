import {
  Inject,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';

import { PrismaClient } from './generated/prisma/client.js';

import {
  createPostgresAdapter,
  type DatabaseClientOptions,
} from './client.js';

import { DATABASE_CLIENT_OPTIONS } from './tokens.js';

/**
 * 整个 NestJS 进程共享的 Prisma Client。
 *
 * 负责：
 * 1. 创建 Prisma Client。
 * 2. 模块初始化时连接数据库。
 * 3. 应用关闭时释放数据库连接。
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(
    @Inject(DATABASE_CLIENT_OPTIONS)
    options: DatabaseClientOptions,
  ) {
    super({
      adapter: createPostgresAdapter(options),
    });
  }

  /**
   * NestJS 模块初始化时建立数据库连接。
   *
   * 采用主动连接，使 API / Worker 在启动阶段就能发现
   * 无法建立数据库连接的问题，而不是等到首个业务请求。
   */
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  /**
   * NestJS 应用关闭时释放连接池。
   */
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}