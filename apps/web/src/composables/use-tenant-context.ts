import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { listKnowledgeBases, listTenants } from '@/api/tenants'
import { readStoredString, writeStoredString } from '@/lib/storage'

import { queryKeys } from './query-keys'
import { useSession } from './use-session'

const ACTIVE_TENANT_STORAGE_KEY = 'knowledge-rag.activeTenantId'

const ACTIVE_KNOWLEDGE_BASE_STORAGE_KEY = 'knowledge-rag.activeKnowledgeBaseId'

/**
 * 当前选中的租户 / 知识库属于跨组件共享的客户端临时状态。
 *
 * 刷新页面后从 localStorage 恢复，避免用户每次都要重新选择。
 */
const activeTenantId = ref<string | null>(readStoredString(ACTIVE_TENANT_STORAGE_KEY))

const activeKnowledgeBaseId = ref<string | null>(readStoredString(ACTIVE_KNOWLEDGE_BASE_STORAGE_KEY))

watch(activeTenantId, (value) => writeStoredString(ACTIVE_TENANT_STORAGE_KEY, value))

watch(activeKnowledgeBaseId, (value) =>
  writeStoredString(ACTIVE_KNOWLEDGE_BASE_STORAGE_KEY, value),
)

export function useTenantContext() {
  const { isAuthenticated, sessionInitialized } = useSession()

  const isReady = computed(() => sessionInitialized.value && isAuthenticated.value)

  const tenantsQuery = useQuery({
    queryKey: queryKeys.tenants,
    queryFn: listTenants,
    enabled: isReady,
  })

  const tenants = computed(() => tenantsQuery.data.value?.items ?? [])

  // 当前租户失效（被移除、被切换）时自动回落到列表中的第一个租户。
  watch(tenants, (items) => {
    if (items.length === 0) {
      activeTenantId.value = null
      return
    }

    if (!items.some((item) => item.id === activeTenantId.value)) {
      activeTenantId.value = items[0]?.id ?? null
    }
  })

  const activeTenant = computed(
    () => tenants.value.find((item) => item.id === activeTenantId.value) ?? null,
  )

  const knowledgeBasesQuery = useQuery({
    queryKey: computed(() =>
      queryKeys.knowledgeBases(activeTenantId.value ?? 'unselected', 'read'),
    ),
    queryFn: () => {
      const tenantId = activeTenantId.value

      if (!tenantId) {
        throw new Error('尚未选择租户')
      }

      return listKnowledgeBases(tenantId, 'read')
    },
    enabled: computed(() => isReady.value && activeTenantId.value !== null),
  })

  const knowledgeBases = computed(() => knowledgeBasesQuery.data.value?.items ?? [])

  /**
   * 当前租户下由服务端计算的知识库能力。
   */
  const knowledgeBaseScope = computed(() => knowledgeBasesQuery.data.value?.scope ?? null)

  watch(knowledgeBases, (items) => {
    if (items.length === 0) {
      activeKnowledgeBaseId.value = null
      return
    }

    if (!items.some((item) => item.id === activeKnowledgeBaseId.value)) {
      activeKnowledgeBaseId.value = items[0]?.id ?? null
    }
  })

  const activeKnowledgeBase = computed(
    () => knowledgeBases.value.find((item) => item.id === activeKnowledgeBaseId.value) ?? null,
  )

  /**
   * 后端 RAG 检索范围由服务端按权限解析，
   * 前端只展示当前用户可访问的知识库集合。
   */
  const retrievalScopeNames = computed(() => knowledgeBases.value.map((item) => item.name))

  return {
    isReady,
    tenantsQuery,
    tenants,
    activeTenantId,
    activeTenant,
    knowledgeBasesQuery,
    knowledgeBases,
    knowledgeBaseScope,
    activeKnowledgeBaseId,
    activeKnowledgeBase,
    retrievalScopeNames,
  }
}
