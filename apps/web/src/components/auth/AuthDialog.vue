<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { LoaderCircle } from 'lucide-vue-next'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSession } from '@/composables/use-session'
import { toErrorMessage } from '@/lib/http/api-error'

type AuthMode = 'login' | 'register'

const open = defineModel<boolean>('open', { default: false })

const props = withDefaults(
  defineProps<{
    initialMode?: AuthMode
  }>(),
  {
    initialMode: 'login',
  },
)

const { login, register } = useSession()

const mode = ref<AuthMode>(props.initialMode)

const email = ref('')
const password = ref('')
const displayName = ref('')
const tenantName = ref('')
const invitationCode = ref('')

const formError = ref<string | null>(null)

const activeMutation = computed(() => (mode.value === 'login' ? login : register))

const isPending = computed(() => activeMutation.value.isPending.value)

const errorMessage = computed(() => {
  if (formError.value) {
    return formError.value
  }

  const mutationError = activeMutation.value.error.value

  return mutationError ? toErrorMessage(mutationError) : null
})

watch(open, (value) => {
  if (!value) {
    return
  }

  mode.value = props.initialMode
  formError.value = null
  password.value = ''
  invitationCode.value = ''
})

function switchMode(): void {
  mode.value = mode.value === 'login' ? 'register' : 'login'
  formError.value = null
}

function validate(): string | null {
  if (!email.value.trim()) {
    return '请填写邮箱。'
  }

  if (mode.value === 'login') {
    if (!password.value) {
      return '请填写密码。'
    }

    return null
  }

  if (password.value.length < 15) {
    return '密码至少需要 15 个字符。'
  }

  if (!displayName.value.trim()) {
    return '请填写显示名称。'
  }

  // 邀请码和组织名称二选一：
  // 填邀请码加入已有组织，否则必须提供新组织名称。
  if (!invitationCode.value.trim() && !tenantName.value.trim()) {
    return '请填写组织名称，或填写邀请码加入已有组织。'
  }

  if (tenantName.value.trim() && tenantName.value.trim().length < 2) {
    return '组织名称至少需要 2 个字符。'
  }

  return null
}

async function handleSubmit(): Promise<void> {
  const validationError = validate()

  if (validationError) {
    formError.value = validationError
    return
  }

  formError.value = null

  try {
    if (mode.value === 'login') {
      await login.mutateAsync({
        email: email.value.trim(),
        password: password.value,
      })
    } else {
      const code = invitationCode.value.trim()

      await register.mutateAsync({
        email: email.value.trim(),
        password: password.value,
        displayName: displayName.value.trim(),

        // 有邀请码时由服务端决定所属租户，不再提交组织名称。
        ...(code ? { invitationCode: code } : { tenantName: tenantName.value.trim() }),
      })
    }

    open.value = false
  } catch {
    // 具体错误由 errorMessage 计算属性从 mutation 中读取并展示。
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ mode === 'login' ? '登录' : '注册' }}</DialogTitle>
        <DialogDescription>
          {{
            mode === 'login'
              ? '登录后即可查看你的会话历史与知识库对话。'
              : '填写邀请码可加入已有组织，不填则创建一个新组织。'
          }}
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit.prevent="handleSubmit">
        <div class="flex flex-col gap-2">
          <Label for="auth-email">邮箱</Label>
          <Input
            id="auth-email"
            v-model="email"
            type="email"
            autocomplete="email"
            placeholder="you@example.com"
            :disabled="isPending"
          />
        </div>

        <div class="flex flex-col gap-2">
          <Label for="auth-password">密码</Label>
          <Input
            id="auth-password"
            v-model="password"
            type="password"
            :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
            :placeholder="mode === 'login' ? '请输入密码' : '至少 15 个字符'"
            :disabled="isPending"
          />
        </div>

        <template v-if="mode === 'register'">
          <div class="flex flex-col gap-2">
            <Label for="auth-display-name">显示名称</Label>
            <Input id="auth-display-name" v-model="displayName" :disabled="isPending" />
          </div>

          <div class="flex flex-col gap-2">
            <Label for="auth-invitation-code">邀请码（可选）</Label>
            <Input
              id="auth-invitation-code"
              v-model="invitationCode"
              placeholder="填写后只读加入该组织"
              :disabled="isPending"
            />
            <p class="text-xs text-muted-foreground">
              邀请码由组织管理员生成，并存在有效期。
            </p>
          </div>

          <div class="flex flex-col gap-2">
            <Label for="auth-tenant-name">组织名称</Label>
            <Input
              id="auth-tenant-name"
              v-model="tenantName"
              :placeholder="invitationCode.trim() ? '填写邀请码后可留空' : '输入新组织名称'"
              :disabled="isPending || invitationCode.trim().length > 0"
            />
          </div>
        </template>

        <Alert v-if="errorMessage" variant="destructive">
          <AlertDescription>{{ errorMessage }}</AlertDescription>
        </Alert>

        <Button type="submit" :disabled="isPending">
          <LoaderCircle v-if="isPending" class="animate-spin" />
          {{ mode === 'login' ? '登录' : '注册' }}
        </Button>

        <button
          type="button"
          class="text-sm text-muted-foreground underline-offset-4 hover:underline"
          @click="switchMode"
        >
          {{ mode === 'login' ? '还没有账号？立即注册' : '已有账号？返回登录' }}
        </button>
      </form>
    </DialogContent>
  </Dialog>
</template>
