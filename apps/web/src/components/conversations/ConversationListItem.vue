<script setup lang="ts">
import { ref } from 'vue'
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-vue-next'

import type { Conversation } from '@knowledge-rag/contracts'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { formatActivityTime } from '@/lib/format'

const props = defineProps<{
  conversation: Conversation
  active: boolean
  renamePending: boolean
  deletePending: boolean
}>()

const emit = defineEmits<{
  (event: 'select'): void
  (event: 'rename', title: string): void
  (event: 'remove'): void
}>()

const renameOpen = ref(false)

const deleteOpen = ref(false)

const titleDraft = ref('')

function openRename(): void {
  titleDraft.value = props.conversation.title
  renameOpen.value = true
}

function submitRename(): void {
  const title = titleDraft.value.trim()

  if (!title) {
    return
  }

  emit('rename', title)
  renameOpen.value = false
}

function confirmRemove(): void {
  emit('remove')
  deleteOpen.value = false
}
</script>

<template>
  <div
    :class="
      cn(
        'group flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-all duration-200',
        props.active
          ? 'border-primary/20 bg-background shadow-sm ring-1 ring-primary/10'
          : 'border-transparent bg-transparent hover:bg-muted/50',
      )
    "
    @click="emit('select')"
  >
    <div class="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/50 group-hover:bg-background transition-colors">
      <MessagesSquare class="size-4 text-muted-foreground/70" />
    </div>

    <div class="min-w-0 flex-1">
      <p :class="cn('truncate text-sm font-semibold tracking-tight transition-colors', props.active ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground')">
        {{ props.conversation.title }}
      </p>

      <p class="mt-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/50">
        {{ formatActivityTime(props.conversation.lastMessageAt) }}
      </p>
    </div>

    <DropdownMenu>
      <DropdownMenuTrigger as-child>
        <Button
          variant="ghost"
          size="icon"
          class="hidden size-6 shrink-0 group-hover:inline-flex"
          @click.stop
        >
          <MoreHorizontal class="size-4" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" class="w-36">
        <DropdownMenuItem @select="openRename">
          <Pencil class="size-4" />
          重命名
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" @select="deleteOpen = true">
          <Trash2 class="size-4" />
          删除
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  </div>

  <Dialog v-model:open="renameOpen">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>重命名会话</DialogTitle>
      </DialogHeader>

      <Input v-model="titleDraft" maxlength="120" @keydown.enter.prevent="submitRename" />

      <DialogFooter>
        <Button variant="outline" @click="renameOpen = false">取消</Button>
        <Button :disabled="props.renamePending || !titleDraft.trim()" @click="submitRename">
          保存
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>

  <Dialog v-model:open="deleteOpen">
    <DialogContent class="sm:max-w-sm">
      <DialogHeader>
        <DialogTitle>删除会话</DialogTitle>
        <DialogDescription>
          删除后该会话及其消息将不可恢复，确定要删除「{{ props.conversation.title }}」吗？
        </DialogDescription>
      </DialogHeader>

      <DialogFooter>
        <Button variant="outline" @click="deleteOpen = false">取消</Button>
        <Button variant="destructive" :disabled="props.deletePending" @click="confirmRemove">
          删除
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
