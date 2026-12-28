import {
  Inject,
  Injectable,
} from '@nestjs/common';

import {
  createHash,
  randomUUID,
} from 'node:crypto';

import {
  encode,
} from 'gpt-tokenizer';

import {
  buildParsedDocument,
  createDocumentChunks,
} from '@knowledge-rag/rag-core';

import type {
  IndexDocumentJobPayload,
} from '@knowledge-rag/contracts';

import {
  DocumentIngestionRepository,
} from '@knowledge-rag/database';

import {
  OBJECT_STORAGE,
} from '@knowledge-rag/storage';

import type {
  ObjectStorage,
} from '@knowledge-rag/storage';

import {
  DocumentParserRegistry,
} from './document-parser.registry.js';

export class IngestionInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IngestionInvariantError';
  }
}

@Injectable()
export class DocumentIngestionService {
  constructor(
    private readonly repository: DocumentIngestionRepository,

    private readonly parserRegistry: DocumentParserRegistry,

    @Inject(OBJECT_STORAGE)
    private readonly storage: ObjectStorage,
  ) {}

  /**
   * 执行一次完整的文档摄取。
   */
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

    const stream = await this.storage.get(source.storageKey);

    const fileBuffer = await this.readStream(stream);

    if (fileBuffer.length === 0) {
      throw new Error('原始文件内容为空');
    }

    await onProgress?.(15);

    const parsed = await this.parserRegistry.parse({
      documentId: source.documentId,
      documentVersionId: source.documentVersionId,
      originalFilename: source.originalFilename,
      mimeType: source.mimeType,
      buffer: fileBuffer,
    });

    await onProgress?.(45);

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

    await onProgress?.(60);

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
        createId: randomUUID,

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

    if (!chunks.length) {
      throw new Error(
        'Canonical Text 没有生成任何有效 Chunk',
      );
    }

    await onProgress?.(80);

    await this.repository.completeIngestion({
      indexingJobId: source.indexingJobId,
      documentId: source.documentId,
      documentVersionId: source.documentVersionId,

      canonicalText: document.canonicalText,
      canonicalTextSha256,

      parserMetadata: { ...document.parserMetadata },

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
    });

    await onProgress?.(100);

    return 'COMPLETED';
  }

  /**
   * 根据 BullMQ 当前重试情况更新业务任务状态。
   */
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

  /**
   * 将 Storage Readable 转换成 Buffer。
   *
   * 文件已经有上传大小限制，因此这里不需要
   * 把整个文件放进 BullMQ Payload。
   */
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