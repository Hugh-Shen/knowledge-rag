import type { ZodType } from 'zod'

import { createApiRequestError, ApiRequestError } from './api-error'
import { API_BASE_URL } from './config'
import { getAccessToken, refreshAccessToken, setAccessToken } from './session'

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE'

export interface ApiRequestOptions {
  path: string

  method?: HttpMethod

  /** 查询参数，值为 undefined / null 的项会被忽略。 */
  query?: Record<string, string | number | boolean | undefined | null>

  /** JSON 请求体。 */
  json?: unknown

  /** multipart 请求体。与 json 互斥。 */
  formData?: FormData

  headers?: Record<string, string>

  signal?: AbortSignal

  /** 是否携带 Access Token，默认 true。 */
  auth?: boolean
}

function buildUrl(path: string, query: ApiRequestOptions['query']): string {
  const url = `${API_BASE_URL}${path}`

  if (!query) {
    return url
  }

  const search = new URLSearchParams()

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) {
      continue
    }

    search.set(key, String(value))
  }

  const searchString = search.toString()

  return searchString ? `${url}?${searchString}` : url
}

function buildHeaders(options: ApiRequestOptions): Headers {
  const headers = new Headers(options.headers)

  if (options.json !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const auth = options.auth ?? true

  if (auth) {
    const token = getAccessToken()

    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }
  }

  return headers
}

function buildBody(options: ApiRequestOptions): BodyInit | undefined {
  if (options.json !== undefined) {
    return JSON.stringify(options.json)
  }

  return options.formData
}

/**
 * 发送请求并返回原始 Response。
 *
 * 用于需要自行处理响应体（例如 SSE 流）的场景。
 */
export async function apiFetch(options: ApiRequestOptions): Promise<Response> {
  const auth = options.auth ?? true

  const send = (): Promise<Response> =>
    fetch(buildUrl(options.path, options.query), {
      method: options.method ?? 'GET',
      headers: buildHeaders(options),
      body: buildBody(options),
      credentials: 'include',
      ...(options.signal ? { signal: options.signal } : {}),
    })

  const response = await send()

  if (response.status !== 401 || !auth) {
    return response
  }

  // Access Token 过期时刷新一次再重试；
  // 刷新失败说明会话已失效，直接抛错让上层进入未登录状态。
  try {
    await refreshAccessToken()
  } catch {
    setAccessToken(null)

    throw new ApiRequestError({
      statusCode: 401,
      code: 'SESSION_EXPIRED',
      message: '登录状态已失效，请重新登录。',
      requestId: undefined,
    })
  }

  return send()
}

/**
 * 发送请求并解析 JSON 响应，同时用契约 Schema 校验。
 */
export async function requestJson<T>(
  options: ApiRequestOptions,
  schema: ZodType<T>,
): Promise<T> {
  const response = await apiFetch(options)

  if (!response.ok) {
    throw await createApiRequestError(response)
  }

  return schema.parse(await response.json())
}

/**
 * 发送请求但不校验响应体（例如后端返回 204）。
 */
export async function requestVoid(options: ApiRequestOptions): Promise<void> {
  const response = await apiFetch(options)

  if (!response.ok) {
    throw await createApiRequestError(response)
  }
}
