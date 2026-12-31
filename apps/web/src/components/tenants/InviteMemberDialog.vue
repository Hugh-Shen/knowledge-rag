<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMutation } from '@tanstack/vue-query'
import { Check, Copy, LoaderCircle } from 'lucide-vue-next'

import { createInvitation } from '@/api/tenants'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { toErrorMessage } from '@/lib/http/api-error'
import { formatDateTime } from '@/lib/format'

/** 可选的有效期天数。 */
const EXPIRY_OPTIONS = [1, 7, 30] as const

const DEFAULT_EXPIRY_DAYS = 7

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  tenantId: string
  tenantName: string
}>()

const expiresInDays = ref<number>(DEFAULT_EXPIRY_DAYS)

const copied = ref(false)

const invitationMutation = useMutation({
  mutationFn: () =>
    createInvitation(props.tenantId, {
      expiresInDays: expiresInDays.value,
    }),
})

/** 生成成功前为 null，成功后展示邀请码。 */
const invitation = computed(() => invitationMutation.data.value?.invitation ?? null)

const errorMessage = computed(() => {
  const error = invitationMutation.error.value

  return error ? toErrorMessage(error) : null
})

watch(open, (value) => {
  if (!value) {
    return
  }

  invitationMutation.reset()
  expiresInDays.value = DEFAULT_EXPIRY_DAYS
  copied.value = false
})

async function handleGenerate(): Promise<void> {
  copied.value = false

  try {
    await invitationMutation.mutateAsync()
  } catch {
    // 错误由 errorMessage 统一展示。
  }
}

async function handleCopy(): Promise<void> {
  const code = invitation.value?.code

  if (!code) {
    return
  }

  try {
    await navigator.clipboard.writeText(code)
    copied.value = true
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>生成邀请码</DialogTitle>
        <DialogDescription>
          新成员使用邀请码注册后，会以只读身份加入「{{ tenantName }}」。
        </DialogDescription>
      </DialogHeader>

      <template v-if="invitation">
        <div class="flex flex-col gap-2">
          <Label>邀请码</Label>
          <div class="flex items-center gap-2">
            <code
              class="flex-1 truncate rounded-md border bg-muted px-3 py-2 font-mono text-base tracking-widest"
            >
              {{ invitation.code }}
            </code>
            <Button variant="outline" size="sm" @click="handleCopy">
              <Check v-if="copied" class="size-4" />
              <Copy v-else class="size-4" />
              {{ copied ? '已复制' : '复制' }}
            </Button>
          </div>
        </div>

        <p class="text-sm text-muted-foreground">
          有效期至 {{ formatDateTime(invitation.expiresAt) }}，过期后不能再用于注册。
        </p>

        <Button variant="outline" :disabled="invitationMutation.isPending.value" @click="handleGenerate">
          <LoaderCircle v-if="invitationMutation.isPending.value" class="animate-spin" />
          重新生成
        </Button>
      </template>

      <template v-else>
        <div class="flex flex-col gap-2">
          <Label>有效期</Label>
          <div class="flex items-center gap-2">
            <Button
              v-for="days in EXPIRY_OPTIONS"
              :key="days"
              :variant="days === expiresInDays ? 'default' : 'outline'"
              size="sm"
              @click="expiresInDays = days"
            >
              {{ days }} 天
            </Button>
          </div>
        </div>

        <Alert v-if="errorMessage" variant="destructive">
          <AlertDescription>{{ errorMessage }}</AlertDescription>
        </Alert>

        <Button :disabled="invitationMutation.isPending.value" @click="handleGenerate">
          <LoaderCircle v-if="invitationMutation.isPending.value" class="animate-spin" />
          生成邀请码
        </Button>
      </template>
    </DialogContent>
  </Dialog>
</template>
