<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { LoaderCircle } from 'lucide-vue-next'

import { createKnowledgeBase } from '@/api/tenants'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { queryKeys } from '@/composables/query-keys'
import { toErrorMessage } from '@/lib/http/api-error'

/** 知识库名称的最小长度，与契约保持一致。 */
const MIN_NAME_LENGTH = 2

const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  (event: 'created', knowledgeBaseId: string): void
}>()

const props = defineProps<{
  /** 当前租户，只有 OWNER / ADMIN 会打开该弹窗。 */
  tenantId: string
}>()

const queryClient = useQueryClient()

const name = ref('')

const description = ref('')

const canSubmit = computed(
  () => props.tenantId.length > 0 && name.value.trim().length >= MIN_NAME_LENGTH,
)

const createMutation = useMutation({
  mutationFn: () =>
    createKnowledgeBase(props.tenantId, {
      name: name.value.trim(),

      // 空描述不提交，避免写入无意义的空字符串。
      description: description.value.trim() || undefined,
    }),
  onSuccess: async (result) => {
    // read / write 两份列表都要刷新，否则上传弹窗看不到新建的知识库。
    await queryClient.invalidateQueries({
      queryKey: queryKeys.knowledgeBases(props.tenantId, 'read'),
    })

    await queryClient.invalidateQueries({
      queryKey: queryKeys.knowledgeBases(props.tenantId, 'write'),
    })

    emit('created', result.knowledgeBase.id)

    open.value = false
  },
})

const errorMessage = computed(() => {
  const error = createMutation.error.value

  return error ? toErrorMessage(error) : null
})

async function handleSubmit(): Promise<void> {
  if (!canSubmit.value) {
    return
  }

  try {
    await createMutation.mutateAsync()
  } catch {
    // 错误由 errorMessage 统一展示。
  }
}

watch(open, (value) => {
  if (!value) {
    return
  }

  name.value = ''
  description.value = ''
  createMutation.reset()
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>新建知识库</DialogTitle>
        <DialogDescription>
          知识库用于隔离不同主题的文档，成员可在创建后单独管理。
        </DialogDescription>
      </DialogHeader>

      <div class="flex flex-col gap-2">
        <Label for="knowledge-base-name">名称</Label>
        <Input
          id="knowledge-base-name"
          v-model="name"
          placeholder="例如：产品手册"
          :disabled="createMutation.isPending.value"
        />
        <p class="text-xs text-muted-foreground">名称至少 {{ MIN_NAME_LENGTH }} 个字符。</p>
      </div>

      <div class="flex flex-col gap-2">
        <Label for="knowledge-base-description">描述</Label>
        <Textarea
          id="knowledge-base-description"
          v-model="description"
          placeholder="简单描述该知识库收录的文档范围（可选）"
          :disabled="createMutation.isPending.value"
        />
      </div>

      <Alert v-if="errorMessage" variant="destructive">
        <AlertDescription>{{ errorMessage }}</AlertDescription>
      </Alert>

      <DialogFooter>
        <Button variant="outline" :disabled="createMutation.isPending.value" @click="open = false">
          取消
        </Button>
        <Button :disabled="!canSubmit || createMutation.isPending.value" @click="handleSubmit">
          <LoaderCircle v-if="createMutation.isPending.value" class="animate-spin" />
          创建知识库
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
