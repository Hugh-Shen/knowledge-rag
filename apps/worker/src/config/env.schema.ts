import { z } from 'zod';

import {
  AI_PROVIDER_NAMES,
} from '@knowledge-rag/ai';

import {
  commonEnvSchema,
  databaseEnvSchema,
  redisEnvSchema,
} from '@knowledge-rag/config/runtime';

export const workerEnvSchema = commonEnvSchema
  .extend(databaseEnvSchema.shape)
  .extend(redisEnvSchema.shape)
  .extend({
    AI_PROVIDER: z
      .enum(AI_PROVIDER_NAMES)
      .default('openai'),

    OPENAI_API_KEY: z.string().min(1),

    /**
     * 可选的 OpenAI 兼容端点地址。
     */
    OPENAI_BASE_URL: z.string().url().optional(),

    OPENAI_EMBEDDING_MODEL: z
      .string()
      .default('text-embedding-3-small'),

    /**
     * 向量维度，必须与 API 侧及数据库列保持一致。
     */
    OPENAI_EMBEDDING_DIMENSIONS: z
      .coerce
      .number()
      .int()
      .positive()
      .default(1536),

    DOCLING_BASE_URL: z.string().url().optional(),
  });

export type WorkerEnv = z.infer<typeof workerEnvSchema>;