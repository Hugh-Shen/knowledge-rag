import { z } from 'zod';

/**
 * 将环境变量转换成经过验证的配置对象。
 *
 * raw 由调用方传入，避免这个共享工具直接读取
 * Node.js process.env 或 Vite import.meta.env。
 */
export function parseEnv<T extends z.ZodType>(
  schema: T,
  raw: Record<string, unknown>,
): z.output<T> {
  const result = schema.safeParse(raw);

  if (!result.success) {
    throw new Error(
      `Environment configuration validation failed:\n${z.prettifyError(result.error)}`,
    );
  }

  return result.data;
}