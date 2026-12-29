import type {
  ParsedBlock,
  ParsedDocument,
} from './parsed-document.js';

import type {
  DocumentChunk,
  DocumentVersionPublicationStatus,
} from './chunk.js';

export interface ChunkingOptions {
  chunkSize: number;
  chunkOverlap: number;
}

export interface ChunkVersionMetadata {
  version: string;
  publishedAt: Date | null;
  effectiveFrom: Date | null;
  effectiveTo: Date | null;
  status: DocumentVersionPublicationStatus;
}

export interface ChunkingDependencies {
  createId(input: {
    chunkIndex: number;
    content: string;
    contentSha256: string;
  }): string;
  countTokens(text: string): number;
  hashContent(text: string): string;
}

interface TextRange {
  startIndex: number;
  endIndex: number;
}

/**
 * 按优先级寻找适合的切分边界。
 *
 * 只在目标位置附近寻找，避免为了寻找段落边界
 * 让 Chunk 长度无限增大。
 */
function findSplitPoint(
  text: string,
  startIndex: number,
  targetIndex: number,
): number {
  const minimumIndex = startIndex + Math.floor(
    (targetIndex - startIndex) * 0.55,
  );

  const separators = [
    '\n\n',
    '\n',
    '。 ',
    '！ ',
    '？ ',
    '； ',
    '. ',
    '! ',
    '? ',
    '; ',
    ' ',
  ];

  for (const separator of separators) {
    const index = text.lastIndexOf(
      separator,
      targetIndex,
    );

    if (index >= minimumIndex) {
      return index + separator.length;
    }
  }

  return targetIndex;
}

/**
 * Recursive Splitting。
 *
 * 先寻找段落边界，再寻找行边界和句子边界。
 * 只有找不到合适边界时，才进行字符级强制切分。
 */
export function splitCanonicalText(
  text: string,
  options: ChunkingOptions,
): TextRange[] {
  if (!text.trim()) {
    return [];
  }

  if (
    options.chunkSize <= 0 ||
    options.chunkOverlap < 0 ||
    options.chunkOverlap >= options.chunkSize
  ) {
    throw new Error('Invalid chunking options');
  }

  const ranges: TextRange[] = [];

  let startIndex = 0;

  while (startIndex < text.length) {
    const targetIndex = Math.min(
      startIndex + options.chunkSize,
      text.length,
    );

    let endIndex = targetIndex;

    if (targetIndex < text.length) {
      endIndex = findSplitPoint(
        text,
        startIndex,
        targetIndex,
      );
    }

    if (endIndex <= startIndex) {
      endIndex = targetIndex;
    }

    ranges.push({
      startIndex,
      endIndex,
    });

    if (endIndex >= text.length) {
      break;
    }

    const nextStart = Math.max(
      startIndex + 1,
      endIndex - options.chunkOverlap,
    );

    startIndex = nextStart;
  }

  return ranges;
}

function findSourceBlock(
  blocks: readonly ParsedBlock[],
  startIndex: number,
  endIndex: number,
): ParsedBlock | undefined {
  return blocks.find(
    (block) =>
      block.startIndex < endIndex &&
      startIndex < block.endIndex,
  );
}

/**
 * 将 Canonical Text 切分为 DocumentChunk。
 *
 * Chunk 内容始终直接从 Canonical Text 截取，
 * 不再对 Chunk 单独 trim 或修改内容。
 */
export function createDocumentChunks(
  document: ParsedDocument,
  version: ChunkVersionMetadata,
  dependencies: ChunkingDependencies,
  options: ChunkingOptions = {
    chunkSize: 1200,
    chunkOverlap: 150,
  },
): DocumentChunk[] {
  const ranges = splitCanonicalText(
    document.canonicalText,
    options,
  );

  return ranges.map((range, chunkIndex) => {
    const content = document.canonicalText.slice(
      range.startIndex,
      range.endIndex,
    );

    const sourceBlock = findSourceBlock(
      document.blocks,
      range.startIndex,
      range.endIndex,
    );
    const contentSha256 = dependencies.hashContent(content);

    const chunkId = dependencies.createId({
      chunkIndex,
      content,
      contentSha256,
    });

    const metadata = {
      documentId: document.documentId,
      documentVersionId: document.documentVersionId,
      chunkId,
      chunkIndex,
      startIndex: range.startIndex,
      endIndex: range.endIndex,
      version: version.version,
      publishedAt: version.publishedAt,
      effectiveFrom: version.effectiveFrom,
      effectiveTo: version.effectiveTo,
      status: version.status,
      ...(sourceBlock?.sectionPath
        ? { sectionPath: sourceBlock.sectionPath }
        : {}),
      ...(sourceBlock?.structureConfidence !== undefined
        ? {
            structureConfidence:
              sourceBlock.structureConfidence,
          }
        : {}),
      ...(sourceBlock?.pageNumber !== undefined
        ? { pageNumber: sourceBlock.pageNumber }
        : {}),
    };

    return {
      content,
      contentSha256,
      tokenCount: dependencies.countTokens(content),
      metadata,
    };
  });
}