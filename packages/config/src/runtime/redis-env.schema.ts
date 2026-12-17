import { z } from 'zod';

export const redisEnvSchema = z.object({
  REDIS_URL: z.string().url(),
});