<script setup lang="ts">
import { computed, ref } from 'vue'
import { BookOpen, Building2, Check, FolderPlus, LogOut, Upload, UserPlus, Users } from 'lucide-vue-next'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import AuthDialog from '@/components/auth/AuthDialog.vue'
import InviteMemberDialog from '@/components/tenants/InviteMemberDialog.vue'
import CreateKnowledgeBaseDialog from '@/components/tenants/CreateKnowledgeBaseDialog.vue'
import KnowledgeBaseMembersDialog from '@/components/tenants/KnowledgeBaseMembersDialog.vue'
import { useSession } from '@/composables/use-session'
import { useTenantContext } from '@/composables/use-tenant-context'

const emit = defineEmits<{
  (event: 'upload'): void
}>()

const { currentUser, isAuthenticated, logout } = useSession()

const { tenants, activeTenant, activeTenantId, knowledgeBases, activeKnowledgeBaseId } = useTenantContext()

const authDialogOpen = ref(false)

const authDialogMode = ref<'login' | 'register'>('login')

const inviteDialogOpen = ref(false)

const createKnowledgeBaseDialogOpen = ref(false)

const membersDialogOpen = ref(false)

const initials = computed(() => {
  const name = currentUser.value?.displayName?.trim()

  return name ? name.slice(0, 1).toUpperCase() : 'U'
})

/**
 * 只有租户 OWNER / ADMIN 可以生成邀请码和新建知识库。
 */
const canManageTenant = computed(
  () => activeTenant.value?.role === 'OWNER' || activeTenant.value?.role === 'ADMIN',
)

/**
 * 只要在任一知识库中拥有成员管理权限，就展示成员管理入口：
 * 租户 OWNER / ADMIN，或该知识库的 KB ADMIN。
 */
const canManageMembers = computed(() =>
  knowledgeBases.value.some((knowledgeBase) => knowledgeBase.isTenantAdmin || knowledgeBase.role === 'ADMIN'),
)

function openAuth(mode: 'login' | 'register'): void {
  authDialogMode.value = mode
  authDialogOpen.value = true
}

function selectTenant(tenantId: string): void {
  activeTenantId.value = tenantId
}

function openInviteDialog(): void {
  inviteDialogOpen.value = true
}

function openCreateKnowledgeBaseDialog(): void {
  createKnowledgeBaseDialogOpen.value = true
}

function openMembersDialog(): void {
  membersDialogOpen.value = true
}

function handleLogout(): void {
  logout.mutate()
}
</script>

<template>
  <header class="z-50 flex h-14 shrink-0 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-md">
    <div class="flex items-center gap-2.5">
      <div class="flex size-9 items-center justify-center rounded-xl bg-primary shadow-sm shadow-primary/20 text-primary-foreground">
        <BookOpen class="size-5" />
      </div>
      <div class="flex flex-col">
        <span class="text-sm font-bold tracking-tight">Knowledge RAG</span>
        <span class="text-[10px] leading-none text-muted-foreground font-medium uppercase tracking-wider">Internal v1.0</span>
      </div>
    </div>

    <template v-if="isAuthenticated">
      <Separator orientation="vertical" class="h-6" />

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="ghost" size="sm" class="gap-2">
            <Building2 class="size-4" />
            <span class="max-w-[10rem] truncate">{{ activeTenant?.name ?? '选择组织' }}</span>
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="start" class="w-56">
          <DropdownMenuLabel>组织</DropdownMenuLabel>
          <DropdownMenuItem
            v-for="tenant in tenants"
            :key="tenant.id"
            @select="selectTenant(tenant.id)"
          >
            <Check v-if="tenant.id === activeTenantId" class="size-4" />
            <span :class="tenant.id === activeTenantId ? '' : 'pl-6'">{{ tenant.name }}</span>
          </DropdownMenuItem>

          <template v-if="activeTenantId && (canManageTenant || canManageMembers)">
            <DropdownMenuSeparator />
            <DropdownMenuItem v-if="canManageTenant" @select="openCreateKnowledgeBaseDialog">
              <FolderPlus class="size-4" />
              新建知识库
            </DropdownMenuItem>
            <DropdownMenuItem v-if="canManageTenant" @select="openInviteDialog">
              <UserPlus class="size-4" />
              生成邀请码
            </DropdownMenuItem>
            <DropdownMenuItem v-if="canManageMembers" @select="openMembersDialog">
              <Users class="size-4" />
              成员管理
            </DropdownMenuItem>
          </template>
        </DropdownMenuContent>
      </DropdownMenu>
    </template>

    <div class="flex-1" />

    <template v-if="isAuthenticated">
      <Badge variant="success">已登录</Badge>

      <Button variant="outline" size="sm" @click="emit('upload')">
        <Upload class="size-4" />
        上传文档
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button variant="ghost" size="icon" class="rounded-full">
            <span
              class="flex size-7 items-center justify-center rounded-full bg-secondary text-xs font-medium text-secondary-foreground"
            >
              {{ initials }}
            </span>
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" class="w-56">
          <DropdownMenuLabel>
            <span class="block truncate text-sm font-medium text-foreground">
              {{ currentUser?.displayName }}
            </span>
            <span class="block truncate font-normal">{{ currentUser?.email }}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" :disabled="logout.isPending.value" @select="handleLogout">
            <LogOut class="size-4" />
            退出登录
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </template>

    <template v-else>
      <div class="flex items-center gap-2">
        <Button variant="ghost" size="sm" class="font-semibold" @click="openAuth('login')">登录</Button>
        <Button size="sm" class="rounded-xl px-5 font-bold shadow-md shadow-primary/10 transition-all hover:translate-y-[-1px]" @click="openAuth('register')">免费注册</Button>
      </div>
    </template>

    <AuthDialog v-model:open="authDialogOpen" :initial-mode="authDialogMode" />

    <InviteMemberDialog
      v-if="activeTenantId"
      v-model:open="inviteDialogOpen"
      :tenant-id="activeTenantId"
      :tenant-name="activeTenant?.name ?? ''"
    />

    <CreateKnowledgeBaseDialog
      v-if="activeTenantId"
      v-model:open="createKnowledgeBaseDialogOpen"
      :tenant-id="activeTenantId"
    />

    <KnowledgeBaseMembersDialog
      v-if="activeTenantId"
      v-model:open="membersDialogOpen"
      :tenant-id="activeTenantId"
      :preferred-knowledge-base-id="activeKnowledgeBaseId"
    />
  </header>
</template>
