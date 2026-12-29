import type {
  RetrievalExecutionResult,
  RetrievalResult,
  EvidenceBand,
  DocumentValidityStatus,
} from '../retrieval/retrieval-result.js';

import type {
  AssembledContext,
  AssembledEvidence,
  AssembledDocumentGroup,
  ContextAssemblerDependencies,
  ContextAssemblerInput,
  ContextEnrichmentChunk,
  ContextSourceKind,
  EvidenceSource,
  PotentialVersionConflict,
  ContextAssemblyWarning,
} from './context-types.js';

import {
  mergeContextIntervals,
} from './interval-merge.js';

import type {
  ContextChunkFragment,
} from './interval-merge.js';

export class ContextAssemblyInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContextAssemblyInvariantError';
  }
}

const EXCLUDED_VALIDITY_STATUSES =
  new Set<DocumentValidityStatus>([
    'NOT_YET_EFFECTIVE',
    'EXPIRED',
    'DRAFT',
    'WITHDRAWN',
  ]);

const CORE_THRESHOLD = 9;
const SUPPLEMENT_THRESHOLD = 7.5;

function createGroupKey(
  documentId: string,
  documentVersionId: string,
): string {
  return `${documentId}:${documentVersionId}`;
}

function assertValidChunk(input: {
  id: string;
  index: number;
  content: string;
  contentSha256: string;
  tokenCount: number;
  startIndex: number;
  endIndex: number;
}): void {
  if (!input.id.trim()) {
    throw new ContextAssemblyInvariantError(
      'Chunk ID must not be empty',
    );
  }

  if (
    !Number.isInteger(input.index) ||
    input.index < 0
  ) {
    throw new ContextAssemblyInvariantError(
      `Invalid chunkIndex: ${input.id}`,
    );
  }

  if (
    !Number.isInteger(input.startIndex) ||
    !Number.isInteger(input.endIndex) ||
    input.startIndex < 0 ||
    input.endIndex <= input.startIndex
  ) {
    throw new ContextAssemblyInvariantError(
      `Invalid text range: ${input.id}`,
    );
  }

  /**
   * Node.js 中 String.length 和 slice 都采用 UTF-16 code unit。
   *
   * 因此 Chunk 的长度必须与原始文本区间长度严格一致。
   */
  if (
    input.content.length !==
    input.endIndex - input.startIndex
  ) {
    throw new ContextAssemblyInvariantError(
      `Chunk content length does not match its source range: ${input.id}`,
    );
  }

  if (
    !/^[a-f0-9]{64}$/i.test(input.contentSha256)
  ) {
    throw new ContextAssemblyInvariantError(
      `Invalid Chunk SHA-256: ${input.id}`,
    );
  }

  if (
    !Number.isInteger(input.tokenCount) ||
    input.tokenCount < 0
  ) {
    throw new ContextAssemblyInvariantError(
      `Invalid Chunk token count: ${input.id}`,
    );
  }
}

