import { z } from 'zod';

import {
  commonEnvSchema,
  databaseEnvSchema,
  redisEnvSchema,
} from '@knowledge-rag/config/runtime';

export const apiEnvSchema = commonEnvSchema
  .extend(databaseEnvSchema.shape)
  .extend(redisEnvSchema.shape)
  .extend({
    PORT: z
      .coerce
      .number()
      .int()
      .min(1)
      .max(65535)
      .default(3000),

    OPENAI_API_KEY: z.string().min(1),

    OPENAI_EMBEDDING_MODEL: z
      .string()
      .min(1)
      .default('text-embedding-3-small'),

    OPENAI_RERANK_MODEL: z
      .string()
      .min(1)
      .default('gpt-4o-mini'),

    OPENAI_GENERATION_MODEL: z
      .string()
      .min(1)
      .default('gpt-4.1-mini'),

    RAG_CONTEXT_TOKEN_BUDGET: z
      .coerce
      .number()
      .int()
      .min(500)
      .max(100000)
      .default(6000),

    JWT_ACCESS_SECRET: z
      .string()
      .regex(/^[a-fA-F0-9]{64}$/),

    JWT_ACCESS_TTL_SECONDS: z
      .coerce
      .number()
      .int()
      .min(60)
      .max(3600)
      .default(900),

    JWT_ISSUER: z
      .string()
      .min(1)
      .default('knowledge-rag-api'),

    JWT_AUDIENCE: z
      .string()
      .min(1)
      .default('knowledge-rag-web'),

    REFRESH_TOKEN_TTL_DAYS: z
      .coerce
      .number()
      .int()
      .min(1)
      .max(90)
      .default(30),

    WEB_ORIGIN: z
      .string()
      .url()
      .default('http://localhost:5173'),
  });

export type ApiEnv = z.infer<typeof apiEnvSchema>;