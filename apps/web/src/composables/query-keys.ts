import type { KnowledgeBaseCapability } from '@knowledge-rag/contracts'

/**
 * TanStack Vue Query 的 queryKey 工厂。
 *
 * 所有 key 都以 tenantId 为维度，
 * 切换租户时不同租户的数据天然隔离，不会互相污染缓存。
 */
export const queryKeys = {
  tenants: ['tenants'] as const,

  // 同一个租户下不同 capability 的知识库列表是两份数据，必须分开缓存。
  knowledgeBases: (tenantId: string, capability: KnowledgeBaseCapability) =>
    ['tenants', tenantId, 'knowledge-bases', capability] as const,

  // 租户成员列表，用于知识库成员管理的候选人选择。
  tenantMembers: (tenantId: string) => ['tenants', tenantId, 'members'] as const,

  knowledgeBaseMembers: (tenantId: string, knowledgeBaseId: string) =>
    ['tenants', tenantId, 'knowledge-bases', knowledgeBaseId, 'members'] as const,

  conversations: (tenantId: string) => ['tenants', tenantId, 'conversations'] as const,

  conversation: (tenantId: string, conversationId: string) =>
    ['tenants', tenantId, 'conversations', conversationId] as const,

  messages: (tenantId: string, conversationId: string) =>
    ['tenants', tenantId, 'conversations', conversationId, 'messages'] as const,

  documents: (tenantId: string, knowledgeBaseId: string) =>
    ['tenants', tenantId, 'knowledge-bases', knowledgeBaseId, 'documents'] as const,
}
