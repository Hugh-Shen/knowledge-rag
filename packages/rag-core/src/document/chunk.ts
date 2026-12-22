import type { TextRange } from './text-range.js';

/**
 * DocumentVersion 的业务发布状态。
 *
 * 注意：
 * 这不是索引处理状态。
 */
export type DocumentVersionPublicationStatus =
  | 'DRAFT'
  | 'PUBLISHED'
  | 'SUPERSEDED'
  | 'WITHDRAWN';

/**
 * Chunk 的来源与业务元数据。
 *
 * version、publishedAt、effectiveFrom、effectiveTo
 * 来自所属的 DocumentVersion。
 */
export interface ChunkMetadata extends TextRange {
  documentId: string;

  documentVersionId: string;

  chunkId: string;

  chunkIndex: number;

  /**
   * 可选章节路径。
   * 不存在可靠结构时不提供该字段。
   */
  sectionPath?: readonly string[];

  /**
   * 结构恢复置信度，范围 0 到 1。
   */
  structureConfidence?: number;

  /**
   * 可选的原始文件页码。
   */
  pageNumber?: number;

  /**
   * 业务版本标识。
   */
  version: string;

  publishedAt: Date | null;

  effectiveFrom: Date | null;

  effectiveTo: Date | null;

  status: DocumentVersionPublicationStatus;
}

/**
 * RAG 使用的 Chunk 领域对象。
 */
export interface DocumentChunk {
  content: string;

  contentSha256: string;

  tokenCount: number;

  metadata: ChunkMetadata;
}