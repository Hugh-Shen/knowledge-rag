import { parseEnv } from '@knowledge-rag/config/runtime';
import { apiEnvSchema } from './env.schema.js';

export function loadApiConfig(raw: Record<string, unknown>) {
  return parseEnv(apiEnvSchema, raw);
}