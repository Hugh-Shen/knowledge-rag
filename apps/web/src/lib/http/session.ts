import { RefreshResponseSchema } from '@knowledge-rag/contracts'

import { API_BASE_URL } from './config'
import { ApiRequestError } from './api-error'

/**
 * Access Token 只保存在内存中。
 *
 * Refresh Token 由后端写入 HttpOnly Cookie，前端无法也不应该读取它。
 * 页面刷新后通过 refreshAccessToken 重新换取 Access Token 恢复登录态。
 */
let accessToken: string | null = null

let refreshPromise: Promise<string> | null = null

export function getAccessToken(): string | null {
  return accessToken
}

export function setAccessToken(token: string | null): void {
  accessToken = token
}

/**
 * 并发请求同时遇到 401 时，只发起一次刷新，
 * 其余请求复用同一个 Promise，避免刷新风暴与 Refresh Token 轮换竞争。
 */
export function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null
    })
  }

  return refreshPromise
}

async function performRefresh(): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  })

  if (!response.ok) {
    accessToken = null

    throw new ApiRequestError({
      statusCode: response.status,
      code: 'SESSION_EXPIRED',
      message: '登录状态已失效，请重新登录。',
      requestId: undefined,
    })
  }

  const payload = RefreshResponseSchema.parse(await response.json())

  accessToken = payload.accessToken

  return accessToken
}