function validateRetrievalResult(
  result: RetrievalResult,
  retrieval: RetrievalExecutionResult,
): void {
  assertValidChunk({
    id: result.chunk.id,
    index: result.chunk.index,
    content: result.chunk.content,
    contentSha256: result.chunk.contentSha256,
    tokenCount: result.chunk.tokenCount,
    startIndex: result.chunk.startIndex,
    endIndex: result.chunk.endIndex,
  });

  if (
    !result.document.id ||
    !result.documentVersion.id
  ) {
    throw new ContextAssemblyInvariantError(
      `Missing Document metadata: ${result.chunk.id}`,
    );
  }

  if (
    result.document.tenantId !==
    retrieval.scopeSnapshot.tenantId
  ) {
    throw new ContextAssemblyInvariantError(
      `Cross-tenant RetrievalResult detected: ${result.chunk.id}`,
    );
  }

  if (
    !retrieval.scopeSnapshot.knowledgeBaseIds.includes(
      result.document.knowledgeBaseId,
    )
  ) {
    throw new ContextAssemblyInvariantError(
      `RetrievalResult is outside authorized KnowledgeBase scope: ${result.chunk.id}`,
    );
  }

  if (
    !Number.isFinite(result.relevance.score) ||
    result.relevance.score < 0 ||
    result.relevance.score > 10
  ) {
    throw new ContextAssemblyInvariantError(
      `Invalid semantic relevance score: ${result.chunk.id}`,
    );
  }

  if (
    result.relevance.score >= CORE_THRESHOLD &&
    result.relevance.band !== 'CORE'
  ) {
    throw new ContextAssemblyInvariantError(
      `Incorrect evidence band: ${result.chunk.id}`,
    );
  }

  if (
    result.relevance.score >= SUPPLEMENT_THRESHOLD &&
    result.relevance.score < CORE_THRESHOLD &&
    result.relevance.band !== 'SUPPLEMENT'
  ) {
    throw new ContextAssemblyInvariantError(
      `Incorrect evidence band: ${result.chunk.id}`,
    );
  }

  if (
    result.validity.asOf.getTime() !==
    retrieval.asOf.getTime()
  ) {
    throw new ContextAssemblyInvariantError(
      `Inconsistent validity timestamp: ${result.chunk.id}`,
    );
  }
}

function createSource(input: {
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
}): EvidenceSource {
  return {
    ...input,
  };
}

function fromRetrievalResult(
  result: RetrievalResult,
): ContextChunkFragment {
  return {
    chunk: {
      id: result.chunk.id,
      index: result.chunk.index,

      content: result.chunk.content,
      contentSha256: result.chunk.contentSha256,
      tokenCount: result.chunk.tokenCount,

      startIndex: result.chunk.startIndex,
      endIndex: result.chunk.endIndex,
      
      ...(result.chunk.sectionPath !== undefined
        ? { sectionPath: result.chunk.sectionPath }
        : {}),
      ...(result.chunk.structureConfidence !== undefined
        ? {
            structureConfidence:
              result.chunk.structureConfidence,
          }
        : {}),
      ...(result.chunk.pageNumber !== undefined
        ? { pageNumber: result.chunk.pageNumber }
        : {}),
    },

    document: {
      id: result.document.id,
      name: result.document.name,
    },

    documentVersion: result.documentVersion,

    validityStatus: result.validity.status,

    authorityAssessment: result.authorityAssessment,

    source: createSource({
      chunkId: result.chunk.id,
      chunkIndex: result.chunk.index,

      documentId: result.document.id,
      documentVersionId:
        result.documentVersion.id,

      startIndex: result.chunk.startIndex,
      endIndex: result.chunk.endIndex,

      contentSha256:
        result.chunk.contentSha256,

      pageNumber:
        result.chunk.pageNumber ?? null,

      kind: 'RETRIEVED',

      relevanceScore: result.relevance.score,
      retrievalRank: result.retrieval.rank,
      retrieval: null,
    }),
  };
}

function fromEnrichmentChunk(
  result: ContextEnrichmentChunk,
): ContextChunkFragment {
  return {
    chunk: {
      id: result.chunk.id,
      index: result.chunk.index,

      content: result.chunk.content,
      contentSha256: result.chunk.contentSha256,
      tokenCount: result.chunk.tokenCount,

      startIndex: result.chunk.startIndex,
      endIndex: result.chunk.endIndex,

      ...(result.chunk.sectionPath !== undefined
        ? { sectionPath: result.chunk.sectionPath }
        : {}),
      ...(result.chunk.structureConfidence !== undefined
        ? {
            structureConfidence:
              result.chunk.structureConfidence,
          }
        : {}),
      ...(result.chunk.pageNumber !== undefined
        ? { pageNumber: result.chunk.pageNumber }
        : {}),
    },

    document: {
      id: result.document.id,
      name: result.document.name,
    },

    documentVersion: result.documentVersion,

    validityStatus: result.validity.status,

    authorityAssessment: result.authorityAssessment,

    source: createSource({
      chunkId: result.chunk.id,
      chunkIndex: result.chunk.index,

      documentId: result.document.id,
      documentVersionId:
        result.documentVersion.id,

      startIndex: result.chunk.startIndex,
      endIndex: result.chunk.endIndex,

      contentSha256:
        result.chunk.contentSha256,

      pageNumber:
        result.chunk.pageNumber ?? null,

      kind: 'ENRICHMENT',

      // 相邻补充文本没有经过独立的 Reranker 评分。
      relevanceScore: null,
      retrievalRank: null,
      retrieval: null,
    }),
  };
}

