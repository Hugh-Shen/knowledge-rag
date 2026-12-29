import type {
  EvidenceSource,
} from './context-types.js';

import type {
  RetrievalResult,
} from '../retrieval/retrieval-result.js';

export interface ContextChunkFragment {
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
    name: string;
  };

  documentVersion: {
    id: string;
    versionNumber: number;
    versionLabel: string | null;

    publicationStatus:
      | 'DRAFT'
      | 'PUBLISHED'
      | 'SUPERSEDED'
      | 'WITHDRAWN';

    publishedAt: Date | null;
    effectiveFrom: Date | null;
    effectiveTo: Date | null;
  };

  validityStatus:
    | 'VALID'
    | 'NOT_YET_EFFECTIVE'
    | 'EXPIRED'
    | 'DRAFT'
    | 'WITHDRAWN'
    | 'UNKNOWN';

  source: EvidenceSource;

  authorityAssessment: RetrievalResult['authorityAssessment'];
}

export interface MergedContextInterval {
  document: ContextChunkFragment['document'];

  documentVersion:
    ContextChunkFragment['documentVersion'];

  validityStatus:
    ContextChunkFragment['validityStatus'];

  content: string;

  startIndex: number;
  endIndex: number;

  sources: EvidenceSource[];

  sectionPath?: readonly string[];

  authorityAssessment: RetrievalResult['authorityAssessment'];
}

/**
 * 同一 DocumentVersion 中，如果相同原文区间
 * 对应的文本内容不同，则拒绝合并。
 */
export class ContextIntervalInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContextIntervalInvariantError';
  }
}

function assertSameCoordinateSpace(
  current: MergedContextInterval,
  next: ContextChunkFragment,
): void {
  if (
    current.document.id !== next.document.id ||
    current.documentVersion.id !==
      next.documentVersion.id
  ) {
    throw new ContextIntervalInvariantError(
      'Cannot merge chunks from different Document or DocumentVersion',
    );
  }

  if (
    current.validityStatus !== next.validityStatus
  ) {
    throw new ContextIntervalInvariantError(
      'Chunks from the same DocumentVersion have inconsistent validity status',
    );
  }

  if (
    current.authorityAssessment !==
    next.authorityAssessment
  ) {
    throw new ContextIntervalInvariantError(
      'Chunks from the same interval have inconsistent authority assessment',
    );
  }
}

/**
 * 合并同一 DocumentVersion 中重叠或连续的文本区间。
 *
 * 区间使用 [startIndex, endIndex)。
 * 索引单位为 UTF-16 code unit。
 */
export function mergeContextIntervals(
  fragments: readonly ContextChunkFragment[],
): MergedContextInterval[] {
  if (fragments.length === 0) {
    return [];
  }

  const sorted = [...fragments].sort((left, right) => {
    if (
      left.chunk.startIndex !==
      right.chunk.startIndex
    ) {
      return (
        left.chunk.startIndex -
        right.chunk.startIndex
      );
    }

    // 相同起点时先处理较长区间。
    return (
      right.chunk.endIndex -
      left.chunk.endIndex
    );
  });

  const result: MergedContextInterval[] = [];

  let current: MergedContextInterval | undefined;

  for (const fragment of sorted) {
    const { chunk } = fragment;

    if (!current) {
      current = {
        document: fragment.document,
        documentVersion: fragment.documentVersion,
        validityStatus: fragment.validityStatus,

        content: chunk.content,

        startIndex: chunk.startIndex,
        endIndex: chunk.endIndex,

        sources: [fragment.source],

        authorityAssessment: fragment.authorityAssessment,

        ...(chunk.sectionPath
          ? { sectionPath: chunk.sectionPath }
          : {}),
      };

      continue;
    }

    assertSameCoordinateSpace(
      current,
      fragment,
    );

    /**
     * 存在真实文本间隔，不直接合并。
     */
    if (chunk.startIndex > current.endIndex) {
      result.push(current);

      current = {
        document: fragment.document,
        documentVersion: fragment.documentVersion,
        validityStatus: fragment.validityStatus,

        content: chunk.content,

        startIndex: chunk.startIndex,
        endIndex: chunk.endIndex,

        sources: [fragment.source],

        authorityAssessment: fragment.authorityAssessment,

        ...(chunk.sectionPath
          ? { sectionPath: chunk.sectionPath }
          : {}),
      };

      continue;
    }

    /**
     * 当前两个区间重叠或连续。
     */
    const overlapLength = Math.max(
      0,
      Math.min(
        current.endIndex,
        chunk.endIndex,
      ) - chunk.startIndex,
    );

    const currentOffset =
      chunk.startIndex - current.startIndex;

    const currentOverlap = current.content.slice(
      currentOffset,
      currentOffset + overlapLength,
    );

    const nextOverlap = chunk.content.slice(
      0,
      overlapLength,
    );

    if (currentOverlap !== nextOverlap) {
      throw new ContextIntervalInvariantError(
        `Overlapping text mismatch between chunks ` +
        `${current.sources[current.sources.length - 1]!.chunkId} ` +
        `and ${chunk.id}`,
      );
    }

    /**
     * 只追加尚未覆盖的文本。
     */
    if (chunk.endIndex > current.endIndex) {
      const appendFrom =
        current.endIndex - chunk.startIndex;

      current.content += chunk.content.slice(
        appendFrom,
      );

      current.endIndex = chunk.endIndex;
    }

    current.sources.push(fragment.source);

    /**
     * 如果合并后的范围包含多个章节，
     * 不保留单一 sectionPath。
     *
     * 章节路径只是辅助元数据，不是合并依据。
     */
    if (
      current.sectionPath &&
      (
        !chunk.sectionPath ||
        current.sectionPath.join('/') !==
          chunk.sectionPath.join('/')
      )
    ) {
      delete current.sectionPath;
    }
  }

  if (current) {
    result.push(current);
  }

  return result;
}