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
});

export const STORAGE_ROOT = z.string().min(1).default('./storage');
