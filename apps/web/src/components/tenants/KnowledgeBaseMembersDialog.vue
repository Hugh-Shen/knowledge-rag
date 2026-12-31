<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { Check, ChevronDown, LoaderCircle, Trash2, UserPlus } from 'lucide-vue-next'

import type {
  KnowledgeBaseMemberSummary,
  KnowledgeBaseRole,
  TenantMemberSummary,
} from '@knowledge-rag/contracts'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  addKnowledgeBaseMember,
  listKnowledgeBaseMembers,
  listKnowledgeBases,
  listTenantMembers,
  removeKnowledgeBaseMember,
  updateKnowledgeBaseMemberRole,
} from '@/api/tenants'
import { queryKeys } from '@/composables/query-keys'
import { toErrorMessage } from '@/lib/http/api-error'

const ROLE_LABEL: Record<KnowledgeBaseRole, string> = {
  ADMIN: '管理员',
  EDITOR: '编辑者',
  VIEWER: '只读',
}

/** 租户 OWNER / ADMIN 可以分配全部知识库角色。 */
const TENANT_ASSIGNABLE_ROLES: KnowledgeBaseRole[] = ['ADMIN', 'EDITOR', 'VIEWER']

/** KB ADMIN 只能分配 EDITOR / VIEWER，不能授予或被授予 ADMIN。 */
const KB_ADMIN_ASSIGNABLE_ROLES: KnowledgeBaseRole[] = ['EDITOR', 'VIEWER']

const open = defineModel<boolean>('open', { default: false })

const props = defineProps<{
  /** 当前租户。 */
  tenantId: string

  /** 全局选中的知识库，作为弹窗内的默认目标。 */
  preferredKnowledgeBaseId?: string | null
}>()

const queryClient = useQueryClient()

/** 弹窗内独立选择的知识库。 */
const selectedKnowledgeBaseId = ref<string | null>(null)

/** 待添加的成员与角色。 */
const addUserId = ref<string | null>(null)

const addRole = ref<KnowledgeBaseRole>('EDITOR')

const isEnabled = computed(() => open.value && props.tenantId.length > 0)

const knowledgeBasesQuery = useQuery({
  queryKey: computed(() => queryKeys.knowledgeBases(props.tenantId, 'read')),
  queryFn: () => listKnowledgeBases(props.tenantId, 'read'),
  enabled: isEnabled,
})

/**
 * 只保留当前用户可以管理成员的知识库：
 * 租户管理员，或在该知识库中拥有 ADMIN 角色的成员。
 */
const manageableKnowledgeBases = computed(() =>
  (knowledgeBasesQuery.data.value?.items ?? []).filter(
    (knowledgeBase) => knowledgeBase.isTenantAdmin || knowledgeBase.role === 'ADMIN',
  ),
)

const selectedKnowledgeBase = computed(
  () => manageableKnowledgeBases.value.find((item) => item.id === selectedKnowledgeBaseId.value) ?? null,
)

/** 当前操作者是否为该知识库所属租户的 OWNER / ADMIN。 */
const isTenantAdmin = computed(() => selectedKnowledgeBase.value?.isTenantAdmin ?? false)

const assignableRoles = computed(() =>
  isTenantAdmin.value ? TENANT_ASSIGNABLE_ROLES : KB_ADMIN_ASSIGNABLE_ROLES,
)

const membersQueryKey = computed(() =>
  queryKeys.knowledgeBaseMembers(props.tenantId, selectedKnowledgeBaseId.value ?? 'none'),
)

const membersQuery = useQuery({
  queryKey: membersQueryKey,
  queryFn: () => {
    const knowledgeBaseId = selectedKnowledgeBaseId.value

    if (!knowledgeBaseId) {
      throw new Error('尚未选择知识库')
    }

    return listKnowledgeBaseMembers(props.tenantId, knowledgeBaseId)
  },
  enabled: computed(() => isEnabled.value && selectedKnowledgeBaseId.value !== null),
})

const members = computed(() => membersQuery.data.value?.items ?? [])

const tenantMembersQuery = useQuery({
  queryKey: computed(() => queryKeys.tenantMembers(props.tenantId)),
  queryFn: () => listTenantMembers(props.tenantId),
  enabled: isEnabled,
})

/** 可添加的候选人：排除租户 OWNER/ADMIN，以及已加入该知识库的成员。 */
const addableMembers = computed(() => {
  const existingUserIds = new Set(members.value.map((member) => member.userId))

  return (tenantMembersQuery.data.value?.items ?? []).filter(
    (member) => !isTenantPrivilegedMember(member) && !existingUserIds.has(member.userId),
  )
})

const selectedAddMember = computed(
  () => addableMembers.value.find((member) => member.userId === addUserId.value) ?? null,
)

