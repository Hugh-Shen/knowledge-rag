import type {
  DocumentVersionPublicationStatus,
} from '../document/chunk.js';

export type DocumentValidityStatus =
  | 'VALID'
  | 'NOT_YET_EFFECTIVE'
  | 'EXPIRED'
  | 'DRAFT'
  | 'WITHDRAWN'
  | 'UNKNOWN';

export type EvidenceBand =
  | 'CORE'
  | 'SUPPLEMENT';

export interface RetrievalResult {
  /**
   * 原始 Chunk 信息。
   *
   * Context Assembly 会继续使用这些原始坐标进行合并，
   * 因此这里不能只返回 content。
   */
  chunk: {
    id: string;
    index: number;

    content: string;
    contentSha256: string;
    tokenCount: number;

    startIndex: number;
    endIndex: number;

    sectionPath?: readonly string[];
    structureConfidence?: number;
    pageNumber?: number;
  };

  document: {
    id: string;
    tenantId: string;
    knowledgeBaseId: string;
    name: string;
  };

  documentVersion: {
    id: string;
    versionNumber: number;
    versionLabel: string | null;

    publicationStatus: DocumentVersionPublicationStatus;

    publishedAt: Date | null;
    effectiveFrom: Date | null;
    effectiveTo: Date | null;
  };

  /**
   * 向量召回阶段的评分。
   *
   * cosineDistance 越小，向量距离越近。
   * cosineSimilarity = 1 - cosineDistance。
   *
   * 这里不将它转换为 0～10 的业务评分。
   */
  retrieval: {
    rank: number;
    cosineDistance: number;
    cosineSimilarity: number;
  };

  /**
   * Reranker 对 Query 与 Chunk 的语义相关性判断。
   */
  relevance: {
    score: number;
    rationale: string;
    band: EvidenceBand;
  };

  /**
   * 按本次检索时间评估的版本有效性。
   */
  validity: {
    status: DocumentValidityStatus;
    asOf: Date;
  };

  /**
   * 当前数据库尚无独立的文档权威等级字段。
   * 不伪造 authorityScore，明确表达尚未评估。
   */
  authorityAssessment: 'UNASSESSED';
}

/**
 * 本次请求解析出的实际检索权限范围。
 *
 * 这是服务端内部快照，不是前端可以传入的权限参数。
 */
export interface RetrievalScopeSnapshot {
  tenantId: string;
  userId: string;
  knowledgeBaseIds: string[];
  resolvedAt: Date;
}

export interface RetrievalExecutionResult {
  query: string;
  asOf: Date;
  retrievedAt: Date;

  embeddingModel: string;
  rerankerModel: string;

  scopeSnapshot: RetrievalScopeSnapshot;

  vectorCandidateCount: number;
  rerankedCandidateCount: number;
  unrerankedCandidateCount: number;

  excludedByRelevanceCount: number;
  excludedByValidityCount: number;

  results: RetrievalResult[];
}