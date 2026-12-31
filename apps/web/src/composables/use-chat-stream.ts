import { computed, ref } from 'vue'
import type { ComputedRef } from 'vue'
import { useInfiniteQuery, useQueryClient } from '@tanstack/vue-query'

import type { Message } from '@knowledge-rag/contracts'

import { listMessages, streamMessage } from '@/api/conversations'
import { toErrorMessage } from '@/lib/http/api-error'
import { createIdempotencyKey } from '@/lib/idempotency'

import { queryKeys } from './query-keys'

const MESSAGE_PAGE_SIZE = 30

export function useConversationMessages(
  tenantId: ComputedRef<string | null>,
  conversationId: ComputedRef<string | null>,
) {
  const query = useInfiniteQuery({
    queryKey: computed(() =>
      queryKeys.messages(tenantId.value ?? 'unselected', conversationId.value ?? 'none'),
    ),
    queryFn: ({ pageParam }) => {
      const currentTenantId = tenantId.value
      const currentConversationId = conversationId.value

      if (!currentTenantId || !currentConversationId) {
        throw new Error('尚未选择会话')
      }

      return listMessages({
        tenantId: currentTenantId,
        conversationId: currentConversationId,
        limit: MESSAGE_PAGE_SIZE,
        ...(pageParam ? { beforeSequence: pageParam } : {}),
      })
    },
    initialPageParam: null as number | null,
    getNextPageParam: (lastPage) => lastPage.nextBeforeSequence,
    enabled: computed(() => tenantId.value !== null && conversationId.value !== null),
  })

  /**
   * 后端每页按 sequence 升序返回最新的一段历史。
   * 越靠后的 page 越旧，需要反转后再拼接才是自上而下的正确顺序。
   */
  const messages = computed<Message[]>(() => {
    const pages = query.data.value?.pages ?? []

    return [...pages].reverse().flatMap((page) => page.items)
  })

  return {
    query,
    messages,
    hasOlderMessages: computed(() => query.hasNextPage.value),
    isLoadingOlder: computed(() => query.isFetchingNextPage.value),
    loadOlderMessages: () => query.fetchNextPage(),
    isPending: computed(() => query.isPending.value),
  }
}

export interface UseChatStreamOptions {
  tenantId: ComputedRef<string | null>
  conversationId: ComputedRef<string | null>
}

/**
 * 流式对话状态机。
 *
 * 只负责「正在生成」这一小段临时状态：
 * - 用户消息与助手增量文本先在本地渲染；
 * - 收到 answer.completed 后以服务端持久化结果为准，失效并重新拉取消息与会话列表。
 */
export function useChatStream(options: UseChatStreamOptions) {
  const queryClient = useQueryClient()

  const isStreaming = ref(false)

  const liveUserContent = ref<string | null>(null)

  const liveAssistantText = ref('')

  const liveError = ref<string | null>(null)

  let controller: AbortController | null = null

  const canSend = computed(
    () =>
      options.tenantId.value !== null &&
      options.conversationId.value !== null &&
      !isStreaming.value,
  )

  function resetLiveState(): void {
    liveUserContent.value = null
    liveAssistantText.value = ''
    liveError.value = null
  }

  async function refreshConversationData(
    tenantId: string,
    conversationId: string,
  ): Promise<void> {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.messages(tenantId, conversationId),
    })

    await queryClient.invalidateQueries({
      queryKey: queryKeys.conversations(tenantId),
    })
  }

  async function send(content: string): Promise<void> {
    const tenantId = options.tenantId.value
    const conversationId = options.conversationId.value

    if (!tenantId || !conversationId || isStreaming.value) {
      return
    }

    isStreaming.value = true
    liveError.value = null
    liveUserContent.value = content
    liveAssistantText.value = ''

    controller = new AbortController()

    let completed = false

    try {
      const events = streamMessage({
        tenantId,
        conversationId,
        content,
        idempotencyKey: createIdempotencyKey(),
        signal: controller.signal,
      })

      for await (const event of events) {
        switch (event.event) {
          case 'generation.started':
            break

          case 'answer.delta':
            liveAssistantText.value += event.data.delta
            break

          case 'answer.completed':
            completed = true
            // 以服务端持久化结果为准，清掉本地临时状态。
            await refreshConversationData(tenantId, conversationId)
            resetLiveState()
            break

          case 'generation.error':
            liveError.value = event.data.message
            break
        }
      }
    } catch (error) {
      if (controller.signal.aborted) {
        // 用户主动停止生成：后台仍会完成持久化，重新拉取即可看到最终结果。
        await refreshConversationData(tenantId, conversationId)
        resetLiveState()
      } else {
        liveError.value = toErrorMessage(error)
      }
    } finally {
      if (!completed && liveError.value !== null) {
        await refreshConversationData(tenantId, conversationId).catch(() => undefined)
      }

      isStreaming.value = false
      controller = null
    }
  }

  function stop(): void {
    controller?.abort()
  }

  return {
    isStreaming,
    liveUserContent,
    liveAssistantText,
    liveError,
    canSend,
    send,
    stop,
    resetLiveState,
  }
}
