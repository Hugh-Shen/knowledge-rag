<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowUp, Square } from 'lucide-vue-next'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

const props = defineProps<{
  disabled: boolean
  streaming: boolean
  placeholder: string
}>()

const emit = defineEmits<{
  (event: 'send', content: string): void
  (event: 'stop'): void
}>()

const draft = ref('')

const canSubmit = computed(
  () => !props.disabled && !props.streaming && draft.value.trim().length > 0,
)

function submit(): void {
  const content = draft.value.trim()

  if (!canSubmit.value || !content) {
    return
  }

  draft.value = ''
  emit('send', content)
}

function handleKeydown(event: KeyboardEvent): void {
  // 输入法组合期间的 Enter 用于确认候选词，不能当作发送。
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    submit()
  }
}
</script>

<template>
  <div>
    <div
      class="flex items-end gap-3 rounded-2xl border bg-background p-3 shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all duration-300 focus-within:border-primary/30 focus-within:shadow-[0_8px_30px_rgb(0,0,0,0.08)] focus-within:ring-4 focus-within:ring-primary/5"
    >
      <Textarea
        v-model="draft"
        rows="1"
        :placeholder="props.placeholder"
        :disabled="props.disabled"
        class="max-h-60 min-h-[3rem] flex-1 resize-none border-0 bg-transparent px-2 py-2 text-base shadow-none focus-visible:ring-0 leading-relaxed"
        @keydown="handleKeydown"
      />

      <div class="flex shrink-0 items-center justify-center pb-0.5">
        <Button
          v-if="props.streaming"
          variant="outline"
          size="sm"
          class="h-10 rounded-xl border-dashed bg-background shadow-sm"
          @click="emit('stop')"
        >
          <Square class="size-3.5 fill-current text-primary" />
          <span class="ml-2 text-xs font-bold uppercase tracking-wider">Stop</span>
        </Button>

        <Button
          v-else
          size="icon"
          class="size-10 rounded-xl shadow-md shadow-primary/20 transition-all duration-200 active:scale-90 hover:translate-y-[-1px]"
          :class="canSubmit ? 'bg-primary hover:bg-primary/90' : 'bg-muted opacity-40'"
          :disabled="!canSubmit"
          @click="submit"
        >
          <ArrowUp class="size-5" />
          <span class="sr-only">发送</span>
        </Button>
      </div>
    </div>
  </div>
</template>
