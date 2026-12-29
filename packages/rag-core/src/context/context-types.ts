import type {
  DocumentValidityStatus,
  EvidenceBand,
  RetrievalExecutionResult,
  RetrievalResult,
} from '../retrieval/retrieval-result.js';

export type ContextSourceKind =
  | 'RETRIEVED'
  | 'ENRICHMENT';

/**
 * 相邻 Chunk 补充结果。
 *
 * 它不是一个经过 Reranker 评分的 RetrievalResult，
 * 因此不伪造 relevance score。
 */
export interface ContextEnrichmentChunk {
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

    publicationStatus:
      RetrievalResult['documentVersion']['publicationStatus'];

    publishedAt: Date | null;
    effectiveFrom: Date | null;
    effectiveTo: Date | null;
  };

  validity: {
    status: DocumentValidityStatus;
    asOf: Date;
  };
  
  authorityAssessment: RetrievalResult['authorityAssessment'];
}

/**
 * 一个 Chunk 对应的原始来源。
 *
 * Evidence 合并后，可以对应多个 Source。
 */
export interface EvidenceSource {
  chunkId: string;
  chunkIndex: number;

  documentId: string;
  documentVersionId: string;

  startIndex: number;
  endIndex: number;

  contentSha256: string;
  pageNumber: number | null;

  kind: ContextSourceKind;

  relevanceScore: number | null;
  retrievalRank: number | null;
  retrieval: RetrievalResult['retrieval'] | null;
}

/**
 * 已组装的单条证据。
 */
export interface AssembledEvidence {
  evidenceId: string;

  document: {
    id: string;
    name: string;
  };

  documentVersion: {
    id: string;
    versionNumber: number;
    versionLabel: string | null;

    publicationStatus:
      RetrievalResult['documentVersion']['publicationStatus'];

    publishedAt: Date | null;
    effectiveFrom: Date | null;
    effectiveTo: Date | null;
  };

  /**
   * 从原始 Canonical Text 的连续区间恢复出的内容。
   */
  content: string;

  startIndex: number;
  endIndex: number;

  /**
   * 这是证据内容 Token 数量，不包含 Prompt 的 System Instruction。
   */
  contentTokenCount: number;

  /**
   * 合并后取原始 Retrieval Source 中最高的相关性评分。
   * ENRICHMENT Source 不会参与评分。
   */
  relevanceScore: number;

  evidenceBand: EvidenceBand;

  validityStatus: DocumentValidityStatus;

  sectionPath?: readonly string[];

  /**
   * 只列入确实贡献文本区间的原始 Chunk。
   */
  sourceChunkIds: string[];

  authorityAssessment: RetrievalResult['authorityAssessment'];
}

/**
 * 按逻辑文档与版本组织证据。
 */
export interface AssembledDocumentGroup {
  documentId: string;
  documentName: string;

  versions: Array<{
    documentVersionId: string;
    versionNumber: number;
    versionLabel: string | null;
    publicationStatus:
      RetrievalResult['documentVersion']['publicationStatus'];

    effectiveFrom: Date | null;
    effectiveTo: Date | null;

    evidenceIds: string[];
  }>;
}

export type VersionConflictKind =
  | 'MULTIPLE_VALID_VERSIONS'
  | 'UNKNOWN_VERSION_BOUNDARY';

export interface PotentialVersionConflict {
  documentId: string;
  documentName: string;

  kind: VersionConflictKind;

  /**
   * 这里表达的是潜在版本冲突，不是已经证明文本互相矛盾。
   * Generation 必须同时看到相关版本的证据。
   */
  status: 'POTENTIAL';

  documentVersionIds: string[];
  evidenceIds: string[];

  explanation: string;

  /**
   * 如果相关版本证据没有全部进入 Token Budget，
   * 必须显式告诉 Generation。
   */
  omittedByTokenBudget: boolean;
}

export interface ContextAssemblyWarning {
  code:
    | 'POTENTIAL_VERSION_CONFLICT'
    | 'VERSION_UNCERTAINTY'
    | 'TOKEN_BUDGET_EXCEEDED'
    | 'VERSION_EVIDENCE_BUNDLE_EXCLUDED';

  message: string;

  evidenceIds?: string[];
}

/**
 * 最终交付给 Generation 的完整上下文。
 */
export interface AssembledContext {
  query: string;

  asOf: Date;
  retrievedAt: Date;

  embeddingModel: string;
  rerankerModel: string;

  scopeSnapshot:
    RetrievalExecutionResult['scopeSnapshot'];

  evidence: AssembledEvidence[];

  documentGroups: AssembledDocumentGroup[];

  /**
   * Evidence ID -> 原始 Chunk 来源。
   *
   * Generation 不需要了解数据库内部关联；
   * SourceMappingService 会根据这里的映射处理引用。
   */
  sourceMappings: Record<
    string,
    readonly EvidenceSource[]
  >;

  potentialConflicts: PotentialVersionConflict[];

  warnings: ContextAssemblyWarning[];

  /**
   * 供 Generation 直接消费的格式化文本。
   */
  renderedContext: string;

  tokenBudget: {
    maxTokens: number;
    usedTokens: number;
    remainingTokens: number;

    truncated: boolean;

    includedEvidenceIds: string[];
    excludedEvidenceIds: string[];
  };
}

export interface ContextAssemblerInput {
  retrieval: RetrievalExecutionResult;

  enrichmentChunks: readonly ContextEnrichmentChunk[];

  maxTokens: number;
}

export interface ContextAssemblerDependencies {
  createEvidenceId(): string;

  countTokens(text: string): number;
}