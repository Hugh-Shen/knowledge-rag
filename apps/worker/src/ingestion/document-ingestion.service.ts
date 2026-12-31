import {
  Inject,
  Injectable,
} from '@nestjs/common';

import {
  createHash,
} from 'node:crypto';

import {
  encode,
} from 'gpt-tokenizer';

import {
  buildParsedDocument,
  createDocumentChunks,
} from '@knowledge-rag/rag-core';

import type {
  EmbeddingProvider,
} from '@knowledge-rag/rag-core';

import type {
  IndexDocumentJobPayload,
} from '@knowledge-rag/contracts';

import {
  DocumentIngestionRepository,
  VectorRepository,
} from '@knowledge-rag/database';

import {
  OBJECT_STORAGE,
} from '@knowledge-rag/storage';

import type {
  ObjectStorage,
} from '@knowledge-rag/storage';

import {
  EMBEDDING_PROVIDER,
} from '../embedding/embedding.tokens.js';

import {
  DocumentParserRegistry,
} from './document-parser.registry.js';

export class IngestionInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IngestionInvariantError';
  }
}

/**
 * 根据 DocumentVersion、Chunk 顺序和内容 Hash
 * 生成确定性的 UUID。
 *
 * 同一版本中相同位置、相同内容的 Chunk，
 * 在重新索引时会得到相同 ID。
 */
function createStableChunkId(input: {
  documentVersionId: string;
  chunkIndex: number;
  contentSha256: string;
}): string {
  const hex = createHash('sha256')
    .update(
      [
        input.documentVersionId,
        input.chunkIndex,
        input.contentSha256,
      ].join(':'),
    )
    .digest('hex')
    .slice(0, 32)
    .split('');

  // 设置 UUID version 5 和 RFC 4122 variant 位。
  hex[12] = '5';

  hex[16] = (
    (parseInt(hex[16], 16) & 0x3) | 0x8
  ).toString(16);

  const value = hex.join('');

  return [
    value.slice(0, 8),
    value.slice(8, 12),
    value.slice(12, 16),
    value.slice(16, 20),
    value.slice(20),
  ].join('-');
}

@Injectable()
export class DocumentIngestionService {
  constructor(
    private readonly repository: DocumentIngestionRepository,

    private readonly parserRegistry: DocumentParserRegistry,

    private readonly vectorRepository: VectorRepository,

    @Inject(OBJECT_STORAGE)
    private readonly storage: ObjectStorage,

    @Inject(EMBEDDING_PROVIDER)
    private readonly embeddingProvider: EmbeddingProvider,
  ) {}