function assertSameChunk(
  left: ContextChunkFragment,
  right: ContextChunkFragment,
): void {
  if (
    left.document.id !== right.document.id ||
    left.documentVersion.id !==
      right.documentVersion.id ||
    left.chunk.contentSha256 !==
      right.chunk.contentSha256 ||
    left.chunk.startIndex !==
      right.chunk.startIndex ||
    left.chunk.endIndex !==
      right.chunk.endIndex ||
    left.chunk.content !== right.chunk.content
  ) {
    throw new ContextAssemblyInvariantError(
      `The same Chunk ID has inconsistent source data: ${left.chunk.id}`,
    );
  }
}

/**
 * 按 Chunk ID 去重。
 *
 * 同一个 Chunk 如果既出现在 RetrievalResult，
 * 又出现在相邻补充结果中，优先保留 RETRIEVED 来源。
 */
function deduplicateFragments(
  fragments: readonly ContextChunkFragment[],
): ContextChunkFragment[] {
  const map = new Map<string, ContextChunkFragment>();

  for (const fragment of fragments) {
    const existing = map.get(fragment.chunk.id);

    if (!existing) {
      map.set(fragment.chunk.id, fragment);
      continue;
    }

    assertSameChunk(existing, fragment);

    if (
      existing.source.kind === 'ENRICHMENT' &&
      fragment.source.kind === 'RETRIEVED'
    ) {
      map.set(fragment.chunk.id, fragment);
    }
  }

  return [...map.values()];
}

function isValidEvidenceStatus(
  status: DocumentValidityStatus,
): boolean {
  return !EXCLUDED_VALIDITY_STATUSES.has(status);
}

function validateEnrichmentChunk(
  result: ContextEnrichmentChunk,
  retrieval: RetrievalExecutionResult,
  coreAnchors: readonly RetrievalResult[],
): boolean {
  assertValidChunk({
    id: result.chunk.id,
    index: result.chunk.index,
    content: result.chunk.content,
    contentSha256: result.chunk.contentSha256,
    tokenCount: result.chunk.tokenCount,
    startIndex: result.chunk.startIndex,
    endIndex: result.chunk.endIndex,
  });

  if (
    result.document.tenantId !==
    retrieval.scopeSnapshot.tenantId
  ) {
    throw new ContextAssemblyInvariantError(
      `Cross-tenant enrichment Chunk detected: ${result.chunk.id}`,
    );
  }

  if (
    !retrieval.scopeSnapshot.knowledgeBaseIds.includes(
      result.document.knowledgeBaseId,
    )
  ) {
    throw new ContextAssemblyInvariantError(
      `Enrichment Chunk is outside authorized scope: ${result.chunk.id}`,
    );
  }

  if (
    result.validity.asOf.getTime() !==
    retrieval.asOf.getTime()
  ) {
    throw new ContextAssemblyInvariantError(
      `Enrichment Chunk has inconsistent validity timestamp: ${result.chunk.id}`,
    );
  }

  if (!isValidEvidenceStatus(result.validity.status)) {
    return false;
  }

  /**
   * 相邻补充必须来自同一个文档版本，
   * 并且 chunkIndex 只能相差 1。
   *
   * 不依赖 sectionPath。
   */
  return coreAnchors.some((anchor) => {
    if (
      anchor.document.id !== result.document.id ||
      anchor.documentVersion.id !==
        result.documentVersion.id
    ) {
      return false;
    }

    const indexDistance = Math.abs(
      anchor.chunk.index - result.chunk.index,
    );

    if (indexDistance !== 1) {
      return false;
    }

    /**
     * 还要确保两个原文区间实际重叠或连续。
     */
    return (
      result.chunk.startIndex <=
        anchor.chunk.endIndex &&
      anchor.chunk.startIndex <=
        result.chunk.endIndex
    );
  });
}

