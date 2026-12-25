import { z } from 'zod';

/**
 * 所有 Node.js 服务共用的运行环境配置。
 *
 * 只放真正具有跨应用意义的公共字段，
 * 不要把 DATABASE_URL、OPENAI_API_KEY 等服务配置放在这里。
 */
export const commonEnvSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),

  LOG_LEVEL: z
    .enum(['error', 'warn', 'info', 'debug'])
    .default('info'),

  /**
   * API 和 Worker 共用的文件存储根目录。
   *
   * 本地开发时，两个应用都从各自 apps/* 工作目录解析
   * ../../.data/storage，因此最终指向 Monorepo 根目录下的
   * .data/storage。
   */
  STORAGE_ROOT: z.string().trim().min(1).default('../../.data/storage'),
});
