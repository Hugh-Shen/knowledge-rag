/**
 * JWT 验证成功后的身份信息。
 *
 * 这里只表达身份，不包含 TenantRole 或 KnowledgeBaseRole。
 */
export interface AuthenticatedUser {
  userId: string;
  sessionId: string;
}

/**
 * JWT Payload。
 */
export interface AccessTokenPayload {
  sub: string;
  sid: string;
  tokenUse: 'access';

  iat?: number;
  exp?: number;
}