
import {
  Injectable,
  ForbiddenException,
} from '@nestjs/common';

import type {
  AssembledContext,
  GeneratedAnswer,
  GenerationCitation,
} from '@knowledge-rag/rag-core';

import type {
  TenantContext,
} from '../common/authorization/authorization.types.js';

import {
  KnowledgeBaseScopeResolver,
} from '../common/authorization/knowledge-base-scope.service.js';

@Injectable()
export class SourceMappingService {
  constructor(
    private readonly scopeResolver:
      KnowledgeBaseScopeResolver,
  ) {}

  /**
   * 在映射真实来源之前，重新检查当前用户的知识库访问范围。
   *
   * 当前 AssembledContext 的来源都来自服务端已授权的
   * KnowledgeBase Scope。
   *
   * 如果其中任何一个原始授权知识库已经不可访问，
   * 则拒绝返回本次引用结果。
   *
   * 这是保守策略：宁可拒绝整个引用集合，也不冒险展示
   * 可能已经失去权限的来源。
   */
  private async assertScopeStillAccessible(input: {
    userId: string;
    tenant: TenantContext;
    context: AssembledContext;
  }): Promise<void> {
    const {
      userId,
      tenant,
      context,
    } = input;

    if (
      context.scopeSnapshot.userId !== userId ||
      context.scopeSnapshot.tenantId !== tenant.tenantId
    ) {
      throw new ForbiddenException(
        'Generation context does not belong to the current user and tenant',
      );
    }

    const currentScope =
      await this.scopeResolver.resolve({
        userId,
        tenant,
      });

    const currentKnowledgeBaseIds = new Set(
      currentScope.knowledgeBaseIds,
    );

    const hasRevokedAccess =
      context.scopeSnapshot.knowledgeBaseIds.some(
        (knowledgeBaseId) =>
          !currentKnowledgeBaseIds.has(
            knowledgeBaseId,
          ),
      );

    if (hasRevokedAccess) {
      throw new ForbiddenException(
        'Knowledge base access changed during generation',
      );
    }
  }

  async mapCitations(input: {
    answer: GeneratedAnswer;
    context: AssembledContext;
    userId: string;
    tenant: TenantContext;
  }): Promise<GenerationCitation[]> {
    const {
      answer,
      context,
      userId,
      tenant,
    } = input;

    await this.assertScopeStillAccessible({
      userId,
      tenant,
      context,
    });

    const referencedEvidenceIds = new Set(
      answer.segments.flatMap(
        (segment) => segment.evidenceIds,
      ),
    );

    const evidenceMap = new Map(
      context.evidence.map((evidence) => [
        evidence.evidenceId,
        evidence,
      ]),
    );

    const citations: GenerationCitation[] = [];

    for (const evidenceId of referencedEvidenceIds) {
      const evidence = evidenceMap.get(evidenceId);

      const sources =
        context.sourceMappings[evidenceId];

      if (!evidence || !sources?.length) {
        throw new ForbiddenException(
          `Cannot resolve authorized Evidence source: ${evidenceId}`,
        );
      }

      /**
       * 再次检查来源是否与 Evidence 的文档和版本一致。
       *
       * 不能允许一个 Evidence ID 被映射到其他文档。
       */
      for (const source of sources) {
        if (
          source.documentId !== evidence.document.id ||
          source.documentVersionId !==
            evidence.documentVersion.id
        ) {
          throw new ForbiddenException(
            `Evidence source mapping is inconsistent: ${evidenceId}`,
          );
        }
      }

      citations.push({
        evidenceId,

        documentId: evidence.document.id,
        documentName: evidence.document.name,

        documentVersionId:
          evidence.documentVersion.id,

        versionNumber:
          evidence.documentVersion.versionNumber,

        versionLabel:
          evidence.documentVersion.versionLabel,

        chunkIds: [
          ...new Set(
            sources.map(
              (source) => source.chunkId,
            ),
          ),
        ],

        pageNumbers: [
          ...new Set(
            sources
              .map(
                (source) => source.pageNumber,
              )
              .filter(
                (page): page is number =>
                  page !== null,
              ),
          ),
        ],

        sourceRanges: sources.map(
          (source) => ({
            chunkId: source.chunkId,
            startIndex: source.startIndex,
            endIndex: source.endIndex,
          }),
        ),
      });
    }

    return citations;
  }
}
