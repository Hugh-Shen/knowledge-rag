import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import type { Conversation } from '@knowledge-rag/contracts'

import {
  createConversation as createConversationRequest,
  deleteConversation as deleteConversationRequest,
  getConversation,
  listConversations,
  updateConversationTitle as updateConversationTitleRequest,
} from '@/api/conversations'

import { queryKeys } from './query-keys'

const CONVERSATION_PAGE_SIZE = 20

export function useConversationList(tenantId: ComputedRef<string | null>) {
  const queryClient = useQueryClient()

  const conversationsQueryKey = computed(() =>
    queryKeys.conversations(tenantId.value ?? 'unselected'),
  )

  const query = useInfiniteQuery({
    queryKey: conversationsQueryKey,
    queryFn: ({ pageParam }) => {
      const currentTenantId = tenantId.value

      if (!currentTenantId) {
        throw new Error('尚未选择租户')
      }

      return listConversations({
        tenantId: currentTenantId,
        limit: CONVERSATION_PAGE_SIZE,
        ...(pageParam ? { cursor: pageParam } : {}),
      })
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: computed(() => tenantId.value !== null),
  })

  const conversations = computed<Conversation[]>(
    () => query.data.value?.pages.flatMap((page) => page.items) ?? [],
  )

  const invalidateConversations = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: conversationsQueryKey.value })
  }

  const createMutation = useMutation({
    mutationFn: (title?: string) => {
      const currentTenantId = tenantId.value

      if (!currentTenantId) {
        throw new Error('尚未选择租户')
      }

      return createConversationRequest(currentTenantId, title ? { title } : {})
    },
    onSuccess: (conversation) => {
      queryClient.setQueryData(
        queryKeys.conversation(conversation.tenantId, conversation.id),
        conversation,
      )
    },
  })

  const renameMutation = useMutation({
    mutationFn: (input: { conversationId: string; title: string }) => {
      const currentTenantId = tenantId.value

      if (!currentTenantId) {
        throw new Error('尚未选择租户')
      }

      return updateConversationTitleRequest(currentTenantId, input.conversationId, {
        title: input.title,
      })
    },
    onSuccess: async (conversation) => {
      queryClient.setQueryData(
        queryKeys.conversation(conversation.tenantId, conversation.id),
        conversation,
      )

      await invalidateConversations()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (conversationId: string) => {
      const currentTenantId = tenantId.value

      if (!currentTenantId) {
        throw new Error('尚未选择租户')
      }

      return deleteConversationRequest(currentTenantId, conversationId)
    },
    onSuccess: async (_result, conversationId) => {
      queryClient.removeQueries({
        queryKey: queryKeys.conversation(tenantId.value ?? '', conversationId),
      })

      queryClient.removeQueries({
        queryKey: queryKeys.messages(tenantId.value ?? '', conversationId),
      })

      await invalidateConversations()
    },
  })

  return {
    query,
    conversations,
    hasNextPage: computed(() => query.hasNextPage.value),
    isFetchingNextPage: computed(() => query.isFetchingNextPage.value),
    fetchNextPage: () => query.fetchNextPage(),
    // 未选择租户时查询处于 disabled，isPending 仍为 true，需用 isLoading（isPending && isFetching）区分。
    isPending: computed(() => query.isLoading.value),
    createConversation: createMutation,
    renameConversation: renameMutation,
    deleteConversation: deleteMutation,
  }
}

/**
 * 读取单个会话详情。
 *
 * 用于直接访问 /c/:conversationId 时恢复标题等会话信息。
 */
export function useConversation(
  tenantId: ComputedRef<string | null>,
  conversationId: ComputedRef<string | null>,
) {
  return useQuery({
    queryKey: computed(() =>
      queryKeys.conversation(tenantId.value ?? 'unselected', conversationId.value ?? 'none'),
    ),
    queryFn: () => {
      const currentTenantId = tenantId.value
      const currentConversationId = conversationId.value

      if (!currentTenantId || !currentConversationId) {
        throw new Error('尚未选择会话')
      }

      return getConversation(currentTenantId, currentConversationId)
    },
    enabled: computed(() => tenantId.value !== null && conversationId.value !== null),
  })
}