function getEvidenceBand(
  score: number,
): EvidenceBand {
  return score >= CORE_THRESHOLD
    ? 'CORE'
    : 'SUPPLEMENT';
}

function buildEvidence(
  input: {
    document: ContextChunkFragment['document'];

    documentVersion:
      ContextChunkFragment['documentVersion'];

    validityStatus: DocumentValidityStatus;

    interval: ReturnType<
      typeof mergeContextIntervals
    >[number];
  },
  dependencies: ContextAssemblerDependencies,
): AssembledEvidence {
  const retrievedSources = input.interval.sources.filter(
    (source) =>
      source.kind === 'RETRIEVED' &&
      source.relevanceScore !== null,
  );

  if (retrievedSources.length === 0) {
    throw new ContextAssemblyInvariantError(
      'An assembled Evidence must contain at least one Retrieval source',
    );
  }

  const relevanceScore = Math.max(
    ...retrievedSources.map(
      (source) => source.relevanceScore!,
    ),
  );

  const sourceChunkIds = [
    ...new Set(
      input.interval.sources.map(
        (source) => source.chunkId,
      ),
    ),
  ];

  return {
    evidenceId: dependencies.createEvidenceId(),

    document: input.document,

    documentVersion: input.documentVersion,

    content: input.interval.content,

    startIndex: input.interval.startIndex,
    endIndex: input.interval.endIndex,

    contentTokenCount:
      dependencies.countTokens(
        input.interval.content,
      ),

    relevanceScore,

    evidenceBand: getEvidenceBand(relevanceScore),

    validityStatus: input.validityStatus,

    ...(input.interval.sectionPath
      ? {
          sectionPath: input.interval.sectionPath,
        }
      : {}),

    sourceChunkIds,

    authorityAssessment: input.interval.authorityAssessment,
  };
}

function buildDocumentGroups(
  evidence: readonly AssembledEvidence[],
): AssembledDocumentGroup[] {
  const documents = new Map<
    string,
    {
      documentName: string;
      versions: Map<
        string,
        AssembledDocumentGroup['versions'][number]
      >;
    }
  >();

  for (const item of evidence) {
    let document = documents.get(item.document.id);

    if (!document) {
      document = {
        documentName: item.document.name,
        versions: new Map(),
      };

      documents.set(item.document.id, document);
    }

    let version = document.versions.get(
      item.documentVersion.id,
    );

    if (!version) {
      version = {
        documentVersionId: item.documentVersion.id,
        versionNumber: item.documentVersion.versionNumber,
        versionLabel: item.documentVersion.versionLabel,
        publicationStatus:
          item.documentVersion.publicationStatus,

        effectiveFrom:
          item.documentVersion.effectiveFrom,

        effectiveTo:
          item.documentVersion.effectiveTo,

        evidenceIds: [],
      };

      document.versions.set(
        item.documentVersion.id,
        version,
      );
    }

    version.evidenceIds.push(item.evidenceId);
  }

  return [...documents.entries()]
    .map(([documentId, document]) => ({
      documentId,
      documentName: document.documentName,

      versions: [...document.versions.values()]
        .sort(
          (left, right) =>
            left.versionNumber -
            right.versionNumber,
        ),
    }))
    .sort((left, right) =>
      left.documentName.localeCompare(
        right.documentName,
      ),
    );
}

