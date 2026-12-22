/**
 * 数据库模块配置注入令牌。
 *
 * 使用 Symbol 避免与应用中的其他 Provider Token 冲突。
 */
export const DATABASE_CLIENT_OPTIONS = Symbol(
  'DATABASE_CLIENT_OPTIONS',
);