  async process(
    payload: IndexDocumentJobPayload,
    onProgress?: (progress: number) => Promise<void>,
  ): Promise<'COMPLETED' | 'SKIPPED'> {
    const source = await this.repository.startIngestion({
      indexingJobId: payload.indexingJobId,
      documentId: payload.documentId,
      documentVersionId: payload.documentVersionId,
    });

    if (source.state === 'INVALID') {
      throw new IngestionInvariantError(
        'IndexingJob 与 Document / DocumentVersion 关系不匹配',
      );
    }

    if (source.state === 'SKIP') {
      return 'SKIPPED';
    }

    await onProgress?.(5);

    const stream = await this.storage.get(
      source.storageKey,
    );

    const fileBuffer = await this.readStream(stream);

    if (fileBuffer.length === 0) {
      throw new Error('原始文件内容为空');
    }

    await onProgress?.(15);

    // 1. 根据文件类型选择 Parser。
    const parsed = await this.parserRegistry.parse({
      documentId: source.documentId,
      documentVersionId: source.documentVersionId,
      originalFilename: source.originalFilename,
      mimeType: source.mimeType,
      buffer: fileBuffer,
    });

    await onProgress?.(40);

    // 2. 生成 Canonical Text。
    const document = buildParsedDocument({
      documentId: source.documentId,
      documentVersionId: source.documentVersionId,

      blocks: parsed.blocks,

      parserMetadata: {
        parserName: parsed.parserName,
        parserVersion: parsed.parserVersion,
        sourceMimeType: source.mimeType,
        parsedAt: new Date().toISOString(),
      },
    });

    if (!document.canonicalText.trim()) {
      throw new Error(
        'Canonical Text 为空，不能继续生成 Chunk',
      );
    }

    const canonicalTextSha256 = createHash('sha256')
      .update(document.canonicalText, 'utf8')
      .digest('hex');

    await onProgress?.(50);

    // 3. 生成 Chunk。
    const chunks = createDocumentChunks(
      document,

      {
        version:
          source.versionLabel ??
          String(source.versionNumber),

        publishedAt: source.publishedAt,
        effectiveFrom: source.effectiveFrom,
        effectiveTo: source.effectiveTo,
        status: source.publicationStatus,
      },

      {
        createId: ({ chunkIndex, contentSha256 }) =>
          createStableChunkId({
            documentVersionId: source.documentVersionId,
            chunkIndex,
            contentSha256,
          }),

        countTokens: (text) => encode(text).length,

        hashContent: (text) =>
          createHash('sha256')
            .update(text, 'utf8')
            .digest('hex'),
      },

      {
        chunkSize: 1200,
        chunkOverlap: 150,
      },
    );

    if (chunks.length === 0) {
      throw new Error(
        'Canonical Text 没有生成任何有效 Chunk',
      );
    }

    await onProgress?.(60);

    // 4. 查询当前版本中可以复用的向量。
    const existingVectors =
      await this.vectorRepository.findExisting({
        model: this.embeddingProvider.model,

        dimensions: this.embeddingProvider.dimensions,

        chunks: chunks.map((chunk) => ({
          chunkId: chunk.metadata.chunkId,
          contentSha256: chunk.contentSha256,
        })),
      });

    // 5. 只为没有可复用向量的 Chunk 生成 Embedding。
    const missingChunks = chunks.filter(
      (chunk) =>
        !existingVectors.has(chunk.metadata.chunkId),
    );

    const generatedVectors = missingChunks.length > 0
      ? await this.embeddingProvider.embedDocuments(
          missingChunks.map((chunk) => chunk.content),
        )
      : [];

    const generatedByChunkId = new Map<
      string,
      readonly number[]
    >();

    missingChunks.forEach((chunk, index) => {
      generatedByChunkId.set(
        chunk.metadata.chunkId,
        generatedVectors[index],
      );
    });

    // 6. 组装每个 Chunk 对应的最终向量。
    const embeddings = chunks.map((chunk) => {
      const chunkId = chunk.metadata.chunkId;

      const vector =
        existingVectors.get(chunkId) ??
        generatedByChunkId.get(chunkId);

      if (!vector) {
        throw new Error(
          `Missing embedding for Chunk: ${chunkId}`,
        );
      }

      if (
        vector.length !== this.embeddingProvider.dimensions
      ) {
        throw new Error(
          `Embedding dimension mismatch: ${chunkId}`,
        );
      }

      return {
        chunkId,

        embeddingModel: this.embeddingProvider.model,

        dimensions: this.embeddingProvider.dimensions,

        contentSha256: chunk.contentSha256,

        vector,
      };
    });

    await onProgress?.(85);

    // 7. 在同一事务中完成 Chunk、Embedding 和任务状态持久化。
    await this.repository.completeIngestion({
      indexingJobId: source.indexingJobId,
      documentId: source.documentId,
      documentVersionId: source.documentVersionId,

      canonicalText: document.canonicalText,
      canonicalTextSha256,

      parserMetadata: {
        ...document.parserMetadata,
      },

      chunks: chunks.map((chunk) => ({
        id: chunk.metadata.chunkId,
        chunkIndex: chunk.metadata.chunkIndex,

        content: chunk.content,
        contentSha256: chunk.contentSha256,
        tokenCount: chunk.tokenCount,

        startIndex: chunk.metadata.startIndex,
        endIndex: chunk.metadata.endIndex,

        sectionPath: chunk.metadata.sectionPath,

        structureConfidence:
          chunk.metadata.structureConfidence,

        pageNumber: chunk.metadata.pageNumber,
      })),

      embeddings,
    });

    await onProgress?.(100);

    return 'COMPLETED';
  }

  async markFailure(input: {
    payload: IndexDocumentJobPayload;
    error: unknown;
    willRetry: boolean;
  }): Promise<void> {
    const error =
      input.error instanceof Error
        ? input.error
        : new Error(String(input.error));

    await this.repository.failIngestion({
      indexingJobId: input.payload.indexingJobId,
      documentVersionId: input.payload.documentVersionId,

      errorCode: 'DOCUMENT_INGESTION_FAILED',
      errorMessage: error.message,

      willRetry: input.willRetry,
    });
  }

  private async readStream(
    stream: NodeJS.ReadableStream,
  ): Promise<Buffer> {
    const chunks: Buffer[] = [];

    for await (
      const chunk of stream as AsyncIterable<
        Buffer | Uint8Array | string
      >
    ) {
      chunks.push(
        Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(chunk),
      );
    }

    return Buffer.concat(chunks);
  }
}