const addMutation = useMutation({
  mutationFn: () => {
    const knowledgeBaseId = selectedKnowledgeBaseId.value
    const userId = addUserId.value

    if (!knowledgeBaseId || !userId) {
      throw new Error('尚未选择知识库或成员')
    }

    return addKnowledgeBaseMember(props.tenantId, knowledgeBaseId, {
      userId,
      role: addRole.value,
    })
  },
  onSuccess: async () => {
    addUserId.value = null
    addRole.value = 'EDITOR'

    await queryClient.invalidateQueries({ queryKey: membersQueryKey.value })
  },
})

const updateRoleMutation = useMutation({
  mutationFn: (input: { userId: string; role: KnowledgeBaseRole }) => {
    const knowledgeBaseId = selectedKnowledgeBaseId.value

    if (!knowledgeBaseId) {
      throw new Error('尚未选择知识库')
    }

    return updateKnowledgeBaseMemberRole(props.tenantId, knowledgeBaseId, input.userId, {
      role: input.role,
    })
  },
  onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: membersQueryKey.value })
  },
})

const removeMutation = useMutation({
  mutationFn: (userId: string) => {
    const knowledgeBaseId = selectedKnowledgeBaseId.value

    if (!knowledgeBaseId) {
      throw new Error('尚未选择知识库')
    }

    return removeKnowledgeBaseMember(props.tenantId, knowledgeBaseId, userId)
  },
  onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: membersQueryKey.value })
  },
})

const knowledgeBasesErrorMessage = computed(() => {
  const error = knowledgeBasesQuery.error.value

  return error ? toErrorMessage(error) : null
})

const membersErrorMessage = computed(() => {
  const error = membersQuery.error.value

  return error ? toErrorMessage(error) : null
})

const mutationErrorMessage = computed(() => {
  const error = addMutation.error.value ?? updateRoleMutation.error.value ?? removeMutation.error.value

  return error ? toErrorMessage(error) : null
})

const isMutating = computed(
  () =>
    addMutation.isPending.value ||
    updateRoleMutation.isPending.value ||
    removeMutation.isPending.value,
)

/**
 * 租户 OWNER / ADMIN 默认拥有全部知识库权限，
 * 无需加入知识库成员，也不应被授予 EDITOR / VIEWER。
 */
function isTenantPrivilegedMember(member: TenantMemberSummary): boolean {
  return member.tenantRole === 'OWNER' || member.tenantRole === 'ADMIN'
}

/** KB ADMIN 不能管理 ADMIN 成员。 */
function canManageMember(member: KnowledgeBaseMemberSummary): boolean {
  return isTenantAdmin.value || member.role !== 'ADMIN'
}

function roleVariant(role: KnowledgeBaseRole): 'default' | 'secondary' | 'outline' {
  if (role === 'ADMIN') {
    return 'default'
  }

  return role === 'EDITOR' ? 'secondary' : 'outline'
}

function selectKnowledgeBase(knowledgeBaseId: string): void {
  selectedKnowledgeBaseId.value = knowledgeBaseId

  // 切换知识库后清空待添加状态，避免把 A 库的操作带进 B 库。
  addUserId.value = null
  addRole.value = 'EDITOR'
  addMutation.reset()
}

function submitAddMember(): void {
  if (!addUserId.value) {
    return
  }

  addMutation.mutate()
}

function changeRole(userId: string, role: KnowledgeBaseRole): void {
  updateRoleMutation.mutate({ userId, role })
}

function removeMember(userId: string): void {
  removeMutation.mutate(userId)
}

/**
 * 可管理知识库列表就绪后，
 * 优先保留全局选中项，否则回落到第一个可管理知识库。
 */
watch([manageableKnowledgeBases, open], ([items, isOpen]) => {
  if (!isOpen) {
    return
  }

  if (items.length === 0) {
    selectedKnowledgeBaseId.value = null
    return
  }

  const preferred = props.preferredKnowledgeBaseId

  if (preferred && items.some((item) => item.id === preferred)) {
    selectedKnowledgeBaseId.value = preferred
    return
  }

  if (!items.some((item) => item.id === selectedKnowledgeBaseId.value)) {
    selectedKnowledgeBaseId.value = items[0]?.id ?? null
  }
})

