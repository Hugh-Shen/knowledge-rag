import { parseEnv } from '@knowledge-rag/config/runtime';
import { workerEnvSchema } from './env.schema';

export function loadWorkerConfig(raw: Record<string, unknown>) {
  return parseEnv(workerEnvSchema, raw);
}