<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { LoaderCircle } from 'lucide-vue-next'

import type { GenerationCitation } from '@knowledge-rag/contracts'

import ChatWorkspace from '@/components/chat/ChatWorkspace.vue'
import CitationSheet from '@/components/chat/CitationSheet.vue'
import ConversationSidebar from '@/components/conversations/ConversationSidebar.vue'
import DocumentUploadDialog from '@/components/documents/DocumentUploadDialog.vue'
import AppHeader from '@/components/layout/AppHeader.vue'
import CreateKnowledgeBaseDialog from '@/components/tenants/CreateKnowledgeBaseDialog.vue'
import { useChatStream, useConversationMessages } from '@/composables/use-chat-stream'
import { useConversation, useConversationList } from '@/composables/use-conversations'
import { bootstrapSession, useSession } from '@/composables/use-session'
import { useTenantContext } from '@/composables/use-tenant-context'

const route = useRoute()

const router = useRouter()

const { sessionInitialized } = useSession()

const { activeTenantId, activeKnowledgeBaseId, retrievalScopeNames } = useTenantContext()

const tenantId = computed(() => activeTenantId.value)

/**
 * 会话通过 URL 表达，刷新页面后仍能恢复到同一个会话。
 */
const conversationId = computed(() => {
  const value = route.params.conversationId

  return typeof value === 'string' && value.length > 0 ? value : null
})

const {
  conversations,
  isPending: conversationsPending,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  createConversation,
  renameConversation,
  deleteConversation,
} = useConversationList(tenantId)

const { data: conversationDetail } = useConversation(tenantId, conversationId)

const {
  messages,
  isPending: messagesPending,
  hasOlderMessages,
  isLoadingOlder,
  loadOlderMessages,
} = useConversationMessages(tenantId, conversationId)

const { isStreaming, liveUserContent, liveAssistantText, liveError, send, stop } = useChatStream({
  tenantId,
  conversationId,
})

const uploadOpen = ref(false)

const createKnowledgeBaseOpen = ref(false)

const citationOpen = ref(false)

const highlightedEvidenceId = ref<string | null>(null)

const activeCitations = ref<GenerationCitation[]>([])

const title = computed(() => {
  if (!conversationId.value) {
    return null
  }

  return (
    conversationDetail.value?.title ??
    conversations.value.find((item) => item.id === conversationId.value)?.title ??
    null
  )
})

const createPending = computed(() => createConversation.isPending.value)

const renamePendingId = computed(
  () => renameConversation.variables.value?.conversationId ?? null,
)

const deletePendingId = computed(() => deleteConversation.variables.value ?? null)

const composerDisabled = computed(() => tenantId.value === null)

async function handleCreate(): Promise<void> {
  if (!tenantId.value) {
    return
  }

  const conversation = await createConversation.mutateAsync(undefined)

  await router.push({ name: 'conversation', params: { conversationId: conversation.id } })
}

function handleSelect(targetId: string): void {
  if (targetId === conversationId.value) {
    return
  }

  void router.push({ name: 'conversation', params: { conversationId: targetId } })
}

async function handleRename(payload: { conversationId: string; title: string }): Promise<void> {
  await renameConversation.mutateAsync(payload)
}

async function handleRemove(targetId: string): Promise<void> {
  await deleteConversation.mutateAsync(targetId)

  if (targetId === conversationId.value) {
    await router.push({ name: 'chat' })
  }
}

/**
 * 首个问题发送时自动创建会话再推送路由，
 * 这样用户不需要先手动新建就能直接提问。
 */
async function handleSend(content: string): Promise<void> {
  if (!tenantId.value) {
    return
  }

  if (!conversationId.value) {
    const conversation = await createConversation.mutateAsync(undefined)

    await router.push({ name: 'conversation', params: { conversationId: conversation.id } })

    await nextTick()
  }

  await send(content)
}

function handleOpenCitation(payload: {
  evidenceId: string
  citations: GenerationCitation[]
}): void {
  activeCitations.value = payload.citations
  highlightedEvidenceId.value = payload.evidenceId
  citationOpen.value = true
}

/**
 * 上传弹窗里发现当前组织还没有可写知识库时，
 * 关闭上传弹窗并转到新建知识库弹窗。
 */
function handleRequestCreateKnowledgeBase(): void {
  uploadOpen.value = false
  createKnowledgeBaseOpen.value = true
}

/**
 * 新建完成后把新知识库设为当前检索范围，
 * 再回到上传弹窗，让用户接着上传文档。
 */
function handleKnowledgeBaseCreated(knowledgeBaseId: string): void {
  activeKnowledgeBaseId.value = knowledgeBaseId
  uploadOpen.value = true
}

onMounted(() => {
  void bootstrapSession()
})
</script>

<template>
  <div class="flex h-full flex-col">
    <AppHeader @upload="uploadOpen = true" />

    <div v-if="!sessionInitialized" class="flex flex-1 items-center justify-center">
      <LoaderCircle class="size-5 animate-spin text-muted-foreground" />
    </div>

    <div v-else class="flex min-h-0 flex-1">
      <ConversationSidebar
        :conversations="conversations"
        :pending="conversationsPending"
        :has-next-page="hasNextPage"
        :loading-more="isFetchingNextPage"
        :active-conversation-id="conversationId"
        :create-pending="createPending"
        :rename-pending-id="renamePendingId"
        :delete-pending-id="deletePendingId"
        @create="handleCreate"
        @select="handleSelect"
        @rename="handleRename"
        @remove="handleRemove"
        @load-more="fetchNextPage"
      />

      <ChatWorkspace
        :title="title"
        :scope-names="retrievalScopeNames"
        :messages="messages"
        :messages-pending="messagesPending"
        :has-older-messages="hasOlderMessages"
        :loading-older="isLoadingOlder"
        :is-streaming="isStreaming"
        :live-user-content="liveUserContent"
        :live-assistant-text="liveAssistantText"
        :live-error="liveError"
        :composer-disabled="composerDisabled"
        :has-conversation="conversationId !== null"
        @load-older="loadOlderMessages"
        @send="handleSend"
        @stop="stop"
        @open-citation="handleOpenCitation"
      />
    </div>

    <DocumentUploadDialog
      v-model:open="uploadOpen"
      :tenant-id="tenantId"
      :preferred-knowledge-base-id="activeKnowledgeBaseId"
      @request-create="handleRequestCreateKnowledgeBase"
    />

    <CreateKnowledgeBaseDialog
      v-if="tenantId"
      v-model:open="createKnowledgeBaseOpen"
      :tenant-id="tenantId"
      @created="handleKnowledgeBaseCreated"
    />

    <CitationSheet
      v-model:open="citationOpen"
      :citations="activeCitations"
      :highlighted-evidence-id="highlightedEvidenceId"
    />
  </div>
</template>
