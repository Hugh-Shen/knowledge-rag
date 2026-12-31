<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { BookMarked, LoaderCircle, MessagesSquare, Sparkles } from 'lucide-vue-next'

import type { GenerationCitation, Message } from '@knowledge-rag/contracts'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

import ChatComposer from './ChatComposer.vue'
import ChatMessageItem from './ChatMessageItem.vue'

const props = defineProps<{
  title: string | null
  scopeNames: string[]
  messages: Message[]
  messagesPending: boolean
  hasOlderMessages: boolean
  loadingOlder: boolean
  isStreaming: boolean
  liveUserContent: string | null
  liveAssistantText: string
  liveError: string | null
  composerDisabled: boolean
  hasConversation: boolean
}>()

const emit = defineEmits<{
  (event: 'loadOlder'): void
  (event: 'send', content: string): void
  (event: 'stop'): void
  (event: 'openCitation', payload: { evidenceId: string; citations: GenerationCitation[] }): void
}>()

const scrollContainer = ref<HTMLElement | null>(null)

function scrollToBottom(): void {
  const container = scrollContainer.value

  if (!container) {
    return
  }

  container.scrollTop = container.scrollHeight
}

// 新消息与流式增量都会改变高度，需要跟随滚动。
watch(
  () => [props.messages.length, props.liveAssistantText, props.isStreaming],
  () => nextTick(scrollToBottom),
)
</script>

<template>
  <section class="flex min-w-0 flex-1 flex-col bg-background">
    <header class="flex h-14 shrink-0 items-center gap-3 border-b bg-background/50 px-6 backdrop-blur-sm">
      <MessagesSquare class="size-4 text-primary/60" />

      <span class="min-w-0 flex-1 truncate text-sm font-bold tracking-tight">
        {{ props.title ?? '新的会话' }}
      </span>

      <div class="flex items-center gap-2">
        <div class="flex items-center gap-1 rounded-full bg-muted/60 px-2.5 py-1">
          <BookMarked class="size-3 text-muted-foreground" />
          <template v-if="props.scopeNames.length > 0">
            <span v-for="(name, idx) in props.scopeNames" :key="name" class="text-[10px] font-bold text-muted-foreground">
              {{ name }}{{ idx < props.scopeNames.length - 1 ? ',' : '' }}
            </span>
          </template>
          <span v-else class="text-[10px] font-bold text-muted-foreground uppercase">Global Scope</span>
        </div>
      </div>
    </header>

    <div ref="scrollContainer" class="flex-1 overflow-y-auto bg-slate-50/30">
      <div class="mx-auto flex w-full max-w-4xl flex-col gap-6 px-6 py-8">
        <template v-if="!props.hasConversation">
          <div
            class="flex flex-col items-center gap-4 py-32 text-center text-sm text-muted-foreground"
          >
            <div class="flex size-12 items-center justify-center rounded-2xl bg-muted/50">
              <Sparkles class="size-6 text-primary" />
            </div>
            <div class="space-y-1.5">
              <p class="text-base font-semibold text-foreground">开始一次基于知识库的问答</p>
              <p class="max-w-xs leading-relaxed">
                在左侧新建或选择一个会话，然后在下方输入你的问题，AI 会基于你的文档为你解答。
              </p>
            </div>
          </div>
        </template>

        <template v-else-if="props.messagesPending && !props.liveUserContent">
          <Skeleton v-for="index in 4" :key="index" class="h-16 w-full" />
        </template>

        <template v-else>
          <div v-if="props.hasOlderMessages" class="flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              class="text-muted-foreground"
              :disabled="props.loadingOlder"
              @click="emit('loadOlder')"
            >
              <LoaderCircle v-if="props.loadingOlder" class="animate-spin" />
              {{ props.loadingOlder ? '加载中…' : '加载更早的消息' }}
            </Button>
          </div>

          <ChatMessageItem
            v-for="message in props.messages"
            :key="message.id"
            :message="message"
            @open-citation="(payload) => emit('openCitation', payload)"
          />

          <div v-if="props.liveUserContent" class="flex w-full justify-end">
            <div
              class="max-w-[46rem] rounded-2xl bg-primary px-4 py-3 text-sm whitespace-pre-wrap text-primary-foreground"
            >
              {{ props.liveUserContent }}
            </div>
          </div>

          <div v-if="props.liveAssistantText" class="flex w-full justify-start">
            <div
              class="max-w-[46rem] rounded-2xl border bg-card px-4 py-3 text-sm whitespace-pre-wrap text-card-foreground"
            >
              {{ props.liveAssistantText }}
            </div>
          </div>
        </template>

        <Alert v-if="props.liveError" variant="destructive">
          <AlertDescription>{{ props.liveError }}</AlertDescription>
        </Alert>
      </div>
    </div>

    <div class="shrink-0 px-4 pb-6 pt-2">
      <div class="mx-auto w-full max-w-3xl">
        <ChatComposer
          :disabled="props.composerDisabled"
          :streaming="props.isStreaming"
          :placeholder="
            props.hasConversation
              ? '输入你的问题… (Enter 发送)'
              : '输入问题，发送后自动创建新会话… (Enter 发送)'
          "
          @send="(content) => emit('send', content)"
          @stop="emit('stop')"
        />
      </div>
    </div>
  </section>
</template>
