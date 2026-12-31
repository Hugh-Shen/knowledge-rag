import {
  ConversationListResponseSchema,
  ConversationSchema,
  DeleteConversationResponseSchema,
  MessageListResponseSchema,
} from '@knowledge-rag/contracts'
import type {
  Conversation,
  ConversationListResponse,
  ConversationStreamEvent,
  CreateConversationRequest,
  DeleteConversationResponse,
  MessageListResponse,
  UpdateConversationRequest,
} from '@knowledge-rag/contracts'

import { apiFetch, requestJson } from '@/lib/http/client'
import { ApiRequestError, createApiRequestError } from '@/lib/http/api-error'
import { parseSseBlock, parseStreamEvent } from '@/api/sse'

function conversationBasePath(tenantId: string): string {
  return `/tenants/${tenantId}/conversations`
}

export interface ListConversationsParams {
  tenantId: string
  limit?: number
  cursor?: string
}

export async function listConversations(
  params: ListConversationsParams,
): Promise<ConversationListResponse> {
  return requestJson(
    {
      path: conversationBasePath(params.tenantId),
      query: {
        limit: params.limit,
        cursor: params.cursor,
      },
    },
    ConversationListResponseSchema,
  )
}

export async function createConversation(
  tenantId: string,
  request: CreateConversationRequest = {},
): Promise<Conversation> {
  return requestJson(
    {
      path: conversationBasePath(tenantId),
      method: 'POST',
      json: request,
    },
    ConversationSchema,
  )
}

export async function getConversation(
  tenantId: string,
  conversationId: string,
): Promise<Conversation> {
  return requestJson(
    { path: `${conversationBasePath(tenantId)}/${conversationId}` },
    ConversationSchema,
  )
}

export async function updateConversationTitle(
  tenantId: string,
  conversationId: string,
  request: UpdateConversationRequest,
): Promise<Conversation> {
  return requestJson(
    {
      path: `${conversationBasePath(tenantId)}/${conversationId}`,
      method: 'PATCH',
      json: request,
    },
    ConversationSchema,
  )
}

export async function deleteConversation(
  tenantId: string,
  conversationId: string,
): Promise<DeleteConversationResponse> {
  return requestJson(
    {
      path: `${conversationBasePath(tenantId)}/${conversationId}`,
      method: 'DELETE',
    },
    DeleteConversationResponseSchema,
  )
}

export interface ListMessagesParams {
  tenantId: string
  conversationId: string
  limit?: number
  beforeSequence?: number
}

export async function listMessages(params: ListMessagesParams): Promise<MessageListResponse> {
  return requestJson(
    {
      path: `${conversationBasePath(params.tenantId)}/${params.conversationId}/messages`,
      query: {
        limit: params.limit,
        beforeSequence: params.beforeSequence,
      },
    },
    MessageListResponseSchema,
  )
}

export interface StreamMessageParams {
  tenantId: string
  conversationId: string
  content: string
  idempotencyKey: string
  asOf?: string
  signal?: AbortSignal
}

/**
 * 流式发送消息。
 *
 * 使用 POST + Fetch Streaming，因此可以携带 JSON Body、Authorization 与 Idempotency-Key。
 * 调用方通过 AbortSignal 取消读取以停止生成展示。
 */
export async function* streamMessage(
  params: StreamMessageParams,
): AsyncGenerator<ConversationStreamEvent> {
  const response = await apiFetch({
    path: `${conversationBasePath(params.tenantId)}/${params.conversationId}/messages/stream`,
    method: 'POST',
    json: {
      content: params.content,
      ...(params.asOf ? { asOf: params.asOf } : {}),
    },
    headers: {
      'Idempotency-Key': params.idempotencyKey,
    },
    ...(params.signal ? { signal: params.signal } : {}),
  })

  if (!response.ok) {
    throw await createApiRequestError(response)
  }

  if (!response.body) {
    throw new ApiRequestError({
      statusCode: 500,
      code: 'EMPTY_STREAM',
      message: '服务端未返回流式响应。',
      requestId: undefined,
    })
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()

  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()

      if (done) {
        break
      }

      buffer += value

      let separatorIndex = buffer.indexOf('\n\n')

      while (separatorIndex !== -1) {
        const rawBlock = buffer.slice(0, separatorIndex)

        buffer = buffer.slice(separatorIndex + 2)

        const block = parseSseBlock(rawBlock)

        if (block) {
          const event = parseStreamEvent(block)

          if (event) {
            yield event
          }
        }

        separatorIndex = buffer.indexOf('\n\n')
      }
    }
  } finally {
    reader.releaseLock()
  }
}
