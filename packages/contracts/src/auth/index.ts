import { z } from 'zod';

/**
 * 邮箱统一转为小写，避免大小写造成账号识别不一致。
 */
const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email()
  .max(320);

/**
 * 注册请求。
 *
 * 单因素密码至少 15 个字符。
 * 不强制大小写、数字、特殊字符组合。
 */
export const RegisterRequestSchema = z.object({
  email: EmailSchema,

  password: z
    .string()
    .min(15)
    .max(128),

  displayName: z
    .string()
    .trim()
    .min(1)
    .max(80),

  tenantName: z
    .string()
    .trim()
    .min(2)
    .max(120),
});

export type RegisterRequest = z.infer<
  typeof RegisterRequestSchema
>;

/**
 * 登录请求。
 */
export const LoginRequestSchema = z.object({
  email: EmailSchema,

  password: z
    .string()
    .min(1)
    .max(128),
});

export type LoginRequest = z.infer<
  typeof LoginRequestSchema
>;