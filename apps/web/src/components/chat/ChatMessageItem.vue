<script setup lang="ts">
import { computed } from 'vue'
import { Quote } from 'lucide-vue-next'

import type { GenerationCitation, Message } from '@knowledge-rag/contracts'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  getAnswerStatusMeta,
  getMessageStatusMeta,
  parseAssistantStructuredContent,
} from '@/lib/chat-message'
import { cn } from '@/lib/utils'

const props = defineProps<{
  message: Message
}>()

const emit = defineEmits<{
  (event: 'openCitation', payload: { evidenceId: string; citations: GenerationCitation[] }): void
}>()

const isUser = computed(() => props.message.role === 'USER')

/**
 * 助手消息的最终内容以服务端 structuredContent 为准；
 * 历史数据解析失败时降级为纯文本。
 */
const structured = computed(() =>
  isUser.value ? null : parseAssistantStructuredContent(props.message.structuredContent),
)

const answer = computed(() => structured.value?.answer ?? null)

const answerStatusMeta = computed(() => (answer.value ? getAnswerStatusMeta(answer.value.status) : null))

const messageStatusMeta = computed(() => getMessageStatusMeta(props.message.status))

const answerText = computed(() => {
  const segments = answer.value?.segments ?? []

  if (segments.length > 0) {
    return segments.map((segment) => segment.content).join('\n\n')
  }

  return props.message.content
})

const citations = computed(() => structured.value?.citations ?? [])
</script>

<template>
  <div :class="cn('flex w-full', isUser ? 'justify-end' : 'justify-start')">
    <div class="max-w-[46rem] space-y-2">
      <div
        :class="
          cn(
            'rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed shadow-sm transition-all',
            isUser
              ? 'bg-primary text-primary-foreground shadow-primary/10'
              : 'border bg-card text-card-foreground shadow-black/[0.02]',
          )
        "
      >
        {{ isUser ? props.message.content : answerText }}
      </div>

      <template v-if="!isUser">
        <div v-if="answerStatusMeta || messageStatusMeta" class="flex flex-wrap items-center gap-1.5">
          <Badge v-if="messageStatusMeta" :variant="messageStatusMeta.variant">
            {{ messageStatusMeta.label }}
          </Badge>

          <Badge v-if="answerStatusMeta" :variant="answerStatusMeta.variant">
            {{ answerStatusMeta.label }}
          </Badge>
        </div>

        <Alert
          v-if="answerStatusMeta && answerStatusMeta.description"
          :variant="answerStatusMeta.variant === 'warning' ? 'warning' : 'info'"
        >
          <AlertDescription>{{ answerStatusMeta.description }}</AlertDescription>
        </Alert>

        <Alert v-if="answer?.clarificationQuestion" variant="info">
          <AlertDescription>需要澄清：{{ answer.clarificationQuestion }}</AlertDescription>
        </Alert>

        <Alert v-if="answer && answer.uncertainties.length > 0" variant="warning">
          <AlertDescription>
            <span class="font-medium">不确定项：</span>
            <span v-for="item in answer.uncertainties" :key="item" class="mt-1 block">· {{ item }}</span>
          </AlertDescription>
        </Alert>

        <div v-if="citations.length > 0" class="flex flex-wrap items-center gap-1.5">
          <Button
            v-for="citation in citations"
            :key="citation.evidenceId"
            variant="outline"
            size="sm"
            class="h-7 gap-1.5 text-xs"
            @click="emit('openCitation', { evidenceId: citation.evidenceId, citations })"
          >
            <Quote class="size-3" />
            <span class="max-w-[16rem] truncate">{{ citation.documentName }}</span>
            <span class="text-muted-foreground">
              {{ citation.versionLabel ?? `v${citation.versionNumber}` }}
            </span>
          </Button>
        </div>
      </template>
    </div>
  </div>
</template>
