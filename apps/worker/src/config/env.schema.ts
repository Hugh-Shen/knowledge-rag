import { z } from 'zod';

import {
  commonEnvSchema,
  databaseEnvSchema,
  redisEnvSchema,
} from '@knowledge-rag/config/runtime';

export const workerEnvSchema = commonEnvSchema
  .extend(databaseEnvSchema.shape)
  .extend(redisEnvSchema.shape)
  .extend({
    OPENAI_API_KEY: z.string().min(1),
    OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
    DOCLING_BASE_URL: z.string().url().optional(),
  });

export type WorkerEnv = z.infer<typeof workerEnvSchema>;