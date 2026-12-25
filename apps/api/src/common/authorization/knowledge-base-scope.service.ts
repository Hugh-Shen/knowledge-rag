import { Injectable } from '@nestjs/common';

import { AuthorizationRepository } from '@knowledge-rag/database';

import type { TenantContext } from './authorization.types.js';

export interface KnowledgeBaseRetrievalScope {
  tenantId: string;
  userId: string;
  knowledgeBaseIds: string[];
  resolvedAt: Date;
}

@Injectable()
export class KnowledgeBaseScopeResolver {
  constructor(
    private readonly authorizationRepository: AuthorizationRepository,
  ) {}

  /**
   * 根据当前用户和已经验证的租户上下文，
   * 解析本次 RAG 请求允许检索的知识库范围。
   */
  async resolve(input: {
    userId: string;
    tenant: TenantContext;
  }): Promise<KnowledgeBaseRetrievalScope> {
    const { userId, tenant } = input;

    const isTenantAdmin =
      tenant.role === 'OWNER' ||
      tenant.role === 'ADMIN';

    const knowledgeBases =
      await this.authorizationRepository.findAccessibleKnowledgeBases(
        tenant.tenantId,
        userId,
        isTenantAdmin,
      );

    return {
      tenantId: tenant.tenantId,
      userId,
      knowledgeBaseIds: knowledgeBases.map(
        (knowledgeBase) => knowledgeBase.id,
      ),
      resolvedAt: new Date(),
    };
  }
}