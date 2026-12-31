import { ApiErrorSchema } from '@knowledge-rag/contracts'

export interface ApiRequestErrorOptions {
  statusCode: number
  code: string
  message: string
  requestId: string | undefined
}

/**
 * 统一的 API 错误。
 *
 * 结构与后端 AllExceptionsFilter 输出的 ApiError 契约保持一致，
 * 便于组件直接读取 code 与 message 做提示。
 */
export class ApiRequestError extends Error {
  readonly statusCode: number

  readonly code: string

  readonly requestId: string | undefined

  constructor(options: ApiRequestErrorOptions) {
    super(options.message)

    this.name = 'ApiRequestError'
    this.statusCode = options.statusCode
    this.code = options.code
    this.requestId = options.requestId
  }

  get isUnauthorized(): boolean {
    return this.statusCode === 401
  }
}

/**
 * 把失败的 Response 转换成 ApiRequestError。
 *
 * 无法解析成 ApiError 契约时降级为按状态码生成的可读提示。
 */
export async function createApiRequestError(response: Response): Promise<ApiRequestError> {
  let payload: unknown

  try {
    payload = await response.json()
  } catch {
    payload = undefined
  }

  const parsed = ApiErrorSchema.safeParse(payload)

  if (parsed.success) {
    return new ApiRequestError({
      statusCode: parsed.data.statusCode,
      code: parsed.data.code,
      message: parsed.data.message,
      requestId: parsed.data.requestId,
    })
  }

  return new ApiRequestError({
    statusCode: response.status,
    code: 'HTTP_ERROR',
    message: `请求失败（HTTP ${response.status}）`,
    requestId: undefined,
  })
}

/**
 * 把任意异常归一化成可展示的错误信息。
 */
export function toErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    return error.message
  }

  if (error instanceof Error) {
    return error.message
  }

  return '发生未知错误，请稍后重试。'
}