/**
 * 同一逻辑文档命中多个相关版本时，
 * 不能在 Assembly 阶段直接丢弃旧版本。
 *
 * 这里只记录潜在冲突，不擅自判断文本是否真正矛盾。
 */
function detectPotentialVersionConflicts(
  evidence: readonly AssembledEvidence[],
): PotentialVersionConflict[] {
  const documentGroups = buildDocumentGroups(evidence);

  const conflicts: PotentialVersionConflict[] = [];

  for (const group of documentGroups) {
    if (group.versions.length < 2) {
      continue;
    }

    const documentEvidence = evidence.filter(
      (item) =>
        item.document.id === group.documentId,
    );

    const hasUnknownValidity =
      documentEvidence.some(
        (item) =>
          item.validityStatus === 'UNKNOWN',
      );

    const allVersionsValid =
      group.versions.every((version) =>
        documentEvidence.some(
          (item) =>
            item.documentVersion.id ===
              version.documentVersionId &&
            item.validityStatus === 'VALID',
        ),
      );

    conflicts.push({
      documentId: group.documentId,
      documentName: group.documentName,

      kind: hasUnknownValidity
        ? 'UNKNOWN_VERSION_BOUNDARY'
        : allVersionsValid
          ? 'MULTIPLE_VALID_VERSIONS'
          : 'UNKNOWN_VERSION_BOUNDARY',

      status: 'POTENTIAL',

      documentVersionIds:
        group.versions.map(
          (version) => version.documentVersionId,
        ),

      evidenceIds:
        documentEvidence.map(
          (item) => item.evidenceId,
        ),

      explanation: hasUnknownValidity
        ? '多个相关版本的有效边界存在不确定性，需要在回答前比较版本信息。'
        : '同一逻辑文档的多个版本均与问题相关且被判断为当前有效，必须保留版本差异并谨慎回答。',

      omittedByTokenBudget: false,
    });
  }

  return conflicts;
}

function renderEvidence(
  evidence: AssembledEvidence,
): Record<string, unknown> {
  return {
    evidenceId: evidence.evidenceId,

    document: evidence.document.name,

    version: {
      versionNumber:
        evidence.documentVersion.versionNumber,

      versionLabel:
        evidence.documentVersion.versionLabel,

      publicationStatus:
        evidence.documentVersion.publicationStatus,

      publishedAt:
        evidence.documentVersion.publishedAt?.toISOString() ??
        null,

      effectiveFrom:
        evidence.documentVersion.effectiveFrom?.toISOString() ??
        null,

      effectiveTo:
        evidence.documentVersion.effectiveTo?.toISOString() ??
        null,
    },

    validity: evidence.validityStatus,

    documentAuthority: evidence.authorityAssessment,

    relevance: {
      score: evidence.relevanceScore,
      band: evidence.evidenceBand,
    },

    sourceRange: {
      startIndex: evidence.startIndex,
      endIndex: evidence.endIndex,
      indexUnit: 'UTF-16 code unit',
    },

    sectionPath:
      evidence.sectionPath ?? null,

    content: evidence.content,
  };
}

function renderContext(
  evidence: readonly AssembledEvidence[],
  conflicts: readonly PotentialVersionConflict[],
): string {
  const includedEvidenceIds = new Set(
    evidence.map((item) => item.evidenceId),
  );

  return JSON.stringify(
    {
      evidence: evidence.map(renderEvidence),

      potentialVersionConflicts:
        conflicts.map((conflict) => ({
          document: conflict.documentName,

          kind: conflict.kind,

          status: conflict.status,

          evidenceIds:
            conflict.evidenceIds.filter(
              (id) => includedEvidenceIds.has(id),
            ),

          totalCandidateEvidenceCount:
            conflict.evidenceIds.length,

          explanation: conflict.explanation,

          omittedByTokenBudget:
            conflict.omittedByTokenBudget,
        })),
    },
    null,
    2,
  );
}

interface BudgetUnit {
  documentId: string;
  evidence: AssembledEvidence[];
  isVersionBundle: boolean;
}

