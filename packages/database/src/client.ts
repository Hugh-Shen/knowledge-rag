import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export interface DatabaseClientOptions {
  connectionString: string;
}

/**
 * 创建当前进程使用的 Prisma Client。
 *
 * 不在此处直接读取 process.env。
 * 连接地址由 API / Worker 的配置模块校验后传入。
 */
export function createDatabaseClient({
  connectionString,
}: DatabaseClientOptions) {
  const adapter = new PrismaPg({
    connectionString,
  });

  return new PrismaClient({
    adapter,
  });
}