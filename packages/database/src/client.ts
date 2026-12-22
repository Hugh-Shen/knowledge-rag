import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

export interface DatabaseClientOptions {
  connectionString: string;
}

/**
 * 创建 PostgreSQL Driver Adapter。
 *
 * Prisma 7 通过 Driver Adapter 使用 Node.js 数据库驱动。
 */
export function createPostgresAdapter({
  connectionString,
}: DatabaseClientOptions) {
  return new PrismaPg({
    connectionString,
  });
}

/**
 * 创建独立 Prisma Client。
 *
 * 主要用于需要独立生命周期的脚本或临时任务。
 * 长期运行的 NestJS 应用统一使用 PrismaService。
 */
export function createDatabaseClient(
  options: DatabaseClientOptions,
) {
  return new PrismaClient({
    adapter: createPostgresAdapter(options),
  });
}