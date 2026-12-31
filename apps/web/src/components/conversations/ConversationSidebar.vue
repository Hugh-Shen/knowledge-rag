<script setup lang="ts">
import { MessagesSquare, Plus } from 'lucide-vue-next'

import type { Conversation } from '@knowledge-rag/contracts'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

import ConversationListItem from './ConversationListItem.vue'

const props = defineProps<{
  conversations: Conversation[]
  pending: boolean
  hasNextPage: boolean
  loadingMore: boolean
  activeConversationId: string | null
  createPending: boolean
  renamePendingId: string | null
  deletePendingId: string | null
}>()

const emit = defineEmits<{
  (event: 'create'): void
  (event: 'select', conversationId: string): void
  (event: 'rename', payload: { conversationId: string; title: string }): void
  (event: 'remove', conversationId: string): void
  (event: 'loadMore'): void
}>()
</script>

<template>
  <aside class="flex w-72 shrink-0 flex-col border-r bg-[#f9fafb]">
    <div class="px-4 py-4">
      <h2 class="text-xs font-bold uppercase tracking-widest text-muted-foreground/80">会话历史</h2>
    </div>

    <div class="px-3 pb-4">
      <Button
        variant="outline"
        class="w-full justify-start gap-2.5 rounded-xl border-dashed bg-background/50 hover:bg-background hover:border-primary/50 transition-all duration-200"
        :disabled="props.createPending"
        @click="emit('create')"
      >
        <Plus class="size-4 text-primary" />
        <span class="font-semibold text-sm">新建对话</span>
      </Button>
    </div>

    <div class="flex-1 overflow-y-auto px-3 pb-6 space-y-1">
      <div v-if="props.pending" class="flex flex-col gap-2">
        <Skeleton v-for="index in 6" :key="index" class="h-14 w-full" />
      </div>

      <div
        v-else-if="props.conversations.length === 0"
        class="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-muted-foreground"
      >
        <MessagesSquare class="size-5" />
        <p>还没有会话，点击上方新建一个开始提问。</p>
      </div>

      <template v-else>
        <div class="flex flex-col gap-2">
          <ConversationListItem
            v-for="conversation in props.conversations"
            :key="conversation.id"
            :conversation="conversation"
            :active="conversation.id === props.activeConversationId"
            :rename-pending="props.renamePendingId === conversation.id"
            :delete-pending="props.deletePendingId === conversation.id"
            @select="emit('select', conversation.id)"
            @rename="(title) => emit('rename', { conversationId: conversation.id, title })"
            @remove="emit('remove', conversation.id)"
          />
        </div>

        <Button
          v-if="props.hasNextPage"
          variant="ghost"
          size="sm"
          class="mt-2 w-full text-muted-foreground"
          :disabled="props.loadingMore"
          @click="emit('loadMore')"
        >
          {{ props.loadingMore ? '加载中…' : '加载更多' }}
        </Button>
      </template>
    </div>
  </aside>
</template>
