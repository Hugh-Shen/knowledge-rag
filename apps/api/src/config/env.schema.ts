import { z } from 'zod';

import {
  AI_PROVIDER_NAMES,
} from '@knowledge-rag/ai';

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

    AI_PROVIDER: z
      .enum(AI_PROVIDER_NAMES)
      .default('openai'),

    /**
     * 生成与重排使用 DeepSeek（OpenAI 兼容协议）。
     *
     * 重排与生成共用同一组 DeepSeek 凭据，
     * 仅模型名可以单独配置。
     */
    DS_API_KEY: z.string().min(1),

    GENERATION_BASE_URL: z
      .string()
      .url()
      .default('https://api.deepseek.com'),

    GENERATION_MODEL: z
      .string()
      .min(1)
      .default('deepseek-flash'),

    RERANK_MODEL: z
      .string()
      .min(1)
      .default('deepseek-flash'),

    /**
     * 向量化使用 SiliconFlow（OpenAI 兼容协议）。
     */
    QWEN_API_KEY: z.string().min(1),

    EMBEDDING_BASE_URL: z
      .string()
      .url()
      .default('https://api.siliconflow.cn/v1'),

    EMBEDDING_MODEL: z
      .string()
      .min(1)
      .default('BAAI/bge-m3'),

    /**
     * 向量维度，必须与数据库 vector 列声明的维度一致。
     */
    EMBEDDING_DIMENSIONS: z
      .coerce
      .number()
      .int()
      .positive()
      .default(1024),

    /**
     * 是否向 Embedding 接口传递 dimensions 参数。
     *
     * OpenAI 的 text-embedding-3 系列可裁剪输出维度，需要该参数；
     * SiliconFlow 的 BAAI/bge-m3 只输出原生 1024 维，
     * 传入 dimensions 会返回 400，因此默认关闭。
     */
    EMBEDDING_SEND_DIMENSIONS: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),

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