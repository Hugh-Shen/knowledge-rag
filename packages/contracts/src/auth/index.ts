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
 *
 * 两种注册方式：
 * - 填写 invitationCode：加入邀请码对应的租户，只读角色。
 * - 不填写 invitationCode：创建自己的租户，此时 tenantName 必填。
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
    .max(120)
    .optional(),

  invitationCode: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional(),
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

/**
 * 认证响应中的用户公开资料。
 *
 * 日期字段在 HTTP 传输中是 ISO 字符串。
 */
export const AuthUserSchema = z.object({
  id: z.string().min(1),
  email: z.string(),
  displayName: z.string(),
  status: z.string(),

  emailVerifiedAt: z.string().nullable().optional(),
  lastLoginAt: z.string().nullable().optional(),
  createdAt: z.string().optional(),
});

export type AuthUser = z.infer<typeof AuthUserSchema>;

/**
 * 注册时自动创建的租户概要。
 */
export const AuthTenantSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  slug: z.string(),
});

export type AuthTenant = z.infer<typeof AuthTenantSchema>;

/**
 * Access Token 与有效期。
 */
export const AccessTokenSchema = z.object({
  accessToken: z.string().min(1),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().int().positive(),
});

export type AccessToken = z.infer<typeof AccessTokenSchema>;

/**
 * 注册响应。
 */
export const RegisterResponseSchema = AccessTokenSchema.extend({
  user: AuthUserSchema,
  tenant: AuthTenantSchema,
});

export type RegisterResponse = z.infer<
  typeof RegisterResponseSchema
>;

/**
 * 登录响应。
 */
export const LoginResponseSchema = AccessTokenSchema.extend({
  user: AuthUserSchema,
});

export type LoginResponse = z.infer<
  typeof LoginResponseSchema
>;

/**
 * 刷新响应。
 */
export const RefreshResponseSchema = AccessTokenSchema;

export type RefreshResponse = z.infer<
  typeof RefreshResponseSchema
>;

export const LogoutResponseSchema = z.object({
  success: z.literal(true),
});

export type LogoutResponse = z.infer<
  typeof LogoutResponseSchema
>;

export const CurrentUserResponseSchema = z.object({
  user: AuthUserSchema,
});

export type CurrentUserResponse = z.infer<
  typeof CurrentUserResponseSchema
>;