import {
  Inject,
  Injectable,
} from '@nestjs/common';

import {
  VectorRepository,
} from '@knowledge-rag/database';

import type {
  VectorSearchCandidate,
} from '@knowledge-rag/database';

import type {
  EmbeddingProvider,
  RelevanceScorer,
  RetrievalExecutionResult,
  RetrievalResult,
  DocumentValidityStatus,
} from '@knowledge-rag/rag-core';

import {
  KnowledgeBaseScopeResolver,
} from '../common/authorization/knowledge-base-scope.service.js';

import type {
  TenantContext,
} from '../common/authorization/authorization.types.js';

import {
  EMBEDDING_PROVIDER,
  RELEVANCE_SCORER,
} from './retrieval.tokens.js';

const VECTOR_CANDIDATE_LIMIT = 50;
const RERANK_CANDIDATE_LIMIT = 30;

const CORE_EVIDENCE_THRESHOLD = 9;
const SUPPLEMENT_EVIDENCE_THRESHOLD = 7.5;

const HNSW_EF_SEARCH = 100;

function evaluateDocumentValidity(input: {
  publicationStatus: string;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  asOf: Date;
}): DocumentValidityStatus {
  const {
    publicationStatus,
    effectiveFrom,
    effectiveTo,
    asOf,
  } = input;

  if (publicationStatus === 'DRAFT') {
    return 'DRAFT';
  }

  if (publicationStatus === 'WITHDRAWN') {
    return 'WITHDRAWN';
  }

  // 有效期采用左闭右开区间 [effectiveFrom, effectiveTo)。
  if (
    effectiveFrom &&
    effectiveFrom.getTime() > asOf.getTime()
  ) {
    return 'NOT_YET_EFFECTIVE';
  }

  if (
    effectiveTo &&
    effectiveTo.getTime() <= asOf.getTime()
  ) {
    return 'EXPIRED';
  }

  if (publicationStatus === 'PUBLISHED') {
    return 'VALID';
  }

  /**
   * SUPERSEDED 表示版本已被后续版本取代。
   *
   * 如果有 effectiveTo，可以判断它在历史时间点
   * 是否仍处于有效区间。
   *
   * 如果没有 effectiveTo，则不能擅自推断它何时失效。
   */
  if (publicationStatus === 'SUPERSEDED') {
    return effectiveTo
      ? 'VALID'
      : 'UNKNOWN';
  }

  return 'UNKNOWN';
}

function shouldExcludeByValidity(
  status: DocumentValidityStatus,
): boolean {
  return (
    status === 'DRAFT' ||
    status === 'WITHDRAWN' ||
    status === 'NOT_YET_EFFECTIVE' ||
    status === 'EXPIRED'
  );
}

function toRetrievalResult(input: {
  candidate: VectorSearchCandidate;
  rank: number;
  relevanceScore: number;
  rationale: string;
  asOf: Date;
}): RetrievalResult {
  const {
    candidate,
    rank,
    relevanceScore,
    rationale,
    asOf,
  } = input;

  const validity = evaluateDocumentValidity({
    publicationStatus: candidate.publicationStatus,
    effectiveFrom: candidate.effectiveFrom,
    effectiveTo: candidate.effectiveTo,
    asOf,
  });

  return {
    chunk: {
      id: candidate.chunkId,
      index: candidate.chunkIndex,

      content: candidate.content,
      contentSha256: candidate.contentSha256,
      tokenCount: candidate.tokenCount,

      startIndex: candidate.startIndex,
      endIndex: candidate.endIndex,

      ...(candidate.sectionPath
        ? {
            sectionPath: candidate.sectionPath,
          }
        : {}),

      ...(candidate.structureConfidence !== null
        ? {
            structureConfidence:
              candidate.structureConfidence,
          }
        : {}),

      ...(candidate.pageNumber !== null
        ? {
            pageNumber: candidate.pageNumber,
          }
        : {}),
    },

    document: {
      id: candidate.documentId,
      tenantId: candidate.tenantId,
      knowledgeBaseId: candidate.knowledgeBaseId,
      name: candidate.documentName,
    },

    documentVersion: {
      id: candidate.documentVersionId,
      versionNumber: candidate.versionNumber,
      versionLabel: candidate.versionLabel,

      publicationStatus:
        candidate.publicationStatus,

      publishedAt: candidate.publishedAt,
      effectiveFrom: candidate.effectiveFrom,
      effectiveTo: candidate.effectiveTo,
    },

    retrieval: {
      rank,
      cosineDistance: candidate.cosineDistance,
      cosineSimilarity: 1 - candidate.cosineDistance,
    },

    relevance: {
      score: relevanceScore,
      rationale,

      band:
        relevanceScore >= CORE_EVIDENCE_THRESHOLD
          ? 'CORE'
          : 'SUPPLEMENT',
    },

    validity: {
      status: validity,
      asOf,
    },

    authorityAssessment: 'UNASSESSED',
  };
}

@Injectable()
export class RetrievalService {
  constructor(
    private readonly scopeResolver: KnowledgeBaseScopeResolver,

    private readonly vectorRepository: VectorRepository,

    @Inject(EMBEDDING_PROVIDER)
    private readonly embeddingProvider: EmbeddingProvider,

    @Inject(RELEVANCE_SCORER)
    private readonly relevanceScorer: RelevanceScorer,
  ) {}

