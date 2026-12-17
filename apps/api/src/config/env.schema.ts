import { z } from 'zod';
import { commonEnvSchema, databaseEnvSchema, redisEnvSchema } from '@knowledge-rag/config/runtime';

export const apiEnvSchema = commonEnvSchema
  .extend(databaseEnvSchema.shape)
  .extend(redisEnvSchema.shape)
  .extend({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    OPENAI_API_KEY: z.string().min(1),
  });

export type ApiEnv = z.infer<typeof apiEnvSchema>;