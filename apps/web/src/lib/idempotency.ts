/**
 * 生成幂等键。
 *
 * 发消息、上传文档、重新索引必须携带 Idempotency-Key，
 * 后端据此保证重复请求不会产生重复副作用。
 */
export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `idem-${Date.now()}-${Math.random().toString(36).slice(2)}`
}
