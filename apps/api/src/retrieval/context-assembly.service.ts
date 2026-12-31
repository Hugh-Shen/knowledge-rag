import {
  Injectable,
} from '@nestjs/common';

import {
  ConfigService,
} from '@nestjs/config';

import {
  randomUUID,
} from 'node:crypto';

import {
  countOpenAITokens,
} from '@knowledge-rag/ai';

import {
  ContextRepository,
} from '@knowledge-rag/database';

import type {
  AdjacentChunkRecord,
} from '@knowledge-rag/database';

import {
  assembleContext,
} from '@knowledge-rag/rag-core';

import type {
  ContextEnrichmentChunk,
  DocumentValidityStatus,
  RetrievalExecutionResult,
  AssembledContext,
} from '@knowledge-rag/rag-core';

import {
  RetrievalService,
} from './retrieval.service.js';

import type {
  TenantRole,
} from '../common/authorization/authorization.types.js';

function parseSectionPath(
  value: unknown,
): readonly string[] | undefined {
  let parsed = value;

  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return undefined;
    }
  }

  if (!Array.isArray(parsed)) {
    return undefined;
  }

  const result = parsed.filter(
    (item): item is string =>
      typeof item === 'string',
  );

  return result.length > 0
    ? result
    : undefined;
}

/**
 * 数据库返回的是原始 Chunk 元数据。
 *
 * 有效性直接继承同一个 DocumentVersion
 * 在本次 Retrieval 中得到的判断。
 */
function toEnrichmentChunk(
  record: AdjacentChunkRecord,
  retrieval: RetrievalExecutionResult,
): ContextEnrichmentChunk {
  const versionResult = retrieval.results.find(
    (item) =>
      item.documentVersion.id ===
      record.documentVersionId,
  );

  if (!versionResult) {
    throw new Error(
      `Cannot resolve validity for DocumentVersion: ` +
      `${record.documentVersionId}`,
    );
  }

  const validityStatus: DocumentValidityStatus =
    versionResult.validity.status;

  return {
    chunk: {
      id: record.chunkId,
      index: record.chunkIndex,

      content: record.content,
      contentSha256: record.contentSha256,
      tokenCount: record.tokenCount,

      startIndex: record.startIndex,
      endIndex: record.endIndex,

      sectionPath: parseSectionPath(
        record.sectionPath,
      ),

      ...(record.structureConfidence !== null
        ? {
            structureConfidence:
              record.structureConfidence,
          }
        : {}),

      ...(record.pageNumber !== null
        ? {
            pageNumber: record.pageNumber,
          }
        : {}),
    },

    document: {
      id: record.documentId,
      tenantId: record.tenantId,
      knowledgeBaseId: record.knowledgeBaseId,
      name: record.documentName,
    },

    documentVersion: {
      id: record.documentVersionId,
      versionNumber: record.versionNumber,
      versionLabel: record.versionLabel,

      publicationStatus:
        record.publicationStatus,

      publishedAt: record.publishedAt,
      effectiveFrom: record.effectiveFrom,
      effectiveTo: record.effectiveTo,
    },

    validity: {
      status: validityStatus,
      asOf: retrieval.asOf,
    },

    authorityAssessment: versionResult.authorityAssessment,
  };
}

@Injectable()
export class ContextAssemblyService {
  private readonly maxContextTokens: number;

  constructor(
    private readonly retrievalService: RetrievalService,

    private readonly contextRepository: ContextRepository,

    configService: ConfigService,
  ) {
    this.maxContextTokens =
      configService.getOrThrow<number>(
        'RAG_CONTEXT_TOKEN_BUDGET',
      );
  }

  /**
   * 真实 API 使用的完整检索与上下文组装入口。
   *
   * 前端不提交 RetrievalResult，
   * 也不提交 enrichment Chunk。
   *
   * 这些数据都由后端可信链路产生。
   */
  async retrieveAndAssemble(input: {
    query: string;
    userId: string;
    tenant: {
      tenantId: string;
      role: TenantRole;
    };
    asOf?: Date;
  }): Promise<AssembledContext> {
    // 1. 执行完整 Retrieval Pipeline。
    const retrieval =
      await this.retrievalService.retrieve(input);

    // 2. 只为核心证据查询相邻 Chunk。
    const coreAnchors = retrieval.results.filter(
      (result) =>
        result.relevance.band === 'CORE',
    );

    let enrichmentChunks:
      ContextEnrichmentChunk[] = [];

    if (coreAnchors.length > 0) {
      const records =
        await this.contextRepository.findAdjacentChunks({
          tenantId: retrieval.scopeSnapshot.tenantId,

          knowledgeBaseIds:
            retrieval.scopeSnapshot.knowledgeBaseIds,

          anchors: coreAnchors.map((result) => ({
            documentId: result.document.id,

            documentVersionId:
              result.documentVersion.id,

            chunkIndex: result.chunk.index,
          })),
        });

      enrichmentChunks = records.map(
        (record) =>
          toEnrichmentChunk(record, retrieval),
      );
    }

    // 3. 调用 rag-core 纯业务算法。
    return assembleContext(
      {
        retrieval,
        enrichmentChunks,
        maxTokens: this.maxContextTokens,
      },

      {
        createEvidenceId: randomUUID,

        countTokens: countOpenAITokens,
      },
    );
  }
}