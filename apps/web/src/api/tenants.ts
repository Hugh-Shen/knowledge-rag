import {
  CreateInvitationResponseSchema,
  CreateKnowledgeBaseResponseSchema,
  KnowledgeBaseListResponseSchema,
  KnowledgeBaseMemberListResponseSchema,
  KnowledgeBaseMemberResponseSchema,
  RemoveKnowledgeBaseMemberResponseSchema,
  TenantListResponseSchema,
  TenantMemberListResponseSchema,
} from '@knowledge-rag/contracts'
import type {
  AddKnowledgeBaseMemberRequest,
  CreateInvitationRequest,
  CreateInvitationResponse,
  CreateKnowledgeBaseRequest,
  CreateKnowledgeBaseResponse,
  KnowledgeBaseCapability,
  KnowledgeBaseListResponse,
  KnowledgeBaseMemberListResponse,
  KnowledgeBaseMemberResponse,
  RemoveKnowledgeBaseMemberResponse,
  TenantListResponse,
  TenantMemberListResponse,
  UpdateKnowledgeBaseMemberRoleRequest,
} from '@knowledge-rag/contracts'

import { requestJson } from '@/lib/http/client'

/**
 * 登录后取得用户所属的有效租户。
 *
 * 登录响应不包含租户信息，前端依赖该接口确定 tenantId。
 */
export async function listTenants(): Promise<TenantListResponse> {
  return requestJson({ path: '/auth/tenants' }, TenantListResponseSchema)
}

/**
 * 租户下当前用户可访问的知识库列表。
 *
 * capability = 'read' 返回可读取的知识库，用于对话检索范围。
 * capability = 'write' 只返回可写入的知识库，用于上传文档。
 * 权限过滤完全由服务端完成。
 */
export async function listKnowledgeBases(
  tenantId: string,
  capability: KnowledgeBaseCapability,
): Promise<KnowledgeBaseListResponse> {
  return requestJson(
    {
      path: `/tenants/${tenantId}/knowledge-bases`,
      query: { capability },
    },
    KnowledgeBaseListResponseSchema,
  )
}

/**
 * 新建知识库。
 *
 * 只有租户 OWNER / ADMIN 可以调用。
 */
export async function createKnowledgeBase(
  tenantId: string,
  request: CreateKnowledgeBaseRequest,
): Promise<CreateKnowledgeBaseResponse> {
  return requestJson(
    {
      path: `/tenants/${tenantId}/knowledge-bases`,
      method: 'POST',
      json: request,
    },
    CreateKnowledgeBaseResponseSchema,
  )
}

/**
 * 生成租户邀请码。
 *
 * 只有该租户的 OWNER / ADMIN 可以调用。
 */
export async function createInvitation(
  tenantId: string,
  request: CreateInvitationRequest,
): Promise<CreateInvitationResponse> {
  return requestJson(
    {
      path: `/tenants/${tenantId}/invitations`,
      method: 'POST',
      json: request,
    },
    CreateInvitationResponseSchema,
  )
}

/**
 * 当前租户的有效成员列表。
 *
 * 用于知识库成员管理的候选人选择，
 * 只返回成员管理需要的最少信息。
 */
export async function listTenantMembers(tenantId: string): Promise<TenantMemberListResponse> {
  return requestJson({ path: `/tenants/${tenantId}/members` }, TenantMemberListResponseSchema)
}

/**
 * 知识库成员列表。
 *
 * 只有租户 OWNER / ADMIN 或该知识库的 KB ADMIN 可以查询，
 * 权限校验完全由服务端完成。
 */
export async function listKnowledgeBaseMembers(
  tenantId: string,
  knowledgeBaseId: string,
): Promise<KnowledgeBaseMemberListResponse> {
  return requestJson(
    { path: `/tenants/${tenantId}/knowledge-bases/${knowledgeBaseId}/members` },
    KnowledgeBaseMemberListResponseSchema,
  )
}

/**
 * 添加知识库成员。
 *
 * 目标用户必须属于当前租户；
 * KB ADMIN 只能分配 EDITOR / VIEWER。
 */
export async function addKnowledgeBaseMember(
  tenantId: string,
  knowledgeBaseId: string,
  request: AddKnowledgeBaseMemberRequest,
): Promise<KnowledgeBaseMemberResponse> {
  return requestJson(
    {
      path: `/tenants/${tenantId}/knowledge-bases/${knowledgeBaseId}/members`,
      method: 'POST',
      json: request,
    },
    KnowledgeBaseMemberResponseSchema,
  )
}

/**
 * 修改知识库成员角色。
 */
export async function updateKnowledgeBaseMemberRole(
  tenantId: string,
  knowledgeBaseId: string,
  userId: string,
  request: UpdateKnowledgeBaseMemberRoleRequest,
): Promise<KnowledgeBaseMemberResponse> {
  return requestJson(
    {
      path: `/tenants/${tenantId}/knowledge-bases/${knowledgeBaseId}/members/${userId}`,
      method: 'PATCH',
      json: request,
    },
    KnowledgeBaseMemberResponseSchema,
  )
}

/**
 * 移除知识库成员。
 *
 * 只移除知识库成员关系，不影响用户的租户成员身份。
 */
export async function removeKnowledgeBaseMember(
  tenantId: string,
  knowledgeBaseId: string,
  userId: string,
): Promise<RemoveKnowledgeBaseMemberResponse> {
  return requestJson(
    {
      path: `/tenants/${tenantId}/knowledge-bases/${knowledgeBaseId}/members/${userId}`,
      method: 'DELETE',
    },
    RemoveKnowledgeBaseMemberResponseSchema,
  )
}