  async retrieve(input: {
    query: string;
    userId: string;
    tenant: TenantContext;
    asOf?: Date;
  }): Promise<RetrievalExecutionResult> {
    const query = input.query.trim();

    if (!query) {
      throw new Error(
        'Retrieval query must not be empty',
      );
    }

    const asOf = input.asOf ?? new Date();
    const retrievedAt = new Date();

    // 1. 每次请求都重新计算权限范围。
    const scope = await this.scopeResolver.resolve({
      userId: input.userId,
      tenant: input.tenant,
    });

    const emptyResult = (
      vectorCandidateCount: number,
      rerankedCandidateCount: number,
      unrerankedCandidateCount: number,
      excludedByRelevanceCount: number,
      excludedByValidityCount: number,
      results: RetrievalResult[],
    ): RetrievalExecutionResult => ({
      query,
      asOf,
      retrievedAt,

      embeddingModel: this.embeddingProvider.model,
      rerankerModel: this.relevanceScorer.model,

      scopeSnapshot: scope,

      vectorCandidateCount,
      rerankedCandidateCount,
      unrerankedCandidateCount,

      excludedByRelevanceCount,
      excludedByValidityCount,

      results,
    });

    // 没有任何可访问的知识库时直接返回。
    // 绝对不能退化成无 Scope 的全库向量搜索。
    if (scope.knowledgeBaseIds.length === 0) {
      return emptyResult(
        0,
        0,
        0,
        0,
        0,
        [],
      );
    }

    // 2. Query Embedding。
    const queryVector =
      await this.embeddingProvider.embedQuery(query);

    if (
      queryVector.length !== this.embeddingProvider.dimensions ||
      !queryVector.every(Number.isFinite)
    ) {
      throw new Error(
        'Query embedding has invalid dimensions or values',
      );
    }

    // 3. Vector Search。
    const candidates =
      await this.vectorRepository.searchCandidates({
        tenantId: scope.tenantId,
        knowledgeBaseIds: scope.knowledgeBaseIds,

        model: this.embeddingProvider.model,

        dimensions: this.embeddingProvider.dimensions,

        queryVector,

        limit: VECTOR_CANDIDATE_LIMIT,
        efSearch: HNSW_EF_SEARCH,
      });

    if (candidates.length === 0) {
      return emptyResult(
        0,
        0,
        0,
        0,
        0,
        [],
      );
    }

    // 4. 只将向量召回的前 N 条交给 Reranker。
    const rerankCandidates = candidates.slice(
      0,
      RERANK_CANDIDATE_LIMIT,
    );

    const scores = await this.relevanceScorer.score({
      query,

      candidates: rerankCandidates.map(
        (candidate) => ({
          candidateId: candidate.chunkId,
          content: candidate.content,
        }),
      ),
    });

    // 5. 检查 Reranker 输出。
    // 不允许遗漏、重复或返回未知 Chunk ID。
    const candidateMap = new Map(
      rerankCandidates.map((candidate) => [
        candidate.chunkId,
        candidate,
      ]),
    );

    const scoreMap = new Map(
      scores.map((score) => [
        score.candidateId,
        score,
      ]),
    );

    if (
      scoreMap.size !== rerankCandidates.length ||
      scores.length !== rerankCandidates.length
    ) {
      throw new Error(
        'Reranker returned an incomplete or duplicated result set',
      );
    }

    for (const score of scores) {
      if (
        !candidateMap.has(score.candidateId) ||
        !Number.isFinite(score.score) ||
        score.score < 0 ||
        score.score > 10
      ) {
        throw new Error(
          'Reranker returned an invalid candidate or score',
        );
      }
    }

    // 6. 根据语义评分和版本有效性形成结果。
    const sortedScores = [...scores].sort(
      (a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }

        const candidateA = candidateMap.get(
          a.candidateId,
        )!;

        const candidateB = candidateMap.get(
          b.candidateId,
        )!;

        const rankA = rerankCandidates.indexOf(candidateA);
        const rankB = rerankCandidates.indexOf(candidateB);

        return rankA - rankB;
      },
    );

    const results: RetrievalResult[] = [];

    let excludedByRelevanceCount = 0;
    let excludedByValidityCount = 0;

    for (const score of sortedScores) {
      if (
        score.score < SUPPLEMENT_EVIDENCE_THRESHOLD
      ) {
        excludedByRelevanceCount++;
        continue;
      }

      const candidate = candidateMap.get(
        score.candidateId,
      )!;

      const rank = rerankCandidates.indexOf(candidate) + 1;

      const result = toRetrievalResult({
        candidate,
        rank,
        relevanceScore: score.score,
        rationale: score.rationale,
        asOf,
      });

      if (
        shouldExcludeByValidity(
          result.validity.status,
        )
      ) {
        excludedByValidityCount++;
        continue;
      }

      results.push(result);
    }

    return emptyResult(
      candidates.length,
      rerankCandidates.length,
      candidates.length - rerankCandidates.length,
      excludedByRelevanceCount,
      excludedByValidityCount,
      results,
    );
  }
}