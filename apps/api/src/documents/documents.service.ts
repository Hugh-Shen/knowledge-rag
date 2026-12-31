import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PinoLogger } from 'nestjs-pino';

import { createHash, randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';

import {
  DocumentRepository,
  isIndexingJobIdempotencyConflict,
} from '@knowledge-rag/database';

import type { IndexDocumentJobPayload } from '@knowledge-rag/contracts';

import {
  OBJECT_STORAGE,
} from '@knowledge-rag/storage';

import type {
  ObjectStorage,
} from '@knowledge-rag/storage';

import type {
  DocumentListItem,
} from '@knowledge-rag/database';

import {
  IndexingQueueService,
} from '../queue/indexing-queue.service.js';

import {
  validateDocumentFile,
  type UploadedDocumentFile,
} from './document-upload.validator.js';

import type {
  DocumentAccessScope,
  DocumentUploadResult,
} from './documents.types.js';

interface StoredUploadInput {
  scope: DocumentAccessScope;
  file: UploadedDocumentFile;
  idempotencyKey: string;
  documentId?: string;
}

interface DocumentVersionRecord {
  id: string;
  documentId: string;
  versionNumber: number;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  processingStatus: string;
  publicationStatus: string;
}

interface IndexingJobRecord {
  id: string;
  type: string;
  status: string;
  bullmqJobId?: string | null;
}

@Injectable()
export class DocumentsService {
  constructor(
    private readonly documentRepository: DocumentRepository,

    private readonly indexingQueue: IndexingQueueService,

    @Inject(OBJECT_STORAGE)
    private readonly storage: ObjectStorage,

    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(DocumentsService.name);
  }

  /**
   * 创建新的逻辑文档。
   */
  uploadDocument(
    input: StoredUploadInput,
  ): Promise<DocumentUploadResult> {
    return this.storeAndQueue(input);
  }

  /**
   * 为已有文档创建新版本。
   */
  uploadDocumentVersion(
    input: StoredUploadInput & {
      documentId: string;
    },
  ): Promise<DocumentUploadResult> {
    return this.storeAndQueue(input);
  }

  /**
   * 统一处理：
   * 文件验证 -> Hash -> 幂等检查 -> 目标归属验证
   * -> 文件存储 -> 数据库事务 -> BullMQ。
   */
  private async storeAndQueue(
    input: StoredUploadInput,
  ): Promise<DocumentUploadResult> {
    const { scope, file } = input;

    const validatedFile = validateDocumentFile(file);

    const fileSha256 = createHash('sha256')
      .update(file.buffer)
      .digest('hex');

    const operation = input.documentId
      ? `document-version-upload:${input.documentId}`
      : 'document-upload';

    const idempotencyKey = this.createScopedIdempotencyKey(
      scope,
      input.idempotencyKey,
      operation,
    );

    const existing = await this.documentRepository
      .findUploadByIdempotencyKey(idempotencyKey);

    if (existing) {
      if (existing.documentVersion.fileSha256 !== fileSha256) {
        throw new ConflictException(
          '相同 Idempotency-Key 不能用于不同文件内容',
        );
      }

      return this.toUploadResult({
        documentId: existing.documentId,
        documentVersion: existing.documentVersion,
        indexingJob: existing,
      });
    }

    /**
     * 在写入 Storage 之前校验上传目标归属和状态。
     *
     * 目标无效时不执行 storage.put()，
     * 避免先写文件再删除的补偿操作。
     */
    await this.verifyUploadTarget(input);

    const documentId = input.documentId ?? randomUUID();
    const documentVersionId = randomUUID();
    const indexingJobId = randomUUID();

    /**
     * Storage Key 由服务端生成。
     *
     * 不使用用户文件名作为目录路径，
     * 避免路径穿越和文件名冲突。
     */
    const storageKey = [
      'tenants',
      scope.tenantId,
      'knowledge-bases',
      scope.knowledgeBaseId,
      'documents',
      documentId,
      'versions',
      documentVersionId,
      `${randomUUID()}${validatedFile.extension}`,
    ].join('/');

    /**
     * 先保存原始文件。
     *
     * 如果数据库事务失败，删除刚刚保存的文件，
     * 避免产生没有业务记录引用的文件。
     */
    await this.storage.put(
      storageKey,
      Readable.from([file.buffer]),
    );

    let records: {
      documentVersion: DocumentVersionRecord;
      indexingJob: IndexingJobRecord;
    };

    try {
      if (input.documentId) {
        const versionRecords =
          await this.documentRepository.createVersionUpload({
            documentId,

            documentVersionId,
            indexingJobId,

            tenantId: scope.tenantId,
            knowledgeBaseId: scope.knowledgeBaseId,

            originalFilename: validatedFile.originalFilename,
            mimeType: validatedFile.mimeType,
            sizeBytes: file.buffer.length,
            fileSha256,
            storageKey,

            idempotencyKey,
          });

        if (!versionRecords) {
          throw new NotFoundException(
            '目标文档不存在或不可访问',
          );
        }

        records = versionRecords;
      } else {
        const initialRecords =
          await this.documentRepository.createInitialUpload({
            documentId,

            documentVersionId,
            indexingJobId,

            tenantId: scope.tenantId,
            knowledgeBaseId: scope.knowledgeBaseId,

            name: validatedFile.originalFilename.slice(0, 160),

            originalFilename: validatedFile.originalFilename,
            mimeType: validatedFile.mimeType,
            sizeBytes: file.buffer.length,
            fileSha256,
            storageKey,

            idempotencyKey,
          });

        if (!initialRecords) {
          throw new NotFoundException(
            '目标知识库不存在或不可访问',
          );
        }

        records = initialRecords;
      }
    } catch (error) {
      return this.handleUploadPersistenceError({
        error,
        scope,
        idempotencyKey,
        fileSha256,
        storageKey,
        documentId,
        documentVersionId,
      });
    }

    return this.enqueueIndexing({
      documentId,
      documentVersion: records.documentVersion,
      indexingJob: records.indexingJob,
      storageKey,
    });
  }

  /**
   * 在写入 Storage 之前校验上传目标。
   *
   * 新文档：目标知识库必须存在、属于当前租户且为 ACTIVE。
   * 新版本：目标文档必须存在、属于当前租户和知识库、
   * 为 ACTIVE 且未软删除。
   *
   * 校验失败直接返回 NotFound，不写入 Storage。
   */
  private async verifyUploadTarget(
    input: StoredUploadInput,
  ): Promise<void> {
    const { scope } = input;

    if (input.documentId) {
      const document =
        await this.documentRepository
          .findActiveDocumentUploadTarget({
            tenantId: scope.tenantId,
            knowledgeBaseId: scope.knowledgeBaseId,
            documentId: input.documentId,
          });

      if (!document) {
        throw new NotFoundException(
          '目标文档不存在或不可访问',
        );
      }

      return;
    }

    const knowledgeBase =
      await this.documentRepository.findActiveUploadTarget({
        tenantId: scope.tenantId,
        knowledgeBaseId: scope.knowledgeBaseId,
      });

    if (!knowledgeBase) {
      throw new NotFoundException(
        '目标知识库不存在或不可访问',
      );
    }
  }

  /**
   * 处理数据库持久化阶段的异常。
   *
   * - 幂等唯一约束冲突：删除本次写入的文件，
   *   返回并发请求已经创建的业务结果。
   * - 其他异常：删除本次写入的文件，保留原始异常。
   */
  private async handleUploadPersistenceError(input: {
    error: unknown;
    scope: DocumentAccessScope;
    idempotencyKey: string;
    fileSha256: string;
    storageKey: string;
    documentId: string;
    documentVersionId: string;
  }): Promise<DocumentUploadResult> {
    if (isIndexingJobIdempotencyConflict(input.error)) {
      await this.deleteStoredObject(input);

      const existing =
        await this.documentRepository.findUploadByIdempotencyKey(
          input.idempotencyKey,
        );

      // 找不到对应记录时保留原始错误，
      // 不能误判为成功的幂等请求。
      if (!existing) {
        throw input.error;
      }

      if (
        existing.documentVersion.fileSha256 !==
        input.fileSha256
      ) {
        throw new ConflictException(
          '相同 Idempotency-Key 不能用于不同文件内容',
        );
      }

      return this.toUploadResult({
        documentId: existing.documentId,
        documentVersion: existing.documentVersion,
        indexingJob: existing,
      });
    }

    await this.deleteStoredObject(input);
    throw input.error;
  }

  /**
   * 删除本次上传写入的 Storage 对象。
   *
   * 清理失败不覆盖最初的数据库异常，
   * 只记录结构化日志，为后续孤立文件清理留下线索。
   */
  private async deleteStoredObject(input: {
    scope: DocumentAccessScope;
    storageKey: string;
    documentId: string;
    documentVersionId: string;
    error?: unknown;
  }): Promise<void> {
    try {
      await this.storage.delete(input.storageKey);
    } catch (cleanupError) {
      this.logger.error(
        {
          tenantId: input.scope.tenantId,
          knowledgeBaseId: input.scope.knowledgeBaseId,
          documentId: input.documentId,
          documentVersionId: input.documentVersionId,
          storageKey: input.storageKey,
          compensation: 'storage-delete-failed',
          originalErrorMessage: this.describeError(input.error),
          err: cleanupError,
        },
        'Upload compensation failed to delete stored object',
      );
    }
  }

  private describeError(error: unknown): string | undefined {
    if (!error) {
      return undefined;
    }

    return error instanceof Error
      ? error.message
      : String(error);
  }

  /**
   * 重新索引指定的文档版本。
   */
  async reindexDocumentVersion(input: {
    scope: DocumentAccessScope;
    documentId: string;
    documentVersionId: string;
    idempotencyKey: string;
  }): Promise<DocumentUploadResult> {
    const idempotencyKey = this.createScopedIdempotencyKey(
      input.scope,
      input.idempotencyKey,
      'document-reindex',
    );

    const existing = await this.documentRepository
      .findUploadByIdempotencyKey(idempotencyKey);

    if (existing) {
      if (
        existing.documentId !== input.documentId ||
        existing.documentVersionId !== input.documentVersionId
      ) {
        throw new ConflictException(
          '相同 Idempotency-Key 不能用于不同的重新索引请求',
        );
      }

      return this.toUploadResult({
        documentId: existing.documentId,
        documentVersion: existing.documentVersion,
        indexingJob: existing,
      });
    }

    const indexingJobId = randomUUID();

    const result = await this.documentRepository.createReindexJob({
      documentId: input.documentId,
      documentVersionId: input.documentVersionId,
      indexingJobId,

      tenantId: input.scope.tenantId,
      knowledgeBaseId: input.scope.knowledgeBaseId,

      idempotencyKey,
    });

    if (!result) {
      throw new NotFoundException(
        '目标文档版本不存在或不可访问',
      );
    }

    return this.enqueueIndexing({
      documentId: result.version.documentId,
      documentVersion: result.version,
      indexingJob: result.indexingJob,
      storageKey: result.version.storageKey,
    });
  }

  /**
   * 将已经持久化的业务任务提交给 BullMQ。
   *
   * 队列失败不回滚已经保存的原始文件和数据库记录。
   * 记录失败状态，之后通过重新索引接口恢复。
   */
  private async enqueueIndexing(input: {
    documentId: string;
    documentVersion: DocumentVersionRecord;
    indexingJob: IndexingJobRecord;
    storageKey: string;
  }): Promise<DocumentUploadResult> {
    const payload: IndexDocumentJobPayload = {
      schemaVersion: 1,
      indexingJobId: input.indexingJob.id,
      documentId: input.documentId,
      documentVersionId: input.documentVersion.id,
      storageKey: input.storageKey,
    };

    let queueResult:
      | Awaited<
          ReturnType<IndexingQueueService['enqueueDocumentIndexing']>
        >
      | undefined;

    try {
      queueResult =
        await this.indexingQueue.enqueueDocumentIndexing(payload);
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'Unknown queue error';

      await this.documentRepository.markQueueEnqueueFailed(
        input.indexingJob.id,
        errorMessage,
      );

      return {
        document: {
          id: input.documentId,
        },

        documentVersion: {
          id: input.documentVersion.id,
          versionNumber: input.documentVersion.versionNumber,
          originalFilename: input.documentVersion.originalFilename,
          mimeType: input.documentVersion.mimeType,
          sizeBytes: input.documentVersion.sizeBytes,
          processingStatus: input.documentVersion.processingStatus,
          publicationStatus: input.documentVersion.publicationStatus,
        },

        indexingJob: {
          id: input.indexingJob.id,
          type: input.indexingJob.type,
          status: 'FAILED',
          bullmqJobId: null,
          queueState: null,
          retryable: true,
        },
      };
    }

    await this.documentRepository.setBullMqJobId(
      input.indexingJob.id,
      queueResult.bullmqJobId,
    );

    return {
      document: {
        id: input.documentId,
      },

      documentVersion: {
        id: input.documentVersion.id,
        versionNumber: input.documentVersion.versionNumber,
        originalFilename: input.documentVersion.originalFilename,
        mimeType: input.documentVersion.mimeType,
        sizeBytes: input.documentVersion.sizeBytes,
        processingStatus: input.documentVersion.processingStatus,
        publicationStatus: input.documentVersion.publicationStatus,
      },

      indexingJob: {
        id: input.indexingJob.id,
        type: input.indexingJob.type,
        status: 'QUEUED',
        bullmqJobId: queueResult.bullmqJobId,
        queueState: queueResult.state,
        retryable: false,
      },
    };
  }

  /**
   * 对幂等键增加用户、租户、知识库和操作类型作用域。
   *
   * 数据库只保存摘要，不直接保存客户端提供的原始值。
   */
  private createScopedIdempotencyKey(
    scope: DocumentAccessScope,
    rawKey: string,
    operation: string,
  ): string {
    const normalizedKey = rawKey?.trim();

    if (
      !normalizedKey ||
      normalizedKey.length > 160
    ) {
      throw new BadRequestException(
        '必须提供有效的 Idempotency-Key',
      );
    }

    return createHash('sha256')
      .update([
        operation,
        scope.tenantId,
        scope.knowledgeBaseId,
        scope.userId,
        normalizedKey,
      ].join(':'))
      .digest('hex');
  }

  /**
   * 映射已经存在的幂等请求。
   */
  private toUploadResult(input: {
    documentId: string;
    documentVersion: {
      id: string;
      versionNumber: number;
      originalFilename: string;
      mimeType: string;
      sizeBytes: number;
      processingStatus: string;
      publicationStatus: string;
    };
    indexingJob: {
      id: string;
      type: string;
      status: string;
      bullmqJobId?: string | null;
    };
  }): DocumentUploadResult {
    return {
      document: {
        id: input.documentId,
      },

      documentVersion: {
        id: input.documentVersion.id,
        versionNumber: input.documentVersion.versionNumber,
        originalFilename: input.documentVersion.originalFilename,
        mimeType: input.documentVersion.mimeType,
        sizeBytes: input.documentVersion.sizeBytes,
        processingStatus: input.documentVersion.processingStatus,
        publicationStatus: input.documentVersion.publicationStatus,
      },

      indexingJob: {
        id: input.indexingJob.id,
        type: input.indexingJob.type,
        status: input.indexingJob.status,
        bullmqJobId: input.indexingJob.bullmqJobId ?? null,
        queueState: null,
        retryable: input.indexingJob.status === 'FAILED',
      },
    };
  }

  /**
   * 获取文档列表。
   */
  listDocuments(input: {
    scope: DocumentAccessScope;
    limit?: number;
  }): Promise<DocumentListItem[]> {
    const requestedLimit = Number.isFinite(input.limit)
      ? Math.floor(input.limit!)
      : 50;

    const limit = Math.min(
      Math.max(requestedLimit, 1),
      100,
    );

    return this.documentRepository.listDocuments({
      tenantId: input.scope.tenantId,
      knowledgeBaseId: input.scope.knowledgeBaseId,
      limit,
    });
  }

  /**
   * 获取文档详情。
   */
  async getDocument(input: {
    scope: DocumentAccessScope;
    documentId: string;
  }): Promise<DocumentListItem> {
    const document = await this.documentRepository.findDocument({
      tenantId: input.scope.tenantId,
      knowledgeBaseId: input.scope.knowledgeBaseId,
      documentId: input.documentId,
    });

    if (!document) {
      throw new NotFoundException('文档不存在或不可访问');
    }

    return document;
  }

  /**
   * 修改文档名称。
   */
  async renameDocument(input: {
    scope: DocumentAccessScope;
    documentId: string;
    name: unknown;
  }) {
    if (typeof input.name !== 'string') {
      throw new BadRequestException('文档名称必须是字符串');
    }

    const name = input.name.trim();

    if (!name || name.length > 160) {
      throw new BadRequestException(
        '文档名称长度必须在 1 到 160 个字符之间',
      );
    }

    const count = await this.documentRepository.renameDocument({
      tenantId: input.scope.tenantId,
      knowledgeBaseId: input.scope.knowledgeBaseId,
      documentId: input.documentId,
      name,
    });

    if (count === 0) {
      throw new NotFoundException('文档不存在或不可访问');
    }

    return this.getDocument(input);
  }

  /**
   * 软删除文档。
   */
  async deleteDocument(input: {
    scope: DocumentAccessScope;
    documentId: string;
  }) {
    const result = await this.documentRepository.softDeleteDocument({
      tenantId: input.scope.tenantId,
      knowledgeBaseId: input.scope.knowledgeBaseId,
      documentId: input.documentId,
    });

    if (result.count === 0) {
      throw new NotFoundException('文档不存在或不可访问');
    }

    return {
      deleted: true,
      documentId: input.documentId,
    };
  }
}