function compareEvidence(
  left: AssembledEvidence,
  right: AssembledEvidence,
): number {
  if (left.evidenceBand !== right.evidenceBand) {
    return left.evidenceBand === 'CORE' ? -1 : 1;
  }

  if (left.relevanceScore !== right.relevanceScore) {
    return right.relevanceScore - left.relevanceScore;
  }

  if (left.contentTokenCount !== right.contentTokenCount) {
    return left.contentTokenCount - right.contentTokenCount;
  }

  return left.evidenceId.localeCompare(
    right.evidenceId,
  );
}

/**
 * 以完整 Evidence 为单位分配 Token Budget。
 *
 * 不会对证据文本进行字符截断。
 */
function applyTokenBudget(input: {
  evidence: readonly AssembledEvidence[];
  conflicts: PotentialVersionConflict[];
  maxTokens: number;
  countTokens: (text: string) => number;
}): {
  evidence: AssembledEvidence[];
  conflicts: PotentialVersionConflict[];
  renderedContext: string;
  usedTokens: number;
  excludedEvidenceIds: string[];
  warnings: ContextAssemblyWarning[];
} {
  const {
    evidence,
    conflicts,
    maxTokens,
    countTokens,
  } = input;

  const included: AssembledEvidence[] = [];
  const excluded = new Set<string>();
  const warnings: ContextAssemblyWarning[] = [];

  const evidenceByDocument = new Map<
    string,
    AssembledEvidence[]
  >();

  for (const item of evidence) {
    const current =
      evidenceByDocument.get(item.document.id) ?? [];

    current.push(item);

    evidenceByDocument.set(
      item.document.id,
      current,
    );
  }

  const versionConflictDocuments = new Set(
    conflicts.map(
      (conflict) => conflict.documentId,
    ),
  );

  const versionBundles: BudgetUnit[] = [];
  const normalEvidence: AssembledEvidence[] = [];
  const extraVersionEvidence: AssembledEvidence[] = [];

  for (const [documentId, items] of evidenceByDocument) {
    if (!versionConflictDocuments.has(documentId)) {
      normalEvidence.push(...items);
      continue;
    }

    const byVersion = new Map<
      string,
      AssembledEvidence[]
    >();

    for (const item of items) {
      const versionId = item.documentVersion.id;

      const current = byVersion.get(versionId) ?? [];

      current.push(item);

      byVersion.set(versionId, current);
    }

    /**
     * 每个相关版本选择评分最高的一条 Evidence，
     * 组成一个必须整体保留的版本比较单元。
     */
    const representatives: AssembledEvidence[] = [];

    for (const versionItems of byVersion.values()) {
      versionItems.sort(compareEvidence);

      representatives.push(versionItems[0]!);

      extraVersionEvidence.push(
        ...versionItems.slice(1),
      );
    }

    versionBundles.push({
      documentId,
      evidence: representatives,
      isVersionBundle: true,
    });
  }

  versionBundles.sort((left, right) => {
    const scoreLeft = Math.max(
      ...left.evidence.map((item) => item.relevanceScore),
    );

    const scoreRight = Math.max(
      ...right.evidence.map((item) => item.relevanceScore),
    );

    return scoreRight - scoreLeft;
  });

  /**
   * 先检查所有多版本文档。
   *
   * 如果多个版本无法一起进入上下文，就不只保留其中一个版本。
   */
  const blockedVersionDocuments = new Set<string>();

  for (const bundle of versionBundles) {
    const candidate = [
      ...included,
      ...bundle.evidence,
    ].sort(compareEvidence);

    const rendered = renderContext(
      candidate,
      conflicts,
    );

    const tokens = countTokens(rendered);

    if (tokens <= maxTokens) {
      included.push(...bundle.evidence);
      continue;
    }

    blockedVersionDocuments.add(
      bundle.documentId,
    );

    for (const item of (
      evidenceByDocument.get(bundle.documentId) ?? []
    )) {
      excluded.add(item.evidenceId);
    }

    const conflict = conflicts.find(
      (item) =>
        item.documentId === bundle.documentId,
    );

    if (conflict) {
      conflict.omittedByTokenBudget = true;
    }

    warnings.push({
      code: 'VERSION_EVIDENCE_BUNDLE_EXCLUDED',

      message:
        `文档 ${bundle.documentId} 的多个版本无法整体放入当前 Token Budget，` +
        '为避免只保留其中一个版本导致信息偏差，已整体排除。',

      evidenceIds:
        bundle.evidence.map(
          (item) => item.evidenceId,
        ),
    });
  }

  /**
   * 普通单版本证据先按评分排序。
   */
  normalEvidence.sort(compareEvidence);

  /**
   * 多版本文档的代表证据已经成组加入；
   * 其他证据在代表版本成功进入上下文后再单独评估。
   */
  const remainingVersionEvidence =
    extraVersionEvidence
      .filter(
        (item) =>
          !blockedVersionDocuments.has(
            item.document.id,
          ),
      )
      .sort(compareEvidence);

  const candidates = [
    ...normalEvidence,
    ...remainingVersionEvidence,
  ];

  for (const item of candidates) {
    const next = [
      ...included,
      item,
    ].sort(compareEvidence);

    const rendered = renderContext(
      next,
      conflicts,
    );

    const tokens = countTokens(rendered);

    if (tokens <= maxTokens) {
      included.push(item);
    } else {
      excluded.add(item.evidenceId);
    }
  }

  const finalEvidence = included.sort(
    compareEvidence,
  );

  const renderedContext = renderContext(
    finalEvidence,
    conflicts,
  );

  const usedTokens = countTokens(
    renderedContext,
  );

  if (excluded.size > 0) {
    warnings.push({
      code: 'TOKEN_BUDGET_EXCEEDED',

      message:
        '部分完整 Evidence 因 Token Budget 限制未进入上下文，没有对证据文本进行截断。',

      evidenceIds: [...excluded],
    });
  }

  return {
    evidence: finalEvidence,
    conflicts,
    renderedContext,
    usedTokens,
    excludedEvidenceIds: [...excluded],
    warnings,
  };
}

