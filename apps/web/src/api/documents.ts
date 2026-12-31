import {
  DeleteDocumentResponseSchema,
  DocumentListResponseSchema,
  DocumentUploadResultSchema,
} from '@knowledge-rag/contracts'
import type {
  DeleteDocumentResponse,
  DocumentListResponse,
  DocumentUploadResult,
} from '@knowledge-rag/contracts'

import { requestJson } from '@/lib/http/client'
import { ApiRequestError } from '@/lib/http/api-error'
import { API_BASE_URL } from '@/lib/http/config'
import { getAccessToken } from '@/lib/http/session'

function documentsBasePath(tenantId: string, knowledgeBaseId: string): string {
  return `/tenants/${tenantId}/knowledge-bases/${knowledgeBaseId}/documents`
}

export async function listDocuments(
  tenantId: string,
  knowledgeBaseId: string,
  limit?: number,
): Promise<DocumentListResponse> {
  return requestJson(
    {
      path: documentsBasePath(tenantId, knowledgeBaseId),
      query: { limit },
    },
    DocumentListResponseSchema,
  )
}

export interface UploadDocumentParams {
  tenantId: string
  knowledgeBaseId: string
  file: File
  idempotencyKey: string
}

export async function uploadDocument(
  params: UploadDocumentParams,
): Promise<DocumentUploadResult> {
  const formData = new FormData()

  formData.append('file', params.file)

  return requestJson(
    {
      path: documentsBasePath(params.tenantId, params.knowledgeBaseId),
      method: 'POST',
      formData,
      headers: {
        'Idempotency-Key': params.idempotencyKey,
      },
    },
    DocumentUploadResultSchema,
  )
}

export interface UploadDocumentProgressParams extends UploadDocumentParams {
  onProgress?: (percent: number) => void
}

function extractErrorMessage(rawBody: string, status: number): string {
  try {
    const payload: unknown = JSON.parse(rawBody)

    if (payload && typeof payload === 'object' && 'message' in payload) {
      const message = (payload as { message?: unknown }).message

      if (typeof message === 'string' && message.length > 0) {
        return message
      }
    }
  } catch {
    // 非 JSON 响应，走下面的兜底提示。
  }

  return `上传失败（HTTP ${status}）`
}

/**
 * 带进度的文件上传。
 *
 * fetch 无法上报上传进度，这里使用 XMLHttpRequest；
 * 鉴权与幂等键的用法与统一客户端保持一致。
 */
export function uploadDocumentWithProgress(
  params: UploadDocumentProgressParams,
): Promise<DocumentUploadResult> {
  return new Promise<DocumentUploadResult>((resolve, reject) => {
    const request = new XMLHttpRequest()

    request.open('POST', `${API_BASE_URL}${documentsBasePath(params.tenantId, params.knowledgeBaseId)}`)

    request.withCredentials = true

    const accessToken = getAccessToken()

    if (accessToken) {
      request.setRequestHeader('Authorization', `Bearer ${accessToken}`)
    }

    request.setRequestHeader('Idempotency-Key', params.idempotencyKey)

    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0) {
        params.onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
    })

    request.addEventListener('load', () => {
      if (request.status >= 200 && request.status < 300) {
        try {
          resolve(DocumentUploadResultSchema.parse(JSON.parse(request.responseText)))
        } catch (error) {
          reject(error)
        }

        return
      }

      reject(
        new ApiRequestError({
          statusCode: request.status,
          code: 'UPLOAD_FAILED',
          message: extractErrorMessage(request.responseText, request.status),
          requestId: undefined,
        }),
      )
    })

    request.addEventListener('error', () => {
      reject(
        new ApiRequestError({
          statusCode: 0,
          code: 'NETWORK_ERROR',
          message: '网络异常，上传失败。',
          requestId: undefined,
        }),
      )
    })

    const formData = new FormData()

    formData.append('file', params.file)

    request.send(formData)
  })
}

export interface ReindexDocumentVersionParams {
  tenantId: string
  knowledgeBaseId: string
  documentId: string
  documentVersionId: string
  idempotencyKey: string
}

export async function reindexDocumentVersion(
  params: ReindexDocumentVersionParams,
): Promise<DocumentUploadResult> {
  return requestJson(
    {
      path: `${documentsBasePath(params.tenantId, params.knowledgeBaseId)}/${params.documentId}/versions/${params.documentVersionId}/reindex`,
      method: 'POST',
      headers: {
        'Idempotency-Key': params.idempotencyKey,
      },
    },
    DocumentUploadResultSchema,
  )
}

export async function renameDocument(
  tenantId: string,
  knowledgeBaseId: string,
  documentId: string,
  name: string,
): Promise<DocumentListResponse[number]> {
  return requestJson(
    {
      path: `${documentsBasePath(tenantId, knowledgeBaseId)}/${documentId}`,
      method: 'PATCH',
      json: { name },
    },
    DocumentListResponseSchema.element,
  )
}

export async function deleteDocument(
  tenantId: string,
  knowledgeBaseId: string,
  documentId: string,
): Promise<DeleteDocumentResponse> {
  return requestJson(
    {
      path: `${documentsBasePath(tenantId, knowledgeBaseId)}/${documentId}`,
      method: 'DELETE',
    },
    DeleteDocumentResponseSchema,
  )
}