watch(open, (value) => {
  if (!value) {
    return
  }

  addUserId.value = null
  addRole.value = 'EDITOR'
  addMutation.reset()
  updateRoleMutation.reset()
  removeMutation.reset()
})
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>成员管理</DialogTitle>
        <DialogDescription>
          为知识库单独授权成员。组织所有者和管理员默认拥有全部知识库权限，无需在此添加。
        </DialogDescription>
      </DialogHeader>

      <Alert v-if="knowledgeBasesErrorMessage" variant="destructive">
        <AlertDescription>{{ knowledgeBasesErrorMessage }}</AlertDescription>
      </Alert>

      <Skeleton v-else-if="knowledgeBasesQuery.isPending.value" class="h-9 w-full" />

      <Alert v-else-if="manageableKnowledgeBases.length === 0" variant="warning">
        <AlertDescription>你在当前组织下没有可管理成员的知识库。</AlertDescription>
      </Alert>

      <template v-else>
        <div class="flex flex-col gap-2">
          <Label>知识库</Label>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button variant="outline" class="w-full justify-between">
                <span class="truncate">{{ selectedKnowledgeBase?.name ?? '请选择知识库' }}</span>
                <ChevronDown class="size-4 shrink-0 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" class="w-[var(--reka-dropdown-menu-trigger-width)]">
              <DropdownMenuItem
                v-for="knowledgeBase in manageableKnowledgeBases"
                :key="knowledgeBase.id"
                @select="selectKnowledgeBase(knowledgeBase.id)"
              >
                <Check v-if="knowledgeBase.id === selectedKnowledgeBaseId" class="size-4 shrink-0" />
                <span class="truncate" :class="knowledgeBase.id === selectedKnowledgeBaseId ? '' : 'pl-6'">
                  {{ knowledgeBase.name }}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <Separator />

        <div class="flex flex-col gap-3">
          <div class="flex items-center justify-between">
            <span class="text-sm font-medium">成员与权限</span>
            <Badge v-if="!isTenantAdmin" variant="secondary">知识库管理员</Badge>
          </div>

          <Alert v-if="membersErrorMessage" variant="destructive">
            <AlertDescription>{{ membersErrorMessage }}</AlertDescription>
          </Alert>

          <div v-else-if="membersQuery.isPending.value" class="flex flex-col gap-2">
            <Skeleton v-for="index in 3" :key="index" class="h-12 w-full" />
          </div>

          <p v-else-if="members.length === 0" class="text-sm text-muted-foreground">
            该知识库还没有单独授权的成员。
          </p>

          <div v-else class="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
            <div
              v-for="member in members"
              :key="member.userId"
              class="flex items-center gap-3 rounded-lg border p-3"
            >
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-medium">{{ member.displayName }}</p>
                <p class="truncate text-xs text-muted-foreground">{{ member.email }}</p>
              </div>

              <Badge :variant="roleVariant(member.role)">{{ ROLE_LABEL[member.role] }}</Badge>

              <template v-if="canManageMember(member)">
                <DropdownMenu>
                  <DropdownMenuTrigger as-child>
                    <Button variant="outline" size="sm" :disabled="isMutating">修改角色</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      v-for="role in assignableRoles"
                      :key="role"
                      :disabled="role === member.role"
                      @select="changeRole(member.userId, role)"
                    >
                      {{ ROLE_LABEL[role] }}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button variant="ghost" size="icon" :disabled="isMutating" @click="removeMember(member.userId)">
                  <Trash2 class="size-4" />
                  <span class="sr-only">移除成员</span>
                </Button>
              </template>
            </div>
          </div>
        </div>

        <Separator />

        <div class="flex flex-col gap-3">
          <span class="text-sm font-medium">添加成员</span>

          <p v-if="addableMembers.length === 0" class="text-sm text-muted-foreground">
            当前组织内没有可添加的成员。
          </p>

          <div v-else class="flex items-end gap-2">
            <div class="flex min-w-0 flex-1 flex-col gap-2">
              <Label>成员</Label>
              <DropdownMenu>
                <DropdownMenuTrigger as-child>
                  <Button variant="outline" class="w-full justify-between" :disabled="isMutating">
                    <span class="truncate">{{ selectedAddMember?.displayName ?? '请选择成员' }}</span>
                    <ChevronDown class="size-4 shrink-0 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" class="w-[var(--reka-dropdown-menu-trigger-width)]">
                  <DropdownMenuItem
                    v-for="member in addableMembers"
                    :key="member.userId"
                    @select="addUserId = member.userId"
                  >
                    <Check v-if="member.userId === addUserId" class="size-4 shrink-0" />
                    <span class="truncate" :class="member.userId === addUserId ? '' : 'pl-6'">
                      {{ member.displayName }} · {{ member.email }}
                    </span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div class="flex shrink-0 flex-col gap-2">
              <Label>角色</Label>
              <DropdownMenu>
                <DropdownMenuTrigger as-child>
                  <Button variant="outline" class="justify-between" :disabled="isMutating">
                    {{ ROLE_LABEL[addRole] }}
                    <ChevronDown class="size-4 shrink-0 opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem v-for="role in assignableRoles" :key="role" @select="addRole = role">
                    {{ ROLE_LABEL[role] }}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <Button :disabled="!addUserId || isMutating" @click="submitAddMember">
              <LoaderCircle v-if="addMutation.isPending.value" class="animate-spin" />
              <UserPlus v-else class="size-4" />
              添加
            </Button>
          </div>
        </div>

        <Alert v-if="mutationErrorMessage" variant="destructive">
          <AlertDescription>{{ mutationErrorMessage }}</AlertDescription>
        </Alert>
      </template>
    </DialogContent>
  </Dialog>
</template>