/**
 * 组装最终上下文。
 *
 * 这是一个纯业务函数：
 * - 不访问数据库。
 * - 不调用 LLM。
 * - 不执行权限查询。
 * - 不读取文件。
 */
export function assembleContext(
  input: ContextAssemblerInput,
  dependencies: ContextAssemblerDependencies,
): AssembledContext {
  const {
    retrieval,
    enrichmentChunks,
    maxTokens,
  } = input;

  if (
    !Number.isInteger(maxTokens) ||
    maxTokens <= 0
  ) {
    throw new ContextAssemblyInvariantError(
      'maxTokens must be a positive integer',
    );
  }

  if (
    !retrieval.scopeSnapshot.tenantId ||
    !retrieval.scopeSnapshot.userId
  ) {
    throw new ContextAssemblyInvariantError(
      'Retrieval scope is incomplete',
    );
  }

  // 1. Metadata Validation + Retrieval Threshold Guard。
  const validResults = retrieval.results.filter(
    (result) => {
      validateRetrievalResult(result, retrieval);

      if (!isValidEvidenceStatus(result.validity.status)) {
        return false;
      }

      return (
        result.relevance.score >=
        SUPPLEMENT_THRESHOLD
      );
    },
  );

  // 2. Deduplication。
  const retrievedFragments = deduplicateFragments(
    validResults.map(fromRetrievalResult),
  );

  const coreAnchors = validResults.filter(
    (result) =>
      result.relevance.score >= CORE_THRESHOLD,
  );

  // 3. Context Enrichment。
  const validEnrichment = enrichmentChunks
    .filter((result) =>
      validateEnrichmentChunk(
        result,
        retrieval,
        coreAnchors,
      ),
    )
    .map(fromEnrichmentChunk);

  const fragments = deduplicateFragments([
    ...retrievedFragments,
    ...validEnrichment,
  ]);

  // 4. Document Grouping。
  const groupedFragments = new Map<
    string,
    ContextChunkFragment[]
  >();

  for (const fragment of fragments) {
    const key = createGroupKey(
      fragment.document.id,
      fragment.documentVersion.id,
    );

    const group = groupedFragments.get(key) ?? [];

    group.push(fragment);

    groupedFragments.set(key, group);
  }

  // 5. Chunk Interval Merging。
  const evidence: AssembledEvidence[] = [];

  for (const group of groupedFragments.values()) {
    const intervals = mergeContextIntervals(group);

    for (const interval of intervals) {
      const retrievedSources = interval.sources.filter(
        (source) =>
          source.kind === 'RETRIEVED' &&
          source.relevanceScore !== null,
      );

      if (retrievedSources.length === 0) {
        continue;
      }

      const score = Math.max(
        ...retrievedSources.map(
          (source) => source.relevanceScore!,
        ),
      );

      evidence.push(
        buildEvidence(
          {
            document: interval.document,
            documentVersion: interval.documentVersion,
            validityStatus: interval.validityStatus,
            interval,
          },
          dependencies,
        ),
      );

      // 语义分数来自 Retrieval Source，补充 Chunk 不参与评分。
      if (score < SUPPLEMENT_THRESHOLD) {
        throw new ContextAssemblyInvariantError(
          'An invalid low-relevance Evidence was assembled',
        );
      }
    }
  }

  // 6. Version Management + 7. Conflict Preservation。
  const conflicts = detectPotentialVersionConflicts(
    evidence,
  );

  // 8. Token Budget。
  const budgetResult = applyTokenBudget({
    evidence,
    conflicts,
    maxTokens,
    countTokens: dependencies.countTokens,
  });

  // 9. Source Mapping。
  const sourceMappings: Record<
    string,
    readonly EvidenceSource[]
  > = {};

  for (const item of budgetResult.evidence) {
    const sourceIds = new Set(item.sourceChunkIds);

    const sources: EvidenceSource[] = [];

    for (const group of groupedFragments.values()) {
      for (const fragment of group) {
        if (sourceIds.has(fragment.chunk.id)) {
          sources.push(fragment.source);
        }
      }
    }

    sourceMappings[item.evidenceId] = sources;
  }

  // 10. Context Construction。
  const documentGroups = buildDocumentGroups(
    budgetResult.evidence,
  );

  const warnings: ContextAssemblyWarning[] = [
    ...budgetResult.warnings,
  ];

  for (const conflict of budgetResult.conflicts) {
    warnings.push({
      code:
        conflict.kind === 'UNKNOWN_VERSION_BOUNDARY'
          ? 'VERSION_UNCERTAINTY'
          : 'POTENTIAL_VERSION_CONFLICT',

      message: conflict.explanation,

      evidenceIds: conflict.evidenceIds,
    });
  }

  return {
    query: retrieval.query,

    asOf: retrieval.asOf,
    retrievedAt: retrieval.retrievedAt,

    embeddingModel: retrieval.embeddingModel,
    rerankerModel: retrieval.rerankerModel,

    scopeSnapshot: retrieval.scopeSnapshot,

    evidence: budgetResult.evidence,

    documentGroups,

    sourceMappings,

    potentialConflicts:
      budgetResult.conflicts,

    warnings,

    renderedContext:
      budgetResult.renderedContext,

    tokenBudget: {
      maxTokens,

      usedTokens:
        budgetResult.usedTokens,

      remainingTokens: Math.max(
        0,
        maxTokens - budgetResult.usedTokens,
      ),

      truncated:
        budgetResult.excludedEvidenceIds.length > 0,

      includedEvidenceIds:
        budgetResult.evidence.map(
          (item) => item.evidenceId,
        ),

      excludedEvidenceIds:
        budgetResult.excludedEvidenceIds,
    },
  